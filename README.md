# CircleFi

[![CI](https://github.com/onsayanmanna2006-dot/circlefi/actions/workflows/ci.yml/badge.svg)](https://github.com/onsayanmanna2006-dot/circlefi/actions/workflows/ci.yml)

**A Soroban contract replaces the organiser of a rotating savings circle (tanda, pandero, altın günü, chit fund), so nobody has to trust a person with the pot.**

**Live demo: https://circlefi-app.vercel.app/demo** (Stellar testnet, no wallet needed)

Built for the *Build Your Bridge* hackathon (Stellar Chile, Rise In, SDF, Trustless Work). It is a prototype: to our knowledge it has had no security review beyond our own tests (see the limits below).

## What is real on Stellar testnet

Everything on `/demo` is a real transaction signed by four server-held testnet wallets. Each row links to Stellar Expert.

- **Three payout modes**, chosen at `create`: `Fixed` (join order), `Random` (Soroban PRNG among members who have not received the pot), `Bid` (chit-fund auction; the winner gets pot minus discount, the discount is split among the others).
- **Reputation-based collateral.** The contract records on-time and missed payments per address. 3+ on-time payments with no miss lock 75% of the full collateral, 6+ lock 50%, any miss or fewer than 3 locks 100% (`TIERS` in `contracts/circle_v2/src/lib.rs`). Shortfall of a reduced-collateral winner is withheld from the prize and locked.
- **MXN sample.** A circle sized in pesos: the price is read from the Reflector FX oracle, and the USDC amount is fixed at creation.
- **Gold-day sample.** The same with grams of gold (`XAU`, per troy ounce / 31.1035), rounded up to the next stroop (`web/lib/price-math.ts`).
- **Emergency payout by vote** (`circle_v3`). A member asks the circle to send the pot early to a named payee (never themselves); more than half of the other members must vote yes; the contract refuses requests that would leave the circle uncovered.
- **Trustless Work escrow.** A real single-release escrow on testnet: deploy, fund, the clinic marks the invoice done, the approver approves, release.

## Honest limits

- **Testnet only.** No real money. The four demo wallets are held by the server, so votes and approvals on `/demo` are scripted, not independent people.
- **The circle runs on tUSDC**, a test asset with no value. The Trustless Work escrow only accepts standard testnet USDC (Circle's), so the escrow is a **separate** escrow funded with Circle test USDC from a demo wallet. It is **not** paid out of the circle's pot.
- **Peso and gold amounts are not re-priced on-chain.** The USDC amount is fixed when the circle is created, the contract does no price check, and nothing is paid in pesos or gold. On-chain re-pricing of later rounds is on the roadmap.
- Soroban's PRNG is not an unbiasable randomness beacon, so `Random` suits friends, not adversarial stakes.
- Not built: passkey sign-in, a vote screen on the circle page for real wallets, mainnet, a security review.

## Contracts (Stellar testnet)

| | Contract ID |
|---|---|
| `circle_v2` (current, used by `/demo`) | `CCWVLPJ2MI7RHZI5TNY66SPNU5QKUONZ3TWGMCFOKS2VZA6WVUKUEOLJ` |
| `circle_v3` (emergency payout) | `CA3IGTFSFZ3MIJYPEFVGUVUARTKFQCURBZV4J3RZURNI4ZC625PACRVJ` |
| Original deployment (history also counts) | `CCXOA6ZWFAW4TF4FN7DENDLCYO7CIXGOEYMGHIFT4PISIIUA5S4D2LBR` |
| tUSDC token (Stellar Asset Contract) | `CBJO6X65CIVHPBM4SQ3FZXD7ZOXJUKUG6HSOHS7UB3MPFSC376AXJ3QK` |
| Reflector FX oracle (testnet) | `CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W` |

Trustless Work creates a new escrow contract on every run, so none is listed. Testnet is reset periodically; redeploy and update the IDs if it is.

## Example transactions (testnet, all successful, 2026-12-19)

Open any hash at `https://stellar.expert/explorer/testnet/tx/<hash>`.

| Feature | What the transaction is | Hash |
|---|---|---|
| Fixed order | `create` on `circle_v2` | `5760e549e3f3a9bb0f527d5ffdc3e9980227a4941fa9b876ed625f4f4228252b` |
| Random draw | `create` on `circle_v2` | `950391db644309d99764b01840d50372885a9ca4ea4913f78ea820d43c22c09b` |
| Bidding | `create` on `circle_v2` | `b245997f3e1e76d9ce3de301cdba5e63b210b7e6b69918b5ef42bc735e41063a` |
| Reputation collateral | `join` locking 15 tUSDC where the full requirement was 30 | `16a39662578bd586fc6e8a4caea78cdb2700f0bd17b4310eadd081765d5cfad2` |
| MXN sample | `create` of a 10.0056552 USDC round (200 MXN) | `227199742b15cb6fba5a2173d792ce675d7b610efab95d6e272a76e2bb71ac3e` |
| Gold-day sample | `create` of an 11.8618755 USDC round (0.1 g of gold) | `c4640b65cbe487196686d3834b955878994346e2eba53e615027a85f074f5fb2` |
| Emergency payout | `open_emergency` on `circle_v3` | `92df730b8771515949ee466e1c63a2bdf140187e3cb71539322237c32cfc5343` |
| Trustless Work escrow | `release_funds` on the escrow contract | `9714ab0c4c7c37ef74715c9820b059b5d2cf76a82dc420ef051b021f25c4406d` |

The MXN and gold rows are identified by their amounts, which match the Reflector price at the time; the circle itself does not store the currency.

## Architecture

1. `contracts/circle`, `circle_v2`, `circle_v3`: Soroban contracts in Rust. They hold the USDC, enforce the order, and cover a skipped payment from the skipper's locked collateral.
2. `web/`: Next.js app. `/create`, `/circle/[id]` and `/me` talk to the contract; Freighter signs for real wallets. `NEXT_PUBLIC_MOCK=true` runs on demo data.
3. `web/app/api/demo/route.ts`: signs the `/demo` steps with server-held testnet keys, with origin check, input validation, per-IP rate limits and secret scrubbing (`web/lib/guard.ts`).
4. `web/lib/reflector.ts` and `price-math.ts`: read-only Reflector price reads; a stale (>15 min) or missing price blocks creating and paying.
5. `web/lib/trustless.ts`: server-only Trustless Work client; the API key never reaches the browser.

## Run it locally

```bash
cd web && cp .env.example .env.local && npm install && npm run dev   # http://localhost:3000, demo data
```

Names in `web/.env.example` (set values in `.env.local`, which is git-ignored):

- Public: `NEXT_PUBLIC_MOCK`, `NEXT_PUBLIC_RPC_URL`, `NEXT_PUBLIC_NETWORK_PASSPHRASE`, `NEXT_PUBLIC_CONTRACT_ID`, `NEXT_PUBLIC_TOKEN_ID`, `NEXT_PUBLIC_FEATURES` (`gold`, `emergency`, `escrow`, comma separated).
- Server only: `DEMO_SECRETS` (four testnet keys), `TRUSTLESS_WORK_API_KEY`, `DEMO_CLINIC_SECRET`.

Set `NEXT_PUBLIC_MOCK=false` for live testnet mode. Never commit a `.env*` file; CI and a pre-commit hook scan for secrets.

## Tests

```bash
cargo test                           # 103 tests: circle 26, circle_v2 30, circle_v3 47
cd web && npx tsc --noEmit && npm test   # type check, then 17 tests (summary, price math, abuse guard)
./scripts/scan-secrets.sh --all      # secret scan, prints locations only
```

CI runs the contract tests, type check, web tests, build and secret scans on every push and PR.

## Tech stack

Rust and Soroban SDK 30, Stellar testnet, Reflector (SEP-40 FX oracle), Trustless Work (escrow API), Freighter, Next.js 16, React 19, Tailwind 4, Framer Motion, TypeScript, Vercel, GitHub Actions.

## Team

- **Sayan**: smart contracts, deployment, oracle helper
- **Souvik**: frontend

## License

MIT, see [`LICENSE`](LICENSE). More notes: [`docs/PITCH.md`](docs/PITCH.md), [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md), [`docs/USER_FEEDBACK.md`](docs/USER_FEEDBACK.md).
