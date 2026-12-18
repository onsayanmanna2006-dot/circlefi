#![no_std]
// `events().publish` is deprecated in SDK 30, but it keeps the exact topic/data shapes the frontend expects.
#![allow(deprecated)]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error, symbol_short, token,
    Address, Env, IntoVal, Map, String, Symbol, Vec,
};

#[cfg(test)]
mod test;

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    NotFound = 1,
    BadParams = 2,
    NotOpen = 3,
    AlreadyJoined = 4,
    NotActive = 5,
    NotMember = 6,
    AlreadyPaid = 7,
    TooLate = 8,
    TooEarly = 9,
    NotDone = 10,
    NothingToWithdraw = 11,
    /// Fixed order: only the last joiner may leave, otherwise later members' positions would shift.
    NotLast = 12,
    NotBidMode = 13,
    BidTooLow = 14,
    AlreadyWon = 15,
    BidClosed = 16,
    /// Emergency: a request already exists for this round.
    EmergencyOpen = 17,
    /// Emergency: this member already used their one request in this circle.
    EmergencyUsed = 18,
    /// Emergency: requester already received the pot or missed a payment.
    NotInGoodStanding = 19,
    /// Emergency: payee is the requester or the contract itself.
    BadPayee = 20,
    /// Emergency: the requester's collateral plus hold-back could not keep the circle covered.
    NotCovered = 21,
    NoEmergency = 22,
    VotingClosed = 23,
    AlreadyVoted = 24,
    RequesterCannotVote = 25,
    /// Emergency: everyone has paid or the deadline passed, so the payout is due and the round is closed to requests.
    PayoutDue = 26,
}

/// How the pot winner is chosen each round.
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum PayoutMode {
    /// Join order.
    Fixed,
    /// Soroban PRNG among members not yet paid.
    Random,
    /// Chit-fund auction: the highest discount wins the pot minus the discount,
    /// the discount is split equally among all other members.
    Bid,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum Status {
    Open,
    Active,
    Done,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Circle {
    pub token: Address,
    pub amount: i128,
    pub size: u32,
    pub period: u64,
    pub mode: PayoutMode,
    /// Bid mode: bids are accepted during the first `bid_window` seconds of each round.
    pub bid_window: u64,
    pub status: Status,
    /// 0-based index of the round being played. The winner of round r holds position r + 1.
    pub round: u32,
    pub deadline: u64,
    /// Join order.
    pub members: Vec<Address>,
    /// Members who already received the pot, in payout order.
    pub winners: Vec<Address>,
    pub locked: Map<Address, i128>,
    pub paid: Vec<Address>,
    /// Everyone who missed at least one round.
    pub defaulted: Vec<Address>,
    /// Current best bid of this round (Bid mode).
    pub bid_who: Option<Address>,
    pub bid_amt: i128,
}

/// What happened in a finished round.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RoundRecord {
    pub winner: Address,
    /// Gross pot (paid contributions + collateral used).
    pub pot: i128,
    pub discount: i128,
    pub defaulted: Vec<Address>,
    /// Total collateral taken to cover missed payments.
    pub covered: i128,
}

/// Emergency payout request lifecycle.
#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum EmStatus {
    Open,
    /// Passed; the next `payout` sends this round's pot to the payee.
    Approved,
    /// Too many "no" votes for it to pass.
    Rejected,
    /// Not decided before the window or the round ended: nothing moved.
    Expired,
    Paid,
}

/// A member asks the circle to send this round's pot (up to `amount`) to a named payee for an emergency.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Emergency {
    pub requester: Address,
    pub payee: Address,
    pub amount: i128,
    pub reason: String,
    pub round: u32,
    pub deadline: u64,
    pub yes: Vec<Address>,
    pub no: Vec<Address>,
    pub status: EmStatus,
    /// What the payee actually received (set at payout; at most `amount`).
    pub paid: i128,
}

/// On-chain savings credit history.
#[contracttype]
#[derive(Clone, Debug, Default, Eq, PartialEq)]
pub struct Reputation {
    pub circles_completed: u32,
    pub rounds_paid_on_time: u32,
    pub defaults: u32,
}

#[contracttype]
enum DataKey {
    /// Emergency request of (circle, round): at most one per round.
    Em(u32, u32),
    /// Members who already used their one emergency request in a circle.
    EmUsed(u32),
    Next,
    Circle(u32),
    Round(u32, u32),
    Rep(Address),
    /// Original deployment whose `reputation()` history is also counted (set once in the constructor).
    Legacy,
}

/// Reputation tiers, checked top to bottom: (minimum on-time payments, percent of the full collateral
/// the member has to lock). Any missed payment, or fewer than 3 on-time payments, means 100%.
const TIERS: [(u32, i128); 2] = [(6, 50), (3, 75)];
const FULL_PERCENT: i128 = 100;

// ~5 s per ledger. Network max entry TTL is ~31 days, so we extend to 30 and refresh once <29 remain.
const DAY: u32 = 17_280;
const BUMP_TO: u32 = 30 * DAY;
const BUMP_AT: u32 = BUMP_TO - DAY;

fn load(env: &Env, id: u32) -> Circle {
    env.storage()
        .persistent()
        .get(&DataKey::Circle(id))
        .unwrap_or_else(|| panic_with_error!(env, Error::NotFound))
}

/// Payments a member still owes after receiving the pot at `pos` (1-based).
fn required(c: &Circle, pos: u32) -> i128 {
    c.amount * (c.size - pos) as i128
}

fn send(env: &Env, c: &Circle, to: &Address, amt: i128) {
    if amt > 0 {
        token::Client::new(env, &c.token).transfer(&env.current_contract_address(), to, &amt);
    }
}

fn bump_rep(env: &Env, who: &Address, f: impl FnOnce(&mut Reputation)) {
    let key = DataKey::Rep(who.clone());
    let mut r: Reputation = env.storage().persistent().get(&key).unwrap_or_default();
    f(&mut r);
    env.storage().persistent().set(&key, &r);
    env.storage().persistent().extend_ttl(&key, BUMP_AT, BUMP_TO);
}

/// Own history plus the original deployment's, so people who already saved keep their record.
fn history(env: &Env, who: &Address) -> Reputation {
    let mut r: Reputation = env.storage().persistent().get(&DataKey::Rep(who.clone())).unwrap_or_default();
    if let Some(old) = env.storage().instance().get::<_, Address>(&DataKey::Legacy) {
        let args: Vec<soroban_sdk::Val> = soroban_sdk::vec![env, who.into_val(env)];
        let o: Reputation = env.invoke_contract(&old, &Symbol::new(env, "reputation"), args);
        r.circles_completed += o.circles_completed;
        r.rounds_paid_on_time += o.rounds_paid_on_time;
        r.defaults += o.defaults;
    }
    r
}

fn percent_for(r: &Reputation) -> i128 {
    if r.defaults > 0 {
        return FULL_PERCENT;
    }
    for (min_paid, pct) in TIERS {
        if r.rounds_paid_on_time >= min_paid {
            return pct;
        }
    }
    FULL_PERCENT
}

/// What `who` locks to take the seat whose full requirement is `base` (rounded up, never below 1 unless base is 0).
fn reduced(base: i128, pct: i128) -> i128 {
    (base * pct + 99) / 100
}

fn save_em(env: &Env, id: u32, round: u32, e: &Emergency) {
    let key = DataKey::Em(id, round);
    env.storage().persistent().set(&key, e);
    env.storage().persistent().extend_ttl(&key, BUMP_AT, BUMP_TO);
}

fn unpaid(env: &Env, c: &Circle) -> Vec<Address> {
    let mut v = Vec::new(env);
    for m in c.members.iter() {
        if !c.winners.contains(&m) {
            v.push_back(m);
        }
    }
    v
}

/// Seat whose requirement is locked at join: the next free seat in Fixed order, else the worst case (1).
fn seat_of(c: &Circle) -> u32 {
    if c.mode == PayoutMode::Fixed { c.members.len() + 1 } else { 1 }
}

fn save(env: &Env, id: u32, c: &Circle) {
    let key = DataKey::Circle(id);
    env.storage().persistent().set(&key, c);
    env.storage().persistent().extend_ttl(&key, BUMP_AT, BUMP_TO);
    // the id counter and the contract instance itself must outlive the circles
    env.storage().instance().extend_ttl(BUMP_AT, BUMP_TO);
}

#[contract]
pub struct CircleFi;

#[contractimpl]
impl CircleFi {
    /// `legacy`: the original CircleFi deployment whose credit history should also count.
    pub fn __constructor(env: Env, legacy: Option<Address>) {
        if let Some(a) = legacy {
            env.storage().instance().set(&DataKey::Legacy, &a);
        }
    }

    /// Percent of the full collateral `who` has to lock, from their recorded history (see `TIERS`).
    pub fn collateral_percent(env: Env, who: Address) -> u32 {
        percent_for(&history(&env, &who)) as u32
    }

    /// Exactly what `who` would lock if they joined circle `id` now.
    pub fn join_collateral(env: Env, id: u32, who: Address) -> i128 {
        let c = load(&env, id);
        reduced(required(&c, seat_of(&c)), percent_for(&history(&env, &who)))
    }

    /// `bid_window` only matters in Bid mode (1..=period seconds); it is ignored otherwise.
    pub fn create(
        env: Env,
        creator: Address,
        token: Address,
        amount: i128,
        size: u32,
        period: u64,
        mode: PayoutMode,
        bid_window: u64,
    ) -> u32 {
        creator.require_auth();
        let bid_ok = mode != PayoutMode::Bid || (1..=period).contains(&bid_window);
        if amount <= 0 || !(2..=50).contains(&size) || period == 0 || !bid_ok {
            panic_with_error!(&env, Error::BadParams);
        }
        let id: u32 = env.storage().instance().get(&DataKey::Next).unwrap_or(1);
        env.storage().instance().set(&DataKey::Next, &(id + 1));
        let c = Circle {
            token,
            amount,
            size,
            period,
            mode,
            bid_window: if mode == PayoutMode::Bid { bid_window } else { 0 },
            status: Status::Open,
            round: 0,
            deadline: 0,
            members: Vec::new(&env),
            winners: Vec::new(&env),
            locked: Map::new(&env),
            paid: Vec::new(&env),
            defaulted: Vec::new(&env),
            bid_who: None,
            bid_amt: 0,
        };
        save(&env, id, &c);
        env.events().publish((symbol_short!("created"),), id);
        id
    }

    /// Collateral for the member who receives the pot at `position` (1-based): the payments
    /// they still owe afterwards, `amount * (size - position)`. The last receiver locks 0.
    pub fn required_collateral(env: Env, id: u32, position: u32) -> i128 {
        let c = load(&env, id);
        if position == 0 || position > c.size {
            panic_with_error!(&env, Error::BadParams);
        }
        required(&c, position)
    }

    /// Fixed order locks the collateral of the member's seat. Random and Bid do not know the
    /// position yet, so they lock the worst case (position 1); the extra comes back on winning.
    pub fn join(env: Env, id: u32, member: Address) {
        member.require_auth();
        let mut c = load(&env, id);
        if c.status != Status::Open {
            panic_with_error!(&env, Error::NotOpen);
        }
        if c.members.contains(&member) {
            panic_with_error!(&env, Error::AlreadyJoined);
        }
        let lock = reduced(required(&c, seat_of(&c)), percent_for(&history(&env, &member)));
        if lock > 0 {
            token::Client::new(&env, &c.token).transfer(
                &member,
                &env.current_contract_address(),
                &lock,
            );
        }
        c.members.push_back(member.clone());
        c.locked.set(member.clone(), lock);
        if c.members.len() == c.size {
            c.status = Status::Active;
            c.deadline = env.ledger().timestamp() + c.period;
        }
        save(&env, id, &c);
        env.events().publish((symbol_short!("joined"), id), member);
    }

    /// While the circle is still Open, a member can leave and get their collateral back.
    /// In Fixed order only the last joiner can, so nobody's seat (and collateral) shifts.
    pub fn leave(env: Env, id: u32, member: Address) {
        member.require_auth();
        let mut c = load(&env, id);
        if c.status != Status::Open {
            panic_with_error!(&env, Error::NotOpen);
        }
        let idx = c
            .members
            .first_index_of(&member)
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotMember));
        if c.mode == PayoutMode::Fixed && idx + 1 != c.members.len() {
            panic_with_error!(&env, Error::NotLast);
        }
        let refund = c.locked.get(member.clone()).unwrap_or(0);
        c.members.remove(idx);
        c.locked.remove(member.clone());
        send(&env, &c, &member, refund);
        save(&env, id, &c);
        env.events().publish((symbol_short!("left"), id), member);
    }

    pub fn contribute(env: Env, id: u32, member: Address) {
        member.require_auth();
        let mut c = load(&env, id);
        if c.status != Status::Active {
            panic_with_error!(&env, Error::NotActive);
        }
        if !c.members.contains(&member) {
            panic_with_error!(&env, Error::NotMember);
        }
        if c.paid.contains(&member) {
            panic_with_error!(&env, Error::AlreadyPaid);
        }
        if env.ledger().timestamp() >= c.deadline {
            panic_with_error!(&env, Error::TooLate);
        }
        token::Client::new(&env, &c.token).transfer(
            &member,
            &env.current_contract_address(),
            &c.amount,
        );
        c.paid.push_back(member.clone());
        let round = c.round;
        save(&env, id, &c);
        bump_rep(&env, &member, |r| r.rounds_paid_on_time += 1);
        env.events().publish((symbol_short!("paid"), id, round), member);
    }

    /// Bid mode: offer a discount (0 < discount <= full pot) for winning this round's pot.
    /// Only members who have not received the pot yet; must beat the current bid, so ties go
    /// to the earliest bid.
    pub fn bid(env: Env, id: u32, member: Address, discount: i128) {
        member.require_auth();
        let mut c = load(&env, id);
        if c.status != Status::Active {
            panic_with_error!(&env, Error::NotActive);
        }
        if c.mode != PayoutMode::Bid {
            panic_with_error!(&env, Error::NotBidMode);
        }
        if !c.members.contains(&member) {
            panic_with_error!(&env, Error::NotMember);
        }
        if c.winners.contains(&member) {
            panic_with_error!(&env, Error::AlreadyWon);
        }
        if env.ledger().timestamp() >= c.deadline - c.period + c.bid_window {
            panic_with_error!(&env, Error::BidClosed);
        }
        if discount <= 0 || discount > c.amount * c.size as i128 {
            panic_with_error!(&env, Error::BadParams);
        }
        if discount <= c.bid_amt {
            panic_with_error!(&env, Error::BidTooLow);
        }
        c.bid_who = Some(member.clone());
        c.bid_amt = discount;
        let round = c.round;
        save(&env, id, &c);
        env.events().publish((Symbol::new(&env, "bid_placed"), id, round), (member, discount));
    }

    /// Anyone can call once everyone has paid or the round deadline has passed (and, in Bid
    /// mode, the bid window is closed). A missed contribution is taken from the defaulter's
    /// collateral, so the pot is full as long as that collateral lasts.
    pub fn payout(env: Env, id: u32) -> Address {
        let mut c = load(&env, id);
        if c.status != Status::Active {
            panic_with_error!(&env, Error::NotActive);
        }
        let now = env.ledger().timestamp();
        let round = c.round;
        if c.mode == PayoutMode::Bid && now < c.deadline - c.period + c.bid_window {
            panic_with_error!(&env, Error::TooEarly);
        }
        if c.paid.len() < c.members.len() && now < c.deadline {
            panic_with_error!(&env, Error::TooEarly);
        }

        let mut pot = c.paid.len() as i128 * c.amount;
        let mut covered = 0;
        let mut missed = Vec::new(&env);
        for m in c.members.iter() {
            if c.paid.contains(&m) {
                continue;
            }
            let have = c.locked.get(m.clone()).unwrap_or(0);
            let used = have.min(c.amount);
            c.locked.set(m.clone(), have - used);
            pot += used;
            covered += used;
            if !c.defaulted.contains(&m) {
                c.defaulted.push_back(m.clone());
            }
            bump_rep(&env, &m, |r| r.defaults += 1);
            env.events().publish((symbol_short!("defaulted"), id, round), m.clone());
            if used > 0 {
                env.events().publish((Symbol::new(&env, "collateral_used"), id, round), (m.clone(), used));
            }
            missed.push_back(m);
        }

        // An approved emergency request redirects this round's pot to its payee (see `open_emergency`).
        let em: Option<Emergency> = env.storage().persistent().get(&DataKey::Em(id, round));
        let winner: Address;
        let discount: i128;
        if let Some(mut e) = em.filter(|e| e.status == EmStatus::Approved) {
            // The requester's turn is consumed. SAFETY INVARIANT as for any winner: after this, their locked
            // collateral covers every payment they still owe. What is not sent to the payee stays locked as
            // their collateral (returned in `withdraw`), and the payee amount shrinks if the pot ended up short.
            winner = e.requester.clone();
            let have = c.locked.get(winner.clone()).unwrap_or(0);
            let shortfall = (required(&c, round + 1) - have).max(0).min(pot);
            let paid_out = e.amount.min(pot - shortfall);
            let keep = pot - paid_out;
            send(&env, &c, &e.payee, paid_out);
            c.winners.push_back(winner.clone());
            c.locked.set(winner.clone(), have + keep);
            discount = 0;
            e.status = EmStatus::Paid;
            e.paid = paid_out;
            save_em(&env, id, round, &e);
            env.events().publish((Symbol::new(&env, "em_paid"), id, round), (e.payee.clone(), paid_out, keep));
        } else {
            // A request still undecided when the round ends lapses.
            if let Some(mut e) = env.storage().persistent().get::<_, Emergency>(&DataKey::Em(id, round)) {
                if e.status == EmStatus::Open {
                    e.status = EmStatus::Expired;
                    save_em(&env, id, round, &e);
                }
            }
            winner = match c.mode {
                // first member who has not received the pot (= join order; also correct after an emergency took a turn)
                PayoutMode::Fixed => unpaid(&env, &c).get(0).unwrap(),
                PayoutMode::Random => {
                    let pool = unpaid(&env, &c);
                    let i = env.prng().gen_range::<u64>(0..pool.len() as u64);
                    pool.get(i as u32).unwrap()
                }
                PayoutMode::Bid => c
                    .bid_who
                    .clone()
                    .unwrap_or_else(|| unpaid(&env, &c).get(0).unwrap()),
            };

            // SAFETY INVARIANT: a member who received the pot always has locked collateral >= the payments
            // they still owe. A reduced-collateral winner has the shortfall withheld from the prize and locked
            // (it comes back in `withdraw`), so a later default can never leave the others short.
            let target = required(&c, round + 1);
            let have = c.locked.get(winner.clone()).unwrap_or(0);
            let retain = (target - have).max(0).min(pot);

            // Bid: the winner gives up `discount`, split equally among everyone else. The discount is capped
            // so the retained amount still fits in the prize. Integer-division dust stays with the winner.
            discount = if c.bid_who.is_some() { c.bid_amt.min(pot - retain) } else { 0 };
            let others = c.size as i128 - 1;
            let share = discount / others;
            for m in c.members.iter() {
                if m != winner {
                    send(&env, &c, &m, share);
                }
            }
            send(&env, &c, &winner, pot - share * others - retain);

            c.winners.push_back(winner.clone());
            if retain > 0 {
                c.locked.set(winner.clone(), have + retain);
                env.events().publish((Symbol::new(&env, "retained"), id, round), (winner.clone(), retain));
            }
            // Collateral beyond what the winner still owes is released now that their seat is known.
            let extra = have - have.min(target);
            if extra > 0 {
                c.locked.set(winner.clone(), have - extra);
                send(&env, &c, &winner, extra);
                env.events().publish((symbol_short!("unlocked"), id, round), (winner.clone(), extra));
            }
        }

        let rec = RoundRecord { winner: winner.clone(), pot, discount, defaulted: missed, covered };
        let rkey = DataKey::Round(id, round);
        env.storage().persistent().set(&rkey, &rec);
        env.storage().persistent().extend_ttl(&rkey, BUMP_AT, BUMP_TO);

        c.round += 1;
        c.paid = Vec::new(&env);
        c.bid_who = None;
        c.bid_amt = 0;
        if c.round == c.size {
            c.status = Status::Done;
            for m in c.members.iter() {
                if !c.defaulted.contains(&m) {
                    bump_rep(&env, &m, |r| r.circles_completed += 1);
                }
            }
        } else {
            c.deadline = now + c.period;
        }
        save(&env, id, &c);
        env.events()
            .publish((symbol_short!("payout"), id, round), (winner.clone(), pot, discount));
        winner
    }

    /// After the circle is Done, returns whatever collateral was not used.
    pub fn withdraw(env: Env, id: u32, member: Address) -> i128 {
        member.require_auth();
        let mut c = load(&env, id);
        if c.status != Status::Done {
            panic_with_error!(&env, Error::NotDone);
        }
        let amt = c.locked.get(member.clone()).unwrap_or(0);
        if amt == 0 {
            panic_with_error!(&env, Error::NothingToWithdraw);
        }
        c.locked.set(member.clone(), 0);
        send(&env, &c, &member, amt);
        save(&env, id, &c);
        env.events().publish((symbol_short!("withdrawn"), id), (member, amt));
        amt
    }

    /// Ask the circle to send this round's pot (up to `amount`) to `payee` for an emergency (clinic, school, vendor),
    /// never to the requester. Rules: the requester is a member who has not received the pot and never missed a
    /// payment; one request per member per circle and one per round; not when the payout is already due; the payee
    /// is not the requester; `amount` is at most the full pot. SAFETY: the request is rejected here unless, after
    /// paying `amount`, the requester's locked collateral (plus what is kept from the pot) covers everything they
    /// still owe. `window` is the voting time in seconds (1..=period).
    pub fn open_emergency(env: Env, id: u32, requester: Address, payee: Address, amount: i128, reason: String, window: u64) {
        requester.require_auth();
        let c = load(&env, id);
        if c.status != Status::Active {
            panic_with_error!(&env, Error::NotActive);
        }
        if !c.members.contains(&requester) {
            panic_with_error!(&env, Error::NotMember);
        }
        if c.winners.contains(&requester) || c.defaulted.contains(&requester) {
            panic_with_error!(&env, Error::NotInGoodStanding);
        }
        let used: Vec<Address> = env.storage().persistent().get(&DataKey::EmUsed(id)).unwrap_or(Vec::new(&env));
        if used.contains(&requester) {
            panic_with_error!(&env, Error::EmergencyUsed);
        }
        if payee == requester || payee == env.current_contract_address() {
            panic_with_error!(&env, Error::BadPayee);
        }
        let full_pot = c.amount * c.size as i128;
        if amount <= 0 || amount > full_pot || reason.len() == 0 || reason.len() > 140 || window == 0 || window > c.period {
            panic_with_error!(&env, Error::BadParams);
        }
        if (c.paid.len() == c.members.len()) || env.ledger().timestamp() >= c.deadline {
            panic_with_error!(&env, Error::PayoutDue);
        }
        if env.storage().persistent().has(&DataKey::Em(id, c.round)) {
            panic_with_error!(&env, Error::EmergencyOpen);
        }
        let have = c.locked.get(requester.clone()).unwrap_or(0);
        let shortfall = (required(&c, c.round + 1) - have).max(0);
        if amount + shortfall > full_pot {
            panic_with_error!(&env, Error::NotCovered);
        }
        let e = Emergency {
            requester: requester.clone(),
            payee,
            amount,
            reason,
            round: c.round,
            deadline: env.ledger().timestamp() + window,
            yes: Vec::new(&env),
            no: Vec::new(&env),
            status: EmStatus::Open,
            paid: 0,
        };
        save_em(&env, id, c.round, &e);
        let mut used = used;
        used.push_back(requester.clone());
        env.storage().persistent().set(&DataKey::EmUsed(id), &used);
        env.storage().persistent().extend_ttl(&DataKey::EmUsed(id), BUMP_AT, BUMP_TO);
        env.events().publish((Symbol::new(&env, "em_opened"), id, c.round), (requester, amount));
    }

    /// Vote on the current round's emergency request. Members only, once each, never the requester. It passes as
    /// soon as MORE THAN HALF of the OTHER members vote yes, and is rejected as soon as it can no longer reach that.
    pub fn vote_emergency(env: Env, id: u32, voter: Address, yes: bool) {
        voter.require_auth();
        let c = load(&env, id);
        if c.status != Status::Active {
            panic_with_error!(&env, Error::NotActive);
        }
        let mut e: Emergency = env
            .storage()
            .persistent()
            .get(&DataKey::Em(id, c.round))
            .unwrap_or_else(|| panic_with_error!(&env, Error::NoEmergency));
        if e.status != EmStatus::Open || env.ledger().timestamp() >= e.deadline {
            panic_with_error!(&env, Error::VotingClosed);
        }
        if !c.members.contains(&voter) {
            panic_with_error!(&env, Error::NotMember);
        }
        if voter == e.requester {
            panic_with_error!(&env, Error::RequesterCannotVote);
        }
        if e.yes.contains(&voter) || e.no.contains(&voter) {
            panic_with_error!(&env, Error::AlreadyVoted);
        }
        if yes {
            e.yes.push_back(voter.clone());
        } else {
            e.no.push_back(voter.clone());
        }
        let others = c.members.len() as i128 - 1;
        if e.yes.len() as i128 * 2 > others {
            e.status = EmStatus::Approved;
        } else if e.no.len() as i128 * 2 >= others {
            e.status = EmStatus::Rejected;
        }
        save_em(&env, id, c.round, &e);
        env.events().publish((Symbol::new(&env, "em_voted"), id, c.round), (voter, yes));
    }

    /// Anyone can close an undecided request once its voting window is over. No money moves.
    pub fn expire_emergency(env: Env, id: u32) {
        let c = load(&env, id);
        let mut e: Emergency = env
            .storage()
            .persistent()
            .get(&DataKey::Em(id, c.round))
            .unwrap_or_else(|| panic_with_error!(&env, Error::NoEmergency));
        if e.status != EmStatus::Open || env.ledger().timestamp() < e.deadline {
            panic_with_error!(&env, Error::TooEarly);
        }
        e.status = EmStatus::Expired;
        save_em(&env, id, c.round, &e);
        env.events().publish((Symbol::new(&env, "em_expired"), id, c.round), e.requester);
    }

    /// The emergency request of a round, if any.
    pub fn emergency(env: Env, id: u32, round: u32) -> Option<Emergency> {
        env.storage().persistent().get(&DataKey::Em(id, round))
    }

    pub fn get(env: Env, id: u32) -> Circle {
        load(&env, id)
    }

    /// Result of a finished round (0-based). Panics with NotFound while it is still running.
    pub fn round_info(env: Env, id: u32, round: u32) -> RoundRecord {
        env.storage()
            .persistent()
            .get(&DataKey::Round(id, round))
            .unwrap_or_else(|| panic_with_error!(&env, Error::NotFound))
    }

    /// Savings credit history of an address; all zeros if it has never taken part.
    pub fn reputation(env: Env, who: Address) -> Reputation {
        history(&env, &who)
    }

    /// Up to `limit` (max 50) circles with id >= `start`, oldest first. Ids begin at 1.
    /// The UI filters by `status` (e.g. Open) and pages by passing last id + 1.
    pub fn list(env: Env, start: u32, limit: u32) -> Vec<(u32, Circle)> {
        let next: u32 = env.storage().instance().get(&DataKey::Next).unwrap_or(1);
        let end = next.min(start.max(1).saturating_add(limit.min(50)));
        let mut out = Vec::new(&env);
        for id in start.max(1)..end {
            out.push_back((id, load(&env, id)));
        }
        out
    }
}
