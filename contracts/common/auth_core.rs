// Negative authorization tests shared by circle, circle_v2 and circle_v3 (included from each crate's test.rs).
// Method: arrange state with mock_all_auths (as every other test does), then RESET to explicit per-call authorization
// (`mock_auths`) and run the case under test. A call succeeds only if the exact address named in it signed that exact call.
use super::*;
#[allow(unused_imports)]
use soroban_sdk::{
    testutils::{Address as _, MockAuth, MockAuthInvoke},
    xdr::{ScErrorCode, ScErrorType},
    IntoVal, Val,
};

/// Authorize exactly one invocation, signed by `who`, and nothing else. `pull` also authorizes the token transfer
/// the contract makes from `who` to itself (what a member signs when paying in).
fn sign(c: &Ctx, who: &Address, fn_name: &'static str, args: soroban_sdk::Vec<Val>, pull: Option<i128>) {
    let token_args: soroban_sdk::Vec<Val> = (who.clone(), c.client.address.clone(), pull.unwrap_or(0)).into_val(&c.env);
    let pull_call = MockAuthInvoke { contract: &c.token.address, fn_name: "transfer", args: token_args, sub_invokes: &[] };
    let sub: &[MockAuthInvoke] = if pull.is_some() { core::slice::from_ref(&pull_call) } else { &[] };
    c.env.mock_auths(&[MockAuth {
        address: who,
        invoke: &MockAuthInvoke { contract: &c.client.address, fn_name, args, sub_invokes: sub },
    }]);
}

/// Nobody authorized anything (for the permissionless functions, and to show a call really needs a signature).
fn sign_nothing(c: &Ctx) {
    c.env.mock_auths(&[]);
}

/// The call was refused by the host's authorization check ("Unauthorized function call for address"), not by a contract
/// rule: a contract rule would be Error(Contract, #n). The host reports a missing signature as InvalidAction, under
/// the Auth or Context error type depending on the call path.
fn is_auth_error<T: core::fmt::Debug>(r: Result<T, Result<soroban_sdk::Error, soroban_sdk::InvokeError>>) {
    let e = r.unwrap_err().expect("a host error, not an abort");
    let auth = soroban_sdk::Error::from_type_and_code(ScErrorType::Auth, ScErrorCode::InvalidAction);
    let ctx = soroban_sdk::Error::from_type_and_code(ScErrorType::Context, ScErrorCode::InvalidAction);
    assert!(e == auth || e == ctx, "expected an authorization failure, got {e:?}");
    assert!(!e.is_type(ScErrorType::Contract), "that was a contract rule, not an authorization failure");
}

/// A running circle: `n` members, everyone joined (so it is Active), not yet paid.
fn active(n: u32, mode: PayoutMode) -> (Ctx<'static>, u32) {
    let c = setup(n);
    let id = c.new_circle(n, mode);
    c.join_all(id);
    assert_eq!(c.client.get(&id).status, Status::Active);
    (c, id)
}

/// Play every round to the end with everyone paying on time, so the circle is Done and collateral is withdrawable.
fn finish(c: &Ctx, id: u32) {
    c.env.mock_all_auths();
    while c.client.get(&id).status == Status::Active {
        let bid = c.client.get(&id).mode == PayoutMode::Bid;
        if bid {
            c.advance(BID_WINDOW + 1);
        }
        c.pay_all(id, &[]);
        c.advance(PERIOD);
        c.client.payout(&id);
    }
    assert_eq!(c.client.get(&id).status, Status::Done);
}

#[test]
fn the_signing_setup_is_not_vacuous_the_right_signer_succeeds() {
    // Control: with the member's own explicit authorization (including the token pull), the same call goes through.
    let (c, id) = active(3, PayoutMode::Fixed);
    let b = c.members[1].clone();
    let before = c.bal(1);
    sign(&c, &b, "contribute", (id, b.clone()).into_val(&c.env), Some(AMOUNT));
    c.client.contribute(&id, &b);
    assert_eq!(c.bal(1), before - AMOUNT);
    assert!(c.client.get(&id).paid.contains(&b));
}

#[test]
fn a_call_with_no_signature_at_all_is_refused() {
    let (c, id) = active(3, PayoutMode::Fixed);
    sign_nothing(&c);
    is_auth_error(c.client.try_contribute(&id, &c.members[1]));
    assert_eq!(c.client.get(&id).paid.len(), 0);
}

#[test]
fn a_member_cannot_act_as_another_member() {
    let (c, id) = active(3, PayoutMode::Bid);
    let (a, b) = (c.members[0].clone(), c.members[1].clone());
    c.advance(0);
    let paid_before = c.client.get(&id).paid.len();
    let bal_b = c.bal(1);

    // A signs a call that NAMES B: pay.
    sign(&c, &a, "contribute", (id, b.clone()).into_val(&c.env), Some(AMOUNT));
    is_auth_error(c.client.try_contribute(&id, &b));
    // ...bid.
    sign(&c, &a, "bid", (id, b.clone(), 10_i128).into_val(&c.env), None);
    is_auth_error(c.client.try_bid(&id, &b, &10));
    // ...and A's signature for A's own call does not carry over to B's.
    sign(&c, &a, "contribute", (id, a.clone()).into_val(&c.env), Some(AMOUNT));
    is_auth_error(c.client.try_contribute(&id, &b));

    assert_eq!(c.client.get(&id).paid.len(), paid_before, "no payment was recorded for B");
    assert_eq!(c.bal(1), bal_b, "B's balance is untouched");
}

#[test]
fn a_member_cannot_join_leave_or_claim_for_another_member() {
    // Open circle: joining or leaving on someone else's behalf.
    let c = setup(3);
    let id = c.new_circle(3, PayoutMode::Fixed);
    let (a, b) = (c.members[0].clone(), c.members[1].clone());
    sign(&c, &a, "join", (id, b.clone()).into_val(&c.env), None);
    is_auth_error(c.client.try_join(&id, &b));
    assert!(!c.client.get(&id).members.contains(&b), "B was not enrolled by A");
    c.env.mock_all_auths();
    c.join_all(id);
    sign(&c, &a, "leave", (id, b.clone()).into_val(&c.env), None);
    is_auth_error(c.client.try_leave(&id, &b)); // (also not open any more, but the signature is checked first)

    // Done circle: A cannot claim B's collateral; B still can, once, for itself.
    finish(&c, id);
    let locked_b = c.client.get(&id).locked.get(b.clone()).unwrap_or(0);
    let bal_a = c.bal(0);
    sign(&c, &a, "withdraw", (id, b.clone()).into_val(&c.env), None);
    is_auth_error(c.client.try_withdraw(&id, &b));
    assert_eq!(c.client.get(&id).locked.get(b.clone()).unwrap_or(0), locked_b, "B's collateral is still locked for B");
    assert_eq!(c.bal(0), bal_a, "A received nothing");
    if locked_b > 0 {
        sign(&c, &b, "withdraw", (id, b.clone()).into_val(&c.env), None);
        let before = c.bal(1);
        assert_eq!(c.client.withdraw(&id, &b), locked_b);
        assert_eq!(c.bal(1), before + locked_b);
        sign(&c, &b, "withdraw", (id, b.clone()).into_val(&c.env), None);
        fails(c.client.try_withdraw(&id, &b), Error::NothingToWithdraw); // not twice
    }
}

#[test]
fn a_non_member_cannot_pay_bid_or_claim_even_with_their_own_signature() {
    let (c, id) = active(3, PayoutMode::Bid);
    let s = Address::generate(&c.env);
    sign(&c, &s, "contribute", (id, s.clone()).into_val(&c.env), Some(AMOUNT));
    fails(c.client.try_contribute(&id, &s), Error::NotMember);
    sign(&c, &s, "bid", (id, s.clone(), 10_i128).into_val(&c.env), None);
    fails(c.client.try_bid(&id, &s, &10), Error::NotMember);
    sign(&c, &s, "leave", (id, s.clone()).into_val(&c.env), None);
    fails(c.client.try_leave(&id, &s), Error::NotOpen);
    sign(&c, &s, "withdraw", (id, s.clone()).into_val(&c.env), None);
    fails(c.client.try_withdraw(&id, &s), Error::NotDone);
    // After the circle is over a stranger still has nothing to claim.
    finish(&c, id);
    sign(&c, &s, "withdraw", (id, s.clone()).into_val(&c.env), None);
    fails(c.client.try_withdraw(&id, &s), Error::NothingToWithdraw);
    assert_eq!(c.token.balance(&s), 0);
}

#[test]
fn payout_cannot_be_redirected_whoever_triggers_it() {
    let (c, id) = active(3, PayoutMode::Fixed);
    c.pay_all(id, &[]);
    c.advance(PERIOD);
    let stranger = Address::generate(&c.env);
    let winner_before = c.bal(0);
    sign_nothing(&c); // payout takes no signature: anyone may trigger it, so the destination must not depend on who does
    let winner = c.client.payout(&id);
    assert_eq!(winner, c.members[0], "the contract picks the winner (Fixed order: seat 1)");
    assert_eq!(c.bal(0), winner_before + AMOUNT * 3, "the whole pot reached the rightful winner");
    assert_eq!(c.token.balance(&stranger), 0, "the caller got nothing");
}

#[test]
fn collateral_cannot_be_withdrawn_early_and_rounds_cannot_close_out_of_order() {
    let (c, id) = active(3, PayoutMode::Fixed);
    // Early collateral withdrawal: refused for every member while the circle is running.
    for i in 0..3 {
        let m = c.members[i].clone();
        sign(&c, &m, "withdraw", (id, m.clone()).into_val(&c.env), None);
        fails(c.client.try_withdraw(&id, &m), Error::NotDone);
    }
    // Close a round before it is due (not everyone paid, deadline not reached).
    c.env.mock_all_auths(); // arranging state, not the case under test
    c.pay_all(id, &[2]);
    sign_nothing(&c);
    fails(c.client.try_payout(&id), Error::TooEarly);
    // Paying twice, and paying after the deadline.
    let a = c.members[0].clone();
    sign(&c, &a, "contribute", (id, a.clone()).into_val(&c.env), Some(AMOUNT));
    fails(c.client.try_contribute(&id, &a), Error::AlreadyPaid);
    c.advance(PERIOD);
    let late = c.members[2].clone();
    sign(&c, &late, "contribute", (id, late.clone()).into_val(&c.env), Some(AMOUNT));
    fails(c.client.try_contribute(&id, &late), Error::TooLate);
    // Close it once; closing the same round again is refused because the next round has just begun.
    sign_nothing(&c);
    c.client.payout(&id);
    sign_nothing(&c);
    fails(c.client.try_payout(&id), Error::TooEarly);
    // After the last round the circle is Done and no further round can be closed.
    finish(&c, id);
    sign_nothing(&c);
    fails(c.client.try_payout(&id), Error::NotActive);
}

#[test]
fn an_open_circle_cannot_be_paid_into_or_closed() {
    let c = setup(3);
    let id = c.new_circle(3, PayoutMode::Fixed);
    let m = c.members[0].clone();
    sign(&c, &m, "contribute", (id, m.clone()).into_val(&c.env), Some(AMOUNT));
    fails(c.client.try_contribute(&id, &m), Error::NotActive);
    sign_nothing(&c);
    fails(c.client.try_payout(&id), Error::NotActive);
    sign(&c, &m, "withdraw", (id, m.clone()).into_val(&c.env), None);
    fails(c.client.try_withdraw(&id, &m), Error::NotDone);
}

#[test]
fn bid_mode_round_cannot_close_before_the_bid_window_ends() {
    let (c, id) = active(3, PayoutMode::Bid);
    c.pay_all(id, &[]); // everyone paid, but bidding is still open
    sign_nothing(&c);
    fails(c.client.try_payout(&id), Error::TooEarly);
}

#[test]
fn nobody_can_create_a_circle_in_another_members_name() {
    let c = setup(3);
    let (a, b) = (c.members[0].clone(), c.members[1].clone());
    let mode = PayoutMode::Fixed;
    let args = |who: &Address| -> soroban_sdk::Vec<Val> {
        (who.clone(), c.token.address.clone(), AMOUNT, 3_u32, PERIOD, mode.clone(), 0_u64).into_val(&c.env)
    };
    // A signs a create call that names B as the creator: refused, and no circle appears.
    sign(&c, &a, "create", args(&b), None);
    is_auth_error(c.client.try_create(&b, &c.token.address, &AMOUNT, &3, &PERIOD, &mode, &0));
    assert_eq!(c.client.list(&0, &10).len(), 0, "no circle was created");
    // Control: B signing for B works.
    sign(&c, &b, "create", args(&b), None);
    let id = c.client.create(&b, &c.token.address, &AMOUNT, &3, &PERIOD, &mode, &0);
    assert_eq!(c.client.get(&id).size, 3);
}
