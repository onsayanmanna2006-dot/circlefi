#![cfg(test)]
extern crate std;

use super::*;
use soroban_sdk::{
    testutils::{storage::Persistent as _, Address as _, Ledger},
    token::{StellarAssetClient, TokenClient},
    vec, Address, Env,
};

const AMOUNT: i128 = 100;
const COLLATERAL: i128 = 150;
const PERIOD: u64 = 1_000;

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
    let client = CircleFiClient::new(&env, &env.register(CircleFi, ()));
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
    fn new_circle(&self, size: u32) -> u32 {
        self.client.create(
            &self.members[0],
            &self.token.address,
            &AMOUNT,
            &COLLATERAL,
            &size,
            &PERIOD,
        )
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
}

#[test]
fn happy_path_three_members() {
    let t = setup(3);
    let id = t.new_circle(3);
    assert_eq!(t.client.get(&id).status, Status::Open);
    t.join_all(id);
    let c = t.client.get(&id);
    assert_eq!(c.status, Status::Active);
    assert_eq!(c.deadline, 11_000);
    assert_eq!(t.token.balance(&t.client.address), 3 * COLLATERAL);

    for round in 0..3u32 {
        for m in &t.members {
            t.client.contribute(&id, m);
        }
        let winner = t.client.payout(&id);
        assert_eq!(winner, t.members[round as usize]);
    }
    let c = t.client.get(&id);
    assert_eq!(c.status, Status::Done);
    assert_eq!(c.round, 3);
    assert!(c.defaulted.is_empty());
    for m in &t.members {
        assert_eq!(t.client.withdraw(&id, m), COLLATERAL);
        assert_eq!(t.token.balance(m), 1_000);
    }
}

#[test]
fn defaulter_is_slashed_after_deadline() {
    let t = setup(3);
    let id = t.new_circle(3);
    t.join_all(id);
    t.client.contribute(&id, &t.members[0]);
    t.client.contribute(&id, &t.members[1]);
    t.advance(PERIOD);
    let winner = t.client.payout(&id);
    assert_eq!(winner, t.members[0]);
    let c = t.client.get(&id);
    assert_eq!(c.defaulted, vec![&t.env, t.members[2].clone()]);
    assert_eq!(c.locked.get(t.members[2].clone()), Some(COLLATERAL - AMOUNT));
    // winner still got a full pot (2 paid + 1 slashed)
    assert_eq!(t.token.balance(&t.members[0]), 1_000 - COLLATERAL - AMOUNT + 3 * AMOUNT);
}

#[test]
fn payout_before_deadline_fails() {
    let t = setup(3);
    let id = t.new_circle(3);
    t.join_all(id);
    t.client.contribute(&id, &t.members[0]);
    // not everyone paid and the deadline hasn't passed
    fails(t.client.try_payout(&id), Error::TooEarly);
    t.advance(PERIOD - 1);
    fails(t.client.try_payout(&id), Error::TooEarly);
    t.advance(1);
    t.client.payout(&id); // exactly at the deadline it works
}

#[test]
fn withdraw_before_done_fails() {
    let t = setup(3);
    let id = t.new_circle(3);
    fails(t.client.try_withdraw(&id, &t.members[0]), Error::NotDone);
    t.join_all(id);
    fails(t.client.try_withdraw(&id, &t.members[0]), Error::NotDone);
}

#[test]
fn defaulter_with_exhausted_collateral() {
    let t = setup(3);
    let id = t.new_circle(3);
    t.join_all(id);
    let bad = t.members[1].clone();

    // The defaulter never pays. Collateral is 150, so it covers one full round and half of the next.
    for round in 0..3u32 {
        for m in t.members.iter().filter(|m| **m != bad) {
            t.client.contribute(&id, m);
        }
        t.advance(PERIOD);
        let before = t.token.balance(&t.members[round as usize]);
        t.client.payout(&id);
        let pot = t.token.balance(&t.members[round as usize]) - before;
        // round 0: 200 paid + 100 slashed; round 1: 200 + 50 (all that is left); round 2: 200 + 0
        assert_eq!(pot, [300, 250, 200][round as usize]);
    }

    let c = t.client.get(&id);
    assert_eq!(c.status, Status::Done);
    assert_eq!(c.defaulted, vec![&t.env, bad.clone()]); // recorded once, not per round
    assert_eq!(c.locked.get(bad.clone()), Some(0));
    fails(t.client.try_withdraw(&id, &bad), Error::NothingToWithdraw);
    for m in t.members.iter().filter(|m| **m != bad) {
        assert_eq!(t.client.withdraw(&id, m), COLLATERAL);
    }
    assert_eq!(t.token.balance(&t.client.address), 0);
}

#[test]
fn five_member_full_cycle_drains_contract() {
    let t = setup(5);
    let id = t.new_circle(5);
    t.join_all(id);
    assert_eq!(t.token.balance(&t.client.address), 5 * COLLATERAL);

    for round in 0..5usize {
        for m in &t.members {
            t.client.contribute(&id, m);
        }
        assert_eq!(t.client.payout(&id), t.members[round]);
        // pot has left the contract, only collateral remains
        assert_eq!(t.token.balance(&t.client.address), 5 * COLLATERAL);
    }
    assert_eq!(t.client.get(&id).status, Status::Done);

    for m in &t.members {
        t.client.withdraw(&id, m);
        assert_eq!(t.token.balance(m), 1_000); // everyone paid in 500, got 500 back
    }
    assert_eq!(t.token.balance(&t.client.address), 0);
}

#[test]
fn rejects_double_join_double_pay_and_late_pay() {
    let t = setup(3);
    let id = t.new_circle(3);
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
    let a = t.new_circle(3);
    let b = t.new_circle(3);
    let c = t.new_circle(2);
    t.join_all(a); // a becomes Active, b and c stay Open

    let all = t.client.list(&1, &10);
    assert_eq!(all.len(), 3);
    assert_eq!(all.get(0).unwrap().0, a);
    assert_eq!(all.get(0).unwrap().1.status, Status::Active);
    assert_eq!(all.get(2).unwrap().1.status, Status::Open);

    let page = t.client.list(&b, &1); // paging: start at b, one item
    assert_eq!(page.len(), 1);
    assert_eq!(page.get(0).unwrap().0, b);
    assert_eq!(t.client.list(&(c + 1), &10).len(), 0); // past the end
    assert_eq!(t.client.list(&0, &2).len(), 2); // start 0 behaves like 1
}

#[test]
fn every_write_extends_ttl() {
    let t = setup(2);
    let id = t.new_circle(2);
    let ttl = |t: &Ctx| {
        t.env.as_contract(&t.client.address, || {
            t.env.storage().persistent().get_ttl(&DataKey::Circle(id))
        })
    };
    assert_eq!(ttl(&t), BUMP_TO);

    // let most of the TTL run out, then any write must top it back up
    let seq = t.env.ledger().sequence();
    t.env.ledger().set_sequence_number(seq + BUMP_TO - 10);
    assert!(ttl(&t) <= 10);
    t.client.join(&id, &t.members[0]);
    assert_eq!(ttl(&t), BUMP_TO);

    t.env.ledger().set_sequence_number(seq + 2 * BUMP_TO - 20);
    t.client.join(&id, &t.members[1]);
    assert_eq!(ttl(&t), BUMP_TO);
}

#[test]
fn leave_refunds_collateral_and_keeps_order() {
    let t = setup(4);
    let id = t.new_circle(4);
    for m in &t.members[..3] {
        t.client.join(&id, m);
    }
    t.client.leave(&id, &t.members[1]);
    assert_eq!(t.token.balance(&t.members[1]), 1_000);
    let c = t.client.get(&id);
    assert_eq!(c.members, vec![&t.env, t.members[0].clone(), t.members[2].clone()]);
    assert!(c.locked.get(t.members[1].clone()).is_none());
    // can't leave twice, and a non-member can't leave
    fails(t.client.try_leave(&id, &t.members[1]), Error::NotMember);
    fails(t.client.try_leave(&id, &t.members[3]), Error::NotMember);
    // can rejoin; circle still fills and goes Active
    t.client.join(&id, &t.members[1]);
    t.client.join(&id, &t.members[3]);
    assert_eq!(t.client.get(&id).status, Status::Active);
    // no leaving once Active
    fails(t.client.try_leave(&id, &t.members[0]), Error::NotOpen);
}
