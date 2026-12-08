#![no_std]
// `events().publish` is deprecated in SDK 30, but it keeps the exact topic/data shapes the frontend expects.
#![allow(deprecated)]

use soroban_sdk::{
    contract, contracterror, contractimpl, contracttype, panic_with_error, symbol_short, token,
    Address, Env, Map, Vec,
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
    pub collateral: i128,
    pub size: u32,
    pub period: u64,
    pub status: Status,
    /// 0-based index of the round being played; also the index of the winning member.
    pub round: u32,
    pub deadline: u64,
    pub members: Vec<Address>,
    pub locked: Map<Address, i128>,
    pub paid: Vec<Address>,
    pub defaulted: Vec<Address>,
}

#[contracttype]
enum DataKey {
    Next,
    Circle(u32),
}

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
    pub fn create(
        env: Env,
        creator: Address,
        token: Address,
        amount: i128,
        collateral: i128,
        size: u32,
        period: u64,
    ) -> u32 {
        creator.require_auth();
        if amount <= 0 || collateral < 0 || !(2..=50).contains(&size) || period == 0 {
            panic_with_error!(&env, Error::BadParams);
        }
        let id: u32 = env.storage().instance().get(&DataKey::Next).unwrap_or(1);
        env.storage().instance().set(&DataKey::Next, &(id + 1));
        let c = Circle {
            token,
            amount,
            collateral,
            size,
            period,
            status: Status::Open,
            round: 0,
            deadline: 0,
            members: Vec::new(&env),
            locked: Map::new(&env),
            paid: Vec::new(&env),
            defaulted: Vec::new(&env),
        };
        save(&env, id, &c);
        env.events().publish((symbol_short!("created"),), id);
        id
    }

    pub fn join(env: Env, id: u32, member: Address) {
        member.require_auth();
        let mut c = load(&env, id);
        if c.status != Status::Open {
            panic_with_error!(&env, Error::NotOpen);
        }
        if c.members.contains(&member) {
            panic_with_error!(&env, Error::AlreadyJoined);
        }
        token::Client::new(&env, &c.token).transfer(
            &member,
            &env.current_contract_address(),
            &c.collateral,
        );
        c.members.push_back(member.clone());
        c.locked.set(member.clone(), c.collateral);
        if c.members.len() == c.size {
            c.status = Status::Active;
            c.deadline = env.ledger().timestamp() + c.period;
        }
        save(&env, id, &c);
        env.events().publish((symbol_short!("joined"), id), member);
    }

    /// While the circle is still Open, a member can leave and get their collateral back.
    /// Join order of the remaining members is preserved.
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
        let refund = c.locked.get(member.clone()).unwrap_or(0);
        c.members.remove(idx);
        c.locked.remove(member.clone());
        if refund > 0 {
            token::Client::new(&env, &c.token).transfer(
                &env.current_contract_address(),
                &member,
                &refund,
            );
        }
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
        env.events().publish((symbol_short!("paid"), id, round), member);
    }

    /// Anyone can call once everyone has paid or the round deadline has passed.
    /// Missing contributions are covered from the defaulter's collateral (as far as it goes).
    pub fn payout(env: Env, id: u32) -> Address {
        let mut c = load(&env, id);
        if c.status != Status::Active {
            panic_with_error!(&env, Error::NotActive);
        }
        let now = env.ledger().timestamp();
        if c.paid.len() < c.members.len() && now < c.deadline {
            panic_with_error!(&env, Error::TooEarly);
        }

        let mut pot = c.paid.len() as i128 * c.amount;
        for m in c.members.iter() {
            if c.paid.contains(&m) {
                continue;
            }
            let have = c.locked.get(m.clone()).unwrap_or(0);
            let slash = have.min(c.amount);
            c.locked.set(m.clone(), have - slash);
            pot += slash;
            if !c.defaulted.contains(&m) {
                c.defaulted.push_back(m);
            }
        }

        let winner = c.members.get(c.round).unwrap();
        if pot > 0 {
            token::Client::new(&env, &c.token).transfer(
                &env.current_contract_address(),
                &winner,
                &pot,
            );
        }
        let round = c.round;
        c.round += 1;
        c.paid = Vec::new(&env);
        if c.round == c.size {
            c.status = Status::Done;
        } else {
            c.deadline = now + c.period;
        }
        save(&env, id, &c);
        env.events()
            .publish((symbol_short!("payout"), id, round), (winner.clone(), pot));
        winner
    }

    /// After the circle is Done, returns whatever collateral was not slashed.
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
        token::Client::new(&env, &c.token).transfer(&env.current_contract_address(), &member, &amt);
        save(&env, id, &c);
        amt
    }

    pub fn get(env: Env, id: u32) -> Circle {
        load(&env, id)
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
