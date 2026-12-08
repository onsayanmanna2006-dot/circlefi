# CircleFi: pitch and demo script

## 30-second pitch

Millions of people save in rotating circles: **tanda** in Latin America, **altın günü** in Türkiye, **chit funds** in India. Everyone puts in money each round and one person takes the whole pot. It works because of trust, and trust breaks. The organiser disappears, or whoever wins early stops paying.

**CircleFi puts the circle on Stellar.** A Soroban contract holds the money, enforces the payout order, and takes a missed payment from the member's locked collateral. No organiser to trust, no bank, and a payout that takes seconds and costs fractions of a cent.

## 2-minute pitch

1. **Problem (20s).** Rotating savings circles are one of the biggest informal finance systems in the world. They are how people without good bank access save and borrow. Their weak point is the same everywhere: someone holds the cash, and nothing forces members to keep paying.
2. **Solution (30s).** Members join a circle and lock collateral. Each round everyone contributes USDC. When all have paid, or the deadline passes, anyone can trigger the payout. The pot goes to the next member in join order. If someone skipped, their collateral covers it and they are recorded as a defaulter. When the circle ends, everyone withdraws the collateral that wasn't slashed.
3. **Why Stellar (30s).** USDC is native on Stellar. Fees are tiny, so small circles make sense. Soroban lets the rules live in code instead of in one person. Reflector's FX oracle shows what a pot is worth in local money, for example `100 USDC ≈ ₹9,298`. Freighter handles signing.
4. **What works today (20s).** The contract is deployed on testnet and covered by 9 tests, including a full 5-member cycle that ends with the contract holding exactly 0, and a defaulter whose collateral runs out. TypeScript bindings and seeded demo circles are ready for the frontend.
5. **Ask / next (20s).** Mainnet with real USDC, a reputation score from the `defaulted` history, and local-language onboarding for the first communities.

## Demo script (about 3 minutes)

**Before recording:** `./scripts/seed.sh` has been run, so circle 1 is mid-game and circle 2 is open. Wallets `demo1` to `demo5` hold test tUSDC.

| Time | Show | Say |
|---|---|---|
| 0:00 | Landing page with the list of circles (`list`) | "This is CircleFi. These are live circles read straight from the contract on Stellar testnet." |
| 0:20 | Open circle 2 (Open, 2 of 5 joined) | "Anyone can see the rules before joining: 10 USDC per round, 20 USDC collateral, 5 members, weekly." |
| 0:35 | Show the FX line, `100 USDC ≈ ₹9,298` | "Reflector's FX oracle shows what the pot means in local money. This is INR; Türkiye and Chile work the same way." |
| 0:50 | Connect Freighter, click **Join** on circle 2 | "I lock 20 USDC as collateral. One signature." Show the `joined` event. |
| 1:10 | Open circle 1 (Active, round 2) | "This circle is already two payouts in. The first two members have been paid. Round 2 is half paid." |
| 1:30 | Click **Contribute** as a member who hasn't paid | "I pay my 10 USDC. The `paid` event appears." |
| 1:50 | Show a round past its deadline with one unpaid member | "If someone skips, the deadline passes and anyone can call payout. The missing 10 USDC comes out of their collateral, and they are marked as a defaulter." |
| 2:15 | Click **Payout** | "The pot goes to the next member in join order. No organiser and no trust needed." Show the `payout` event with winner and pot. |
| 2:35 | Show a finished circle and **Withdraw** | "At the end everyone withdraws their unslashed collateral. Our tests prove the contract balance ends at exactly zero." |
| 2:50 | Show the repo, README and contract ID | "9 tests, deployed on testnet, open source. Thank you." |

## Backup: CLI demo (if the frontend isn't ready)

```bash
ID=CCV2IDRT7Z3OOD6RMFAQ7YF5ULKL3YRY3KLJOD5O4SGBSAM45HZBYV6M
stellar contract invoke --id $ID --source demo1 --network testnet -- list --start 1 --limit 5
stellar contract invoke --id $ID --source demo5 --network testnet -- contribute --id 1 --member $(stellar keys address demo5)
stellar contract invoke --id $ID --source demo1 --network testnet -- get --id 1
```

## Questions to expect

- **What if someone just doesn't pay?** Their collateral covers that round and they are recorded in `defaulted`. Collateral covers one round's amount per missed round, so set `collateral >= size × amount` for full protection.
- **Can the winner run away after getting the pot?** Their collateral stays locked until the end and funds later rounds if they stop paying, but a member who stops paying after winning can still cost the group. That limit is why collateral size matters.
- **Why not just use a bank?** Fees, distance, minimum balances, and lack of trust in many places. Circles are already how these communities save; we only make them enforceable.
- **Is it on mainnet?** Not yet. It runs on testnet with a test token; mainnet would use the real USDC token contract.
