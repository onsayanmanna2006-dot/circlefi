#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{storage::Persistent as _, Address as _, Events as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    vec, Address, Env,
};

const AMOUNT: i128 = 100;
const PERIOD: u64 = 1_000;
const BID_WINDOW: u64 = 500;

struct Ctx<'a> {
    env: Env,
    client: CircleFiClient<'a>,
    token: TokenClient<'a>,
    members: std::vec::Vec<Address>,
}

fn setup<'a>(n: u32) -> Ctx<'a> {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().set_timestamp(10_000);
    let issuer = Address::generate(&env);
    let sac = env.register_stellar_asset_contract_v2(issuer);
    let token = TokenClient::new(&env, &sac.address());
    let admin = StellarAssetClient::new(&env, &sac.address());
    let client = CircleFiClient::new(&env, &env.register(CircleFi, (None::<Address>,)));
    let members: std::vec::Vec<Address> = (0..n).map(|_| Address::generate(&env)).collect();
    for m in &members {
        admin.mint(m, &1_000);
    }
    Ctx { env, client, token, members }
}

/// Asserts a `try_*` call failed with the given contract error.
fn fails<T: core::fmt::Debug>(
    r: Result<T, Result<soroban_sdk::Error, soroban_sdk::InvokeError>>,
    e: Error,
) {
    assert_eq!(r.unwrap_err(), Ok(soroban_sdk::Error::from_contract_error(e as u32)));
}

impl<'a> Ctx<'a> {
    fn new_circle(&self, size: u32, mode: PayoutMode) -> u32 {
        let window = if mode == PayoutMode::Bid { BID_WINDOW } else { 0 };
        self.client.create(&self.members[0], &self.token.address, &AMOUNT, &size, &PERIOD, &mode, &window)
    }
    fn join_all(&self, id: u32) {
        for m in &self.members {
            self.client.join(&id, m);
        }
    }
    fn advance(&self, secs: u64) {
        let now = self.env.ledger().timestamp();
        self.env.ledger().set_timestamp(now + secs);
    }
    fn pay_all(&self, id: u32, skip: &[usize]) {
        for (i, m) in self.members.iter().enumerate() {
            if !skip.contains(&i) {
                self.client.contribute(&id, m);
            }
        }
    }
    fn pay_all_of(&self, id: u32, who: &[usize]) {
        for i in who {
            self.client.contribute(&id, &self.members[*i]);
        }
    }
    fn bal(&self, i: usize) -> i128 {
        self.token.balance(&self.members[i])
    }
    fn rep(&self, i: usize) -> Reputation {
        self.client.reputation(&self.members[i])
    }
    /// Between payouts the contract holds exactly the locked collateral plus this round's payments.
    fn assert_solvent(&self, id: u32) {
        let c = self.client.get(&id);
        let locked: i128 = c.locked.values().iter().sum();
        assert_eq!(
            self.token.balance(&self.client.address),
            locked + c.paid.len() as i128 * c.amount
        );
    }
}

#[test]
fn collateral_decreases_by_position() {
    let t = setup(4);
    let id = t.new_circle(4, PayoutMode::Fixed);
    let req: std::vec::Vec<i128> = (1..=4).map(|p| t.client.required_collateral(&id, &p)).collect();
    assert_eq!(req, [300, 200, 100, 0]); // amount * (N - k)
    assert!(t.client.try_required_collateral(&id, &0).is_err());
    assert!(t.client.try_required_collateral(&id, &5).is_err());
    t.join_all(id); // Fixed: each seat locks exactly its own requirement
    for (i, m) in t.members.iter().enumerate() {
        assert_eq!(t.client.get(&id).locked.get(m.clone()), Some(req[i]));
    }
    assert_eq!(t.token.balance(&t.client.address), 600);
}

#[test]
fn happy_path_fixed_and_withdraw() {
    let t = setup(4);
    let id = t.new_circle(4, PayoutMode::Fixed);
    t.join_all(id);
    assert_eq!(t.client.get(&id).status, Status::Active);
    assert_eq!(t.client.get(&id).deadline, 11_000);
    fails(t.client.try_withdraw(&id, &t.members[0]), Error::NotDone);

    for round in 0..4usize {
        t.pay_all(id, &[]);
        assert_eq!(t.client.payout(&id), t.members[round]);
        t.assert_solvent(id);
        let r = t.client.round_info(&id, &(round as u32));
        assert_eq!((r.pot, r.discount, r.covered), (400, 0, 0));
    }
    let c = t.client.get(&id);
    assert_eq!(c.status, Status::Done);
    assert!(c.defaulted.is_empty());

    // unused collateral comes back; the last receiver locked nothing
    for (i, back) in [300, 200, 100].iter().enumerate() {
        assert_eq!(t.client.withdraw(&id, &t.members[i]), *back);
    }
    fails(t.client.try_withdraw(&id, &t.members[3]), Error::NothingToWithdraw);
    fails(t.client.try_withdraw(&id, &t.members[0]), Error::NothingToWithdraw);
    for i in 0..4 {
        assert_eq!(t.bal(i), 1_000); // paid in 400, got a 400 pot, collateral back
    }
    assert_eq!(t.token.balance(&t.client.address), 0);
}

#[test]
fn default_is_covered_by_collateral() {
    let t = setup(4);
    let id = t.new_circle(4, PayoutMode::Fixed);
    t.join_all(id);
    let bad = 1; // position 2, locked 200
    t.pay_all(id, &[bad]);
    fails(t.client.try_payout(&id), Error::TooEarly);
    t.advance(PERIOD);
    fails(t.client.try_contribute(&id, &t.members[bad]), Error::TooLate);
    let before = t.bal(0);
    t.client.payout(&id);
    assert_eq!(t.bal(0) - before, 400); // pot is full anyway
    let c = t.client.get(&id);
    assert_eq!(c.defaulted, vec![&t.env, t.members[bad].clone()]);
    assert_eq!(c.locked.get(t.members[bad].clone()), Some(100));
    let r = t.client.round_info(&id, &0);
    assert_eq!((r.covered, r.defaulted), (100, vec![&t.env, t.members[bad].clone()]));
    t.assert_solvent(id);

    for _ in 0..3 {
        t.pay_all(id, &[]);
        t.client.payout(&id);
    }
    // 200 locked - 100 used = 100 left, but they still owe 200 when they win in round 2:
    // the 100 shortfall was withheld from their prize and locked, so all 200 come back at the end.
    assert_eq!(t.client.withdraw(&id, &t.members[bad]), 200);
    assert_eq!(t.bal(bad), 1_000); // paid 3 rounds + 100 from collateral, got a 400 pot minus 100 retained, then 200 back
}

#[test]
fn default_without_collateral_leaves_pot_short() {
    let t = setup(3);
    let id = t.new_circle(3, PayoutMode::Fixed);
    t.join_all(id);
    t.pay_all(id, &[2]); // the last seat locks 0, nothing can cover their miss
    t.advance(PERIOD);
    let before = t.bal(0);
    t.client.payout(&id);
    assert_eq!(t.bal(0) - before, 200);
    assert_eq!(t.client.round_info(&id, &0).covered, 0);
}

#[test]
fn bid_round_splits_discount() {
    let t = setup(4);
    let id = t.new_circle(4, PayoutMode::Bid);
    t.join_all(id);
    assert_eq!(t.token.balance(&t.client.address), 4 * 300); // worst case locked up front

    t.client.bid(&id, &t.members[1], &80);
    fails(t.client.try_bid(&id, &t.members[2], &80), Error::BidTooLow); // tie: earliest wins
    t.client.bid(&id, &t.members[3], &120);
    fails(t.client.try_bid(&id, &t.members[1], &120), Error::BidTooLow);
    fails(t.client.try_bid(&id, &t.members[1], &0), Error::BadParams);
    assert_eq!(t.client.get(&id).bid_who, Some(t.members[3].clone()));

    t.pay_all(id, &[]);
    fails(t.client.try_payout(&id), Error::TooEarly); // bid window still open
    t.advance(BID_WINDOW);
    fails(t.client.try_bid(&id, &t.members[2], &500), Error::BidClosed);
    let before: std::vec::Vec<i128> = (0..4).map(|i| t.bal(i)).collect();
    assert_eq!(t.client.payout(&id), t.members[3]);
    // pot 400, discount 120 split 3 ways = 40 each; winner nets 280
    assert_eq!(t.bal(3) - before[3], 280);
    for i in 0..3 {
        assert_eq!(t.bal(i) - before[i], 40);
    }
    assert_eq!(t.client.round_info(&id, &0).discount, 120);
    t.assert_solvent(id);

    // round 2: the previous winner cannot bid; a 100 discount leaves 1 dust with the winner
    fails(t.client.try_bid(&id, &t.members[3], &10), Error::AlreadyWon);
    t.client.bid(&id, &t.members[0], &100);
    t.pay_all(id, &[]);
    t.advance(BID_WINDOW);
    let before: std::vec::Vec<i128> = (0..4).map(|i| t.bal(i)).collect();
    assert_eq!(t.client.payout(&id), t.members[0]);
    // 400 - 3*33 = 301, plus 100 collateral released (locked 300, position 2 needs 200)
    assert_eq!(t.bal(0) - before[0], 301 + 100);
    for i in 1..4 {
        assert_eq!(t.bal(i) - before[i], 33);
    }
    assert_eq!(t.client.get(&id).locked.get(t.members[0].clone()), Some(200));
    t.assert_solvent(id);

    // no bids: earliest joiner who has not been paid wins (member 1)
    t.pay_all(id, &[]);
    t.advance(BID_WINDOW);
    assert_eq!(t.client.payout(&id), t.members[1]);
}

#[test]
fn bid_requires_bid_mode_and_window() {
    let t = setup(3);
    let id = t.new_circle(3, PayoutMode::Fixed);
    t.join_all(id);
    fails(t.client.try_bid(&id, &t.members[0], &10), Error::NotBidMode);
    let bad = t.client.try_create(
        &t.members[0], &t.token.address, &AMOUNT, &3, &PERIOD, &PayoutMode::Bid, &0,
    );
    fails(bad, Error::BadParams);
}

#[test]
fn random_mode_pays_everyone_once() {
    let t = setup(5);
    let id = t.new_circle(5, PayoutMode::Random);
    t.join_all(id);
    assert_eq!(t.token.balance(&t.client.address), 5 * 400);
    let mut seen = std::vec::Vec::new();
    for round in 0..5u32 {
        t.pay_all(id, &[]);
        let w = t.client.payout(&id);
        assert!(!seen.contains(&w), "paid twice");
        seen.push(w.clone());
        // after winning at position round+1 the member holds exactly what they still owe
        assert_eq!(
            t.client.get(&id).locked.get(w),
            Some(AMOUNT * (4 - round) as i128)
        );
        t.assert_solvent(id);
    }
    assert_eq!(t.client.get(&id).winners.len(), 5);
    for m in &t.members {
        let _ = t.client.try_withdraw(&id, m); // the last winner has nothing locked
    }
}

#[test]
fn random_mode_full_cycle_returns_all_funds() {
    let t = setup(3);
    let id = t.new_circle(3, PayoutMode::Random);
    t.join_all(id);
    for _ in 0..3 {
        t.pay_all(id, &[]);
        t.client.payout(&id);
    }
    for m in &t.members {
        let _ = t.client.try_withdraw(&id, m); // the last winner has nothing locked
    }
    for i in 0..3 {
        assert_eq!(t.bal(i), 1_000);
    }
    assert_eq!(t.token.balance(&t.client.address), 0);
}

#[test]
fn reputation_counters() {
    let t = setup(3);
    assert_eq!(t.rep(0), Reputation::default());
    let id = t.new_circle(3, PayoutMode::Fixed);
    t.join_all(id);
    // round 0: member 1 misses
    t.pay_all(id, &[1]);
    t.advance(PERIOD);
    t.client.payout(&id);
    assert_eq!(t.rep(0).rounds_paid_on_time, 1);
    assert_eq!(t.rep(1), Reputation { circles_completed: 0, rounds_paid_on_time: 0, defaults: 1 });
    for _ in 0..2 {
        t.pay_all(id, &[]);
        t.client.payout(&id);
    }
    assert_eq!(t.rep(0), Reputation { circles_completed: 1, rounds_paid_on_time: 3, defaults: 0 });
    // the defaulter paid 2 of 3 and does not get a completion
    assert_eq!(t.rep(1), Reputation { circles_completed: 0, rounds_paid_on_time: 2, defaults: 1 });
    assert_eq!(t.rep(2).circles_completed, 1);
}

#[test]
fn every_action_emits_an_event() {
    let t = setup(3);
    let id = t.new_circle(3, PayoutMode::Bid);
    // events are per top-level call: count the contract's own events after each action
    let n = |t: &Ctx| t.env.events().all().filter_by_contract(&t.client.address).events().len();
    t.client.join(&id, &t.members[0]);
    assert_eq!(n(&t), 1); // joined
    t.client.join(&id, &t.members[1]);
    t.client.join(&id, &t.members[2]);
    t.client.bid(&id, &t.members[1], &50);
    assert_eq!(n(&t), 1); // bid_placed
    t.client.contribute(&id, &t.members[0]);
    assert_eq!(n(&t), 1); // paid
    t.advance(PERIOD);
    t.client.payout(&id);
    // defaulted x2, collateral_used x2, retained (winner's collateral was eroded), payout
    assert_eq!(n(&t), 6);
    for _ in 0..2 {
        t.pay_all(id, &[]);
        t.advance(BID_WINDOW);
        t.client.payout(&id);
    }
    t.client.withdraw(&id, &t.members[0]);
    assert_eq!(n(&t), 1); // withdrawn
}

#[test]
fn rejects_double_join_double_pay_and_late_pay() {
    let t = setup(3);
    let id = t.new_circle(3, PayoutMode::Fixed);
    t.client.join(&id, &t.members[0]);
    fails(t.client.try_join(&id, &t.members[0]), Error::AlreadyJoined);
    t.client.join(&id, &t.members[1]);
    t.client.join(&id, &t.members[2]);
    fails(t.client.try_join(&id, &Address::generate(&t.env)), Error::NotOpen);
    t.client.contribute(&id, &t.members[0]);
    fails(t.client.try_contribute(&id, &t.members[0]), Error::AlreadyPaid);
    t.advance(PERIOD);
    fails(t.client.try_contribute(&id, &t.members[1]), Error::TooLate);
}

#[test]
fn list_pages_through_circles() {
    let t = setup(3);
    assert_eq!(t.client.list(&1, &10).len(), 0);
    let a = t.new_circle(3, PayoutMode::Fixed);
    let b = t.new_circle(3, PayoutMode::Fixed);
    let c = t.new_circle(2, PayoutMode::Fixed);
    t.join_all(a);
    let all = t.client.list(&1, &10);
    assert_eq!(all.len(), 3);
    assert_eq!(all.get(0).unwrap().1.status, Status::Active);
    assert_eq!(all.get(2).unwrap().1.status, Status::Open);
    let page = t.client.list(&b, &1);
    assert_eq!((page.len(), page.get(0).unwrap().0), (1, b));
    assert_eq!(t.client.list(&(c + 1), &10).len(), 0);
    assert_eq!(t.client.list(&0, &2).len(), 2);
}

#[test]
fn every_write_extends_ttl() {
    let t = setup(2);
    let id = t.new_circle(2, PayoutMode::Random);
    let ttl = |t: &Ctx| {
        t.env.as_contract(&t.client.address, || {
            t.env.storage().persistent().get_ttl(&DataKey::Circle(id))
        })
    };
    assert_eq!(ttl(&t), BUMP_TO);
    let seq = t.env.ledger().sequence();
    t.env.ledger().set_sequence_number(seq + BUMP_TO - 10);
    assert!(ttl(&t) <= 10);
    t.client.join(&id, &t.members[0]);
    assert_eq!(ttl(&t), BUMP_TO);
}

#[test]
fn leave_refunds_collateral() {
    // Fixed: only the last joiner may leave, otherwise later seats would need more collateral
    let t = setup(4);
    let id = t.new_circle(4, PayoutMode::Fixed);
    for m in &t.members[..3] {
        t.client.join(&id, m);
    }
    fails(t.client.try_leave(&id, &t.members[1]), Error::NotLast);
    t.client.leave(&id, &t.members[2]);
    assert_eq!(t.bal(2), 1_000);
    fails(t.client.try_leave(&id, &t.members[2]), Error::NotMember);
    t.client.join(&id, &t.members[2]);
    t.client.join(&id, &t.members[3]);
    assert_eq!(t.client.get(&id).status, Status::Active);
    fails(t.client.try_leave(&id, &t.members[3]), Error::NotOpen);

    // Random: anyone may leave while Open
    let t = setup(3);
    let id = t.new_circle(3, PayoutMode::Random);
    for m in &t.members[..2] {
        t.client.join(&id, m);
    }
    t.client.leave(&id, &t.members[0]);
    assert_eq!(t.bal(0), 1_000);
    assert_eq!(t.client.get(&id).members, vec![&t.env, t.members[1].clone()]);
}

#[test]
fn payout_maths_pot_40_discount_12() {
    // The worked example from the README: 4 members, 10 a round -> pot 40.
    let t = setup(4);
    let id = t.client.create(&t.members[0], &t.token.address, &10, &4, &PERIOD, &PayoutMode::Bid, &BID_WINDOW);
    t.join_all(id);
    t.client.bid(&id, &t.members[2], &12);
    t.pay_all(id, &[]);
    t.advance(BID_WINDOW);
    let before: std::vec::Vec<i128> = (0..4).map(|i| t.bal(i)).collect();
    assert_eq!(t.client.payout(&id), t.members[2]);
    assert_eq!(t.bal(2) - before[2], 28); // 40 - 12
    for i in [0, 1, 3] {
        assert_eq!(t.bal(i) - before[i], 4); // 12 / 3
    }
    t.assert_solvent(id);
}

#[test]
fn rejects_bad_amounts_and_outsiders() {
    let t = setup(3);
    let bad = |amount: i128, size: u32| {
        t.client.try_create(&t.members[0], &t.token.address, &amount, &size, &PERIOD, &PayoutMode::Fixed, &0)
    };
    fails(bad(0, 3), Error::BadParams);
    fails(bad(-5, 3), Error::BadParams);
    fails(bad(AMOUNT, 1), Error::BadParams);
    fails(bad(AMOUNT, 51), Error::BadParams);

    let id = t.new_circle(3, PayoutMode::Bid);
    let outsider = Address::generate(&t.env);
    assert!(t.client.try_join(&id, &outsider).is_err()); // no funds for the collateral: transfer fails
    t.join_all(id);
    fails(t.client.try_contribute(&id, &outsider), Error::NotMember);
    fails(t.client.try_bid(&id, &outsider, &10), Error::NotMember);
    fails(t.client.try_bid(&id, &t.members[0], &(3 * AMOUNT + 1)), Error::BadParams); // more than the pot
    fails(t.client.try_payout(&id), Error::TooEarly); // nobody has paid yet
}

// ---- reputation-based collateral -------------------------------------------------------------

/// Gives members `rounds` on-time payments by playing 2-member circles (each gives one payment per member).
fn build_history(t: &Ctx, a: usize, b: usize, rounds: u32) {
    for _ in 0..rounds / 2 {
        let id = t.client.create(&t.members[a], &t.token.address, &10, &2, &PERIOD, &PayoutMode::Fixed, &0);
        t.client.join(&id, &t.members[a]);
        t.client.join(&id, &t.members[b]);
        for _ in 0..2 {
            t.client.contribute(&id, &t.members[a]);
            t.client.contribute(&id, &t.members[b]);
            t.client.payout(&id);
        }
        t.client.withdraw(&id, &t.members[a]);
    }
}

#[test]
fn tiers_follow_history() {
    let t = setup(4);
    let pct = |i: usize| t.client.collateral_percent(&t.members[i]);
    assert_eq!(pct(0), 100); // no history
    build_history(&t, 0, 1, 2);
    assert_eq!(pct(0), 100); // 2 on time: below the first tier
    build_history(&t, 0, 1, 2);
    assert_eq!(pct(0), 75); // 4 on time
    build_history(&t, 0, 1, 2);
    assert_eq!(pct(0), 50); // 6 on time
    // any missed payment brings back 100%, however long the clean streak was
    let id = t.new_circle(4, PayoutMode::Bid);
    t.join_all(id);
    t.pay_all(id, &[0]);
    t.advance(PERIOD);
    t.client.payout(&id);
    assert_eq!(pct(0), 100);
    assert_eq!(pct(1), 50); // the others are unaffected
}

#[test]
fn history_of_the_original_deployment_counts() {
    let t = setup(2);
    build_history(&t, 0, 1, 6); // on the "old" contract (t.client)
    let v2 = CircleFiClient::new(&t.env, &t.env.register(CircleFi, (Some(t.client.address.clone()),)));
    assert_eq!(v2.collateral_percent(&t.members[0]), 50);
    assert_eq!(v2.reputation(&t.members[0]).rounds_paid_on_time, 6);
    assert_eq!(v2.collateral_percent(&Address::generate(&t.env)), 100);
}

/// What the safety invariant says: every winner's locked collateral covers the payments they still owe.
fn assert_covered(t: &Ctx, id: u32) {
    let c = t.client.get(&id);
    for w in c.winners.iter() {
        assert!(c.locked.get(w).unwrap_or(0) >= AMOUNT * (c.size - c.round) as i128);
    }
}

#[test]
fn reduced_collateral_is_locked_and_made_up_from_the_prize() {
    let t = setup(5);
    build_history(&t, 0, 1, 6); // members 0 and 1 reach the 50% tier
    let id = t.client.create(&t.members[2], &t.token.address, &AMOUNT, &4, &PERIOD, &PayoutMode::Bid, &BID_WINDOW);
    assert_eq!(t.client.join_collateral(&id, &t.members[0]), 150);
    assert_eq!(t.client.join_collateral(&id, &t.members[2]), 300);
    let before = t.bal(0);
    for i in [0, 1, 2, 3] {
        t.client.join(&id, &t.members[i]);
    }
    assert_eq!(before - t.bal(0), 150); // half the usual 300
    assert_eq!(t.client.get(&id).locked.get(t.members[2].clone()), Some(300));

    t.client.bid(&id, &t.members[0], &40);
    t.pay_all_of(id, &[0, 1, 2, 3]);
    t.advance(BID_WINDOW);
    let before: std::vec::Vec<i128> = (0..4).map(|i| t.bal(i)).collect();
    assert_eq!(t.client.payout(&id), t.members[0]);
    // pot 400; discount 40 -> 13 each (dust 1 stays); 150 retained: 400 - 39 - 150 = 211
    assert_eq!(t.bal(0) - before[0], 211);
    assert_eq!(t.bal(1) - before[1], 13);
    assert_eq!(t.client.get(&id).locked.get(t.members[0].clone()), Some(300));
    assert_covered(&t, id);
    t.assert_solvent(id);
}

#[test]
fn reduced_member_who_defaults_after_winning_cannot_leave_others_short() {
    let t = setup(4);
    build_history(&t, 0, 1, 6);
    let id = t.new_circle(4, PayoutMode::Bid);
    t.join_all(id); // members 0 and 1 lock 150, members 2 and 3 lock 300
    assert_eq!(t.client.get(&id).locked.get(t.members[0].clone()), Some(150));
    t.client.bid(&id, &t.members[0], &40);
    t.pay_all(id, &[]);
    t.advance(BID_WINDOW);
    t.client.payout(&id);
    assert_covered(&t, id);

    // member 0 has the pot and now stops paying; every later pot must still be full
    for r in 1..4 {
        t.pay_all(id, &[0]);
        t.advance(PERIOD);
        t.client.payout(&id);
        let rec = t.client.round_info(&id, &r);
        assert_eq!(rec.pot, 400); // others get the full pot, member 0's share comes from collateral
        assert_eq!(rec.covered, 100);
        assert_covered(&t, id);
    }
    assert_eq!(t.client.get(&id).locked.get(t.members[0].clone()), Some(0));
    // nothing is stuck: after everyone withdraws the contract is empty
    for m in &t.members {
        let _ = t.client.try_withdraw(&id, m);
    }
    assert_eq!(t.token.balance(&t.client.address), 0);
}

// ---- emergency payout by vote ----------------------------------------------------------------

impl<'a> Ctx<'a> {
    fn reason(&self) -> soroban_sdk::String {
        soroban_sdk::String::from_str(&self.env, "clinic bill")
    }
    /// Opens a request from member `who` to a fresh payee; returns the payee.
    fn open_em(&self, id: u32, who: usize, amount: i128) -> Address {
        let payee = Address::generate(&self.env);
        self.client.open_emergency(&id, &self.members[who], &payee, &amount, &self.reason(), &100);
        payee
    }
    /// The emergency request of the circle's current round.
    fn em(&self, id: u32) -> Emergency {
        self.em_at(id, self.client.get(&id).round)
    }
    fn em_at(&self, id: u32, round: u32) -> Emergency {
        self.client.emergency(&id, &round).unwrap()
    }
    /// A Bid circle (no bids), all joined: every member locked the worst case.
    fn bid_circle(&self) -> u32 {
        let id = self.new_circle(4, PayoutMode::Bid);
        self.join_all(id);
        id
    }
}

#[test]
fn emergency_approved_pays_the_payee_never_the_requester() {
    let t = setup(4);
    let id = t.bid_circle();
    let payee = t.open_em(id, 0, 400);
    assert_eq!(t.em(id).status, EmStatus::Open);
    t.client.vote_emergency(&id, &t.members[1], &true);
    assert_eq!(t.em(id).status, EmStatus::Open); // 1 of 3 others is not more than half
    t.client.vote_emergency(&id, &t.members[2], &true);
    assert_eq!(t.em(id).status, EmStatus::Approved); // 2 of 3 is
    t.pay_all(id, &[]);
    t.advance(BID_WINDOW);
    let before = t.bal(0);
    assert_eq!(t.client.payout(&id), t.members[0]); // the requester's turn is consumed...
    assert_eq!(t.token.balance(&payee), 400); // ...but the whole pot goes to the payee
    assert_eq!(t.em_at(id, 0).paid, 400);
    assert_eq!(t.bal(0), before); // nothing reaches the requester
    assert_eq!(t.em_at(id, 0).status, EmStatus::Paid);
    assert_eq!(t.client.get(&id).winners, vec![&t.env, t.members[0].clone()]);
    assert_covered(&t, id);
    t.assert_solvent(id);
}

#[test]
fn emergency_amount_is_capped_at_the_pot_and_the_rest_stays_locked() {
    let t = setup(4);
    let id = t.bid_circle();
    let payee = Address::generate(&t.env);
    fails(t.client.try_open_emergency(&id, &t.members[0], &payee, &401, &t.reason(), &100), Error::BadParams);
    fails(t.client.try_open_emergency(&id, &t.members[0], &payee, &0, &t.reason(), &100), Error::BadParams);
    t.client.open_emergency(&id, &t.members[0], &payee, &150, &t.reason(), &100);
    t.client.vote_emergency(&id, &t.members[1], &true);
    t.client.vote_emergency(&id, &t.members[2], &true);
    t.pay_all(id, &[]);
    t.advance(BID_WINDOW);
    t.client.payout(&id);
    assert_eq!(t.token.balance(&payee), 150);
    // the other 250 is not paid to anyone: it becomes the requester's collateral, returned at the end
    assert_eq!(t.client.get(&id).locked.get(t.members[0].clone()), Some(300 + 250));
    assert_covered(&t, id);
    t.assert_solvent(id);
}

#[test]
fn emergency_rejected_when_it_cannot_reach_more_than_half() {
    let t = setup(4);
    let id = t.bid_circle();
    let payee = t.open_em(id, 2, 400);
    t.client.vote_emergency(&id, &t.members[0], &false);
    assert_eq!(t.em(id).status, EmStatus::Open);
    t.client.vote_emergency(&id, &t.members[1], &false); // 2 no of 3 others: yes can reach 1 at most
    assert_eq!(t.em(id).status, EmStatus::Rejected);
    fails(t.client.try_vote_emergency(&id, &t.members[3], &true), Error::VotingClosed);
    t.pay_all(id, &[]);
    t.advance(BID_WINDOW);
    assert_eq!(t.client.payout(&id), t.members[0]); // the normal receiver (earliest unpaid)
    assert_eq!(t.token.balance(&payee), 0); // no money moved
}

#[test]
fn emergency_lapses_after_the_window() {
    let t = setup(4);
    let id = t.bid_circle();
    let payee = t.open_em(id, 2, 400);
    t.client.vote_emergency(&id, &t.members[0], &true); // one yes is not enough
    fails(t.client.try_expire_emergency(&id), Error::TooEarly);
    t.advance(100);
    fails(t.client.try_vote_emergency(&id, &t.members[1], &true), Error::VotingClosed);
    t.client.expire_emergency(&id);
    assert_eq!(t.em(id).status, EmStatus::Expired);
    t.pay_all(id, &[]);
    t.advance(BID_WINDOW);
    t.client.payout(&id);
    assert_eq!(t.token.balance(&payee), 0);
    assert_eq!(t.client.get(&id).winners, vec![&t.env, t.members[0].clone()]);
}

#[test]
fn an_undecided_request_lapses_when_the_round_ends() {
    let t = setup(4);
    let id = t.bid_circle();
    let payee = t.open_em(id, 2, 400);
    t.pay_all(id, &[]);
    t.advance(BID_WINDOW); // window (100) is over, nobody called expire: payout settles it
    t.client.payout(&id);
    assert_eq!(t.em_at(id, 0).status, EmStatus::Expired);
    assert_eq!(t.token.balance(&payee), 0);
}

#[test]
fn emergency_voting_rules() {
    let t = setup(4);
    let id = t.bid_circle();
    t.open_em(id, 0, 400);
    t.client.vote_emergency(&id, &t.members[1], &true);
    fails(t.client.try_vote_emergency(&id, &t.members[1], &false), Error::AlreadyVoted);
    fails(t.client.try_vote_emergency(&id, &t.members[0], &true), Error::RequesterCannotVote);
    fails(t.client.try_vote_emergency(&id, &Address::generate(&t.env), &true), Error::NotMember);
}

#[test]
fn emergency_opening_rules() {
    let t = setup(4);
    let id = t.bid_circle();
    let payee = Address::generate(&t.env);
    let open = |who: usize, payee: &Address| t.client.try_open_emergency(&id, &t.members[who], payee, &100, &t.reason(), &100);
    fails(open(0, &t.members[0]), Error::BadPayee); // payee is the requester
    fails(t.client.try_open_emergency(&id, &t.members[0], &t.client.address, &100, &t.reason(), &100), Error::BadPayee);
    fails(t.client.try_open_emergency(&id, &Address::generate(&t.env), &payee, &100, &t.reason(), &100), Error::NotMember);
    fails(t.client.try_open_emergency(&id, &t.members[0], &payee, &100, &soroban_sdk::String::from_str(&t.env, ""), &100), Error::BadParams);
    fails(t.client.try_open_emergency(&id, &t.members[0], &payee, &100, &t.reason(), &(PERIOD + 1)), Error::BadParams);
    assert!(open(0, &payee).is_ok());
    fails(open(1, &payee), Error::EmergencyOpen); // one request per round
    // everyone has paid: the payout is due, so no new request
    let t2 = setup(4);
    let id2 = t2.bid_circle();
    t2.pay_all(id2, &[]);
    let payee2 = Address::generate(&t2.env);
    fails(t2.client.try_open_emergency(&id2, &t2.members[0], &payee2, &100, &t2.reason(), &100), Error::PayoutDue);
}

#[test]
fn one_emergency_per_member_and_only_in_good_standing() {
    let t = setup(4);
    let id = t.bid_circle();
    let payee = t.open_em(id, 1, 400);
    t.client.vote_emergency(&id, &t.members[0], &false);
    t.client.vote_emergency(&id, &t.members[2], &false); // rejected
    // member 3 skips, so they defaulted; member 1 already used their one request
    t.pay_all(id, &[3]);
    t.advance(PERIOD);
    t.client.payout(&id); // round 0: member 0 (earliest unpaid) received the pot
    t.pay_all(id, &[3]);
    fails(t.client.try_open_emergency(&id, &t.members[1], &payee, &100, &t.reason(), &100), Error::EmergencyUsed);
    fails(t.client.try_open_emergency(&id, &t.members[3], &payee, &100, &t.reason(), &100), Error::NotInGoodStanding); // missed a payment
    fails(t.client.try_open_emergency(&id, &t.members[0], &payee, &100, &t.reason(), &100), Error::NotInGoodStanding); // already received the pot
}

#[test]
fn emergency_is_refused_when_reduced_collateral_cannot_keep_the_circle_covered() {
    let t = setup(4);
    build_history(&t, 0, 1, 6); // members 0 and 1 lock 150 instead of 300
    let id = t.bid_circle();
    let payee = Address::generate(&t.env);
    // paying 300 would leave a 150 shortfall that the 100 left in the pot cannot make up
    fails(t.client.try_open_emergency(&id, &t.members[0], &payee, &300, &t.reason(), &100), Error::NotCovered);
    // 250 + 150 shortfall = 400: exactly the pot, so it is allowed
    t.client.open_emergency(&id, &t.members[0], &payee, &250, &t.reason(), &100);
    // a full-collateral member is not limited
    let t2 = setup(4);
    let id2 = t2.bid_circle();
    t2.open_em(id2, 0, 400);
}

#[test]
fn requester_who_defaults_after_an_approved_emergency_cannot_leave_others_short() {
    for reduced in [false, true] {
        let t = setup(4);
        if reduced {
            build_history(&t, 0, 1, 6);
        }
        let id = t.bid_circle();
        let amount = if reduced { 250 } else { 400 };
        let payee = t.open_em(id, 0, amount);
        t.client.vote_emergency(&id, &t.members[1], &true);
        t.client.vote_emergency(&id, &t.members[2], &true);
        t.pay_all(id, &[]);
        t.advance(BID_WINDOW);
        t.client.payout(&id);
        assert_eq!(t.token.balance(&payee), amount);
        assert_covered(&t, id);
        // the requester now stops paying; every later pot must still be full
        for r in 1..4 {
            t.pay_all(id, &[0]);
            t.advance(PERIOD);
            t.client.payout(&id);
            let rec = t.client.round_info(&id, &r);
            assert_eq!((rec.pot, rec.covered), (400, 100));
            assert_covered(&t, id);
        }
        for m in &t.members {
            let _ = t.client.try_withdraw(&id, m);
        }
        assert_eq!(t.token.balance(&t.client.address), 0);
    }
}

#[test]
fn fixed_order_skips_the_member_whose_turn_an_emergency_took() {
    let t = setup(3);
    // Fixed order: seat 1 locks 200, seat 2 locks 100, seat 3 locks 0. Seat 1 asks for an emergency payout.
    let id = t.new_circle(3, PayoutMode::Fixed);
    t.join_all(id);
    let payee = t.open_em(id, 0, 300);
    t.client.vote_emergency(&id, &t.members[1], &true);
    t.client.vote_emergency(&id, &t.members[2], &true);
    t.pay_all(id, &[]);
    assert_eq!(t.client.payout(&id), t.members[0]);
    assert_eq!(t.token.balance(&payee), 300);
    t.pay_all(id, &[]);
    assert_eq!(t.client.payout(&id), t.members[1]); // seat 2 next, not seat 1 again
    t.pay_all(id, &[]);
    assert_eq!(t.client.payout(&id), t.members[2]);
    assert_eq!(t.client.get(&id).status, Status::Done);
}

#[test]
fn requester_who_stops_paying_after_approval_still_leaves_the_circle_covered() {
    // The collateral that covers the skipped payment is spent at payout time, so the payee amount must shrink
    // to keep the requester's remaining obligations locked.
    let t = setup(4);
    let id = t.bid_circle();
    let payee = t.open_em(id, 0, 400);
    t.client.vote_emergency(&id, &t.members[1], &true);
    t.client.vote_emergency(&id, &t.members[2], &true);
    t.pay_all(id, &[0]); // the requester does not pay this round
    t.advance(PERIOD);
    t.client.payout(&id);
    let sent = t.token.balance(&payee);
    assert!(sent < 400, "the payee cannot receive the whole pot: {sent}");
    assert_covered(&t, id);
    t.assert_solvent(id);
    for r in 1..4 {
        t.pay_all(id, &[0]);
        t.advance(PERIOD);
        t.client.payout(&id);
        assert_eq!(t.client.round_info(&id, &r).pot, 400);
    }
}

mod auth_core {
    include!("../../common/auth_core.rs");
    include!("../../common/auth_emergency.rs");
}
