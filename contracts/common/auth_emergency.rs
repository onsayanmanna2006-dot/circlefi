// circle_v3 only: authorization and rule checks around the emergency payout by vote. Included after auth_core.rs
// (it uses that file's helpers). Calls under test carry explicit per-call authorization, never mock_all_auths.
use soroban_sdk::String as SStr;

fn why(c: &Ctx) -> SStr {
    SStr::from_str(&c.env, "Clinic bill")
}

/// Open a request as `who` (explicitly signed). Returns nothing; asserts it was accepted.
fn open_as(c: &Ctx, id: u32, who: &Address, payee: &Address) {
    let args: soroban_sdk::Vec<Val> = (id, who.clone(), payee.clone(), AMOUNT, why(c), 500_u64).into_val(&c.env);
    sign(c, who, "open_emergency", args, None);
    c.client.open_emergency(&id, who, payee, &AMOUNT, &why(c), &500);
}

fn vote_as(c: &Ctx, id: u32, who: &Address, yes: bool) -> Result<(), Result<soroban_sdk::Error, soroban_sdk::InvokeError>> {
    sign(c, who, "vote_emergency", (id, who.clone(), yes).into_val(&c.env), None);
    match c.client.try_vote_emergency(&id, who, &yes) {
        Ok(_) => Ok(()),
        Err(e) => Err(e),
    }
}

#[test]
fn emergency_a_non_member_cannot_request_or_vote() {
    let (c, id) = active(4, PayoutMode::Fixed);
    let s = Address::generate(&c.env);
    let payee = Address::generate(&c.env);
    let args: soroban_sdk::Vec<Val> = (id, s.clone(), payee.clone(), AMOUNT, why(&c), 500_u64).into_val(&c.env);
    sign(&c, &s, "open_emergency", args, None);
    fails(c.client.try_open_emergency(&id, &s, &payee, &AMOUNT, &why(&c), &500), Error::NotMember);
    assert!(c.client.emergency(&id, &0).is_none(), "nothing was opened");

    let req = c.members[1].clone();
    open_as(&c, id, &req, &payee);
    fails(vote_as(&c, id, &s, true), Error::NotMember);
    assert_eq!(c.client.emergency(&id, &0).unwrap().yes.len(), 0, "the stranger's vote was not counted");
}

#[test]
fn emergency_a_member_cannot_request_or_vote_as_another_member() {
    let (c, id) = active(4, PayoutMode::Fixed);
    let (a, b) = (c.members[0].clone(), c.members[1].clone());
    let payee = Address::generate(&c.env);
    // A signs a request that names B as the requester.
    let args: soroban_sdk::Vec<Val> = (id, b.clone(), payee.clone(), AMOUNT, why(&c), 500_u64).into_val(&c.env);
    sign(&c, &a, "open_emergency", args, None);
    is_auth_error(c.client.try_open_emergency(&id, &b, &payee, &AMOUNT, &why(&c), &500));
    assert!(c.client.emergency(&id, &0).is_none());

    // A real request by B; then A signs a vote that names C.
    open_as(&c, id, &b, &payee);
    let cc = c.members[2].clone();
    sign(&c, &a, "vote_emergency", (id, cc.clone(), true).into_val(&c.env), None);
    is_auth_error(c.client.try_vote_emergency(&id, &cc, &true));
    sign_nothing(&c);
    is_auth_error(c.client.try_vote_emergency(&id, &cc, &true));
    let e = c.client.emergency(&id, &0).unwrap();
    assert_eq!((e.yes.len(), e.no.len()), (0, 0), "no vote was recorded for C");
}

#[test]
fn emergency_the_requester_cannot_name_themselves_or_the_contract_as_payee() {
    let (c, id) = active(4, PayoutMode::Fixed);
    let r = c.members[1].clone();
    for payee in [r.clone(), c.client.address.clone()] {
        let args: soroban_sdk::Vec<Val> = (id, r.clone(), payee.clone(), AMOUNT, why(&c), 500_u64).into_val(&c.env);
        sign(&c, &r, "open_emergency", args, None);
        fails(c.client.try_open_emergency(&id, &r, &payee, &AMOUNT, &why(&c), &500), Error::BadPayee);
    }
    assert!(c.client.emergency(&id, &0).is_none());
}

#[test]
fn emergency_the_requester_cannot_vote_and_nobody_votes_twice() {
    let (c, id) = active(5, PayoutMode::Fixed);
    let r = c.members[1].clone();
    let payee = Address::generate(&c.env);
    open_as(&c, id, &r, &payee);

    fails(vote_as(&c, id, &r, true), Error::RequesterCannotVote);
    fails(vote_as(&c, id, &r, false), Error::RequesterCannotVote);
    assert_eq!(c.client.emergency(&id, &0).unwrap().yes.len(), 0);

    let v = c.members[2].clone();
    vote_as(&c, id, &v, false).unwrap(); // one "no" is not yet enough to decide with four others
    let after_first = c.client.emergency(&id, &0).unwrap();
    assert_eq!((after_first.yes.len(), after_first.no.len()), (0, 1));
    fails(vote_as(&c, id, &v, false), Error::AlreadyVoted); // same vote again
    fails(vote_as(&c, id, &v, true), Error::AlreadyVoted); // changing the vote
    let after = c.client.emergency(&id, &0).unwrap();
    assert_eq!((after.yes.len(), after.no.len()), (0, 1), "the tally did not move");
}

#[test]
fn emergency_money_only_moves_after_approval_and_only_to_the_named_payee() {
    let (c, id) = active(4, PayoutMode::Fixed);
    let r = c.members[1].clone();
    let payee = Address::generate(&c.env);
    open_as(&c, id, &r, &payee);
    c.env.mock_all_auths(); // arranging: everyone pays this round
    c.pay_all(id, &[]);
    c.advance(PERIOD);
    // Nobody voted yes, so the request is still pending: the payout goes to the normal winner, not the payee.
    sign_nothing(&c);
    let winner = c.client.payout(&id);
    assert_eq!(winner, c.members[0]);
    assert_eq!(c.token.balance(&payee), 0, "a pending request moved no money");
}
