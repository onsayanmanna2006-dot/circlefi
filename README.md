# CircleFi

[![CI](https://github.com/onsayanmanna2006-dot/circlefi/actions/workflows/ci.yml/badge.svg)](https://github.com/onsayanmanna2006-dot/circlefi/actions/workflows/ci.yml)

**Live site: https://circlefi-app.vercel.app**

**A rotating savings circle on Stellar.** Friends pool USDC every round; each round the whole pot goes to one member, in join order. Collateral makes it trust-minimised: a missed contribution is paid from the defaulter's locked collateral.

Built for the *Build Your Bridge* hackathon (Stellar / Rise In, DeFi & Savings track).

## The problem

Hundreds of millions of people save through informal rotating circles, because banks are expensive, distant or untrusted:

| Culture | Name | Pain today |
|---|---|---|
| Latin America | **tanda / pandero / cundina** | the organiser holds the cash and everyone trusts them not to vanish |
| Türkiye | **altın günü** ("gold day") | members who win early can stop paying, and the group has no recourse |
| India | **chit fund / committee** | informal ones have no enforcement; formal ones charge heavy fees |

The mechanism is identical everywhere. CircleFi replaces the trusted organiser with a Soroban contract that holds the funds, enforces the order, and slashes collateral from members who skip a round.

## How it works

1. The creator sets amount, size (2–50), round length and a **payout mode**, then takes seat 1.
2. Members join and lock collateral. The last seat starts round 1.
3. Each round everyone pays before the deadline. Anyone can then trigger `payout`: a missed payment is taken from the defaulter's collateral, so the pot is full, and the pot goes to that round's receiver.
4. After the last round each member withdraws whatever collateral was not used.

### Collateral formula

The member who receives the pot in round *k* of *N* locks

```
collateral_k = amount × (N − k)
```

which is exactly the payments they still owe afterwards: the first receiver locks the most, the last receiver nothing. Read it with `required_collateral(circle_id, position)`. Example, 6 members, 100 USDC: 500, 400, 300, 200, 100, 0.

### Payout modes (chosen at `create`)

| Mode | Receiver | Collateral locked on `join` |
|---|---|---|
| `Fixed` | join order | exactly the seat's `collateral_k` |
| `Random` | `env.prng()` among members not yet paid | worst case (seat 1); the extra is released the moment the member receives the pot |
| `Bid` | chit-fund auction: during the bid window members not yet paid bid a discount; highest wins (ties: earliest bid). The winner gets pot − discount, the discount is split equally among all others (rounding dust stays with the winner). No bids → earliest member not yet paid | worst case (seat 1), released as above |

### Reputation

`reputation(address) -> { circles_completed, rounds_paid_on_time, defaults }`, stored per address in persistent storage and updated on every payment, default and circle completion (members with no default in that circle). The profile page shows it as a "savings credit history".

### Contract interface

| Function | Notes |
|---|---|
| `create(creator, token, amount, size, period, mode, bid_window) -> u32` | `mode`: `Fixed \| Random \| Bid`; `bid_window` (1..=period s) only for Bid |
| `required_collateral(id, position) -> i128` | `amount × (size − position)`, position 1-based |
| `join(id, member)` / `leave(id, member)` | `leave` only while Open; in Fixed only the last joiner may leave |
| `contribute(id, member)` | pays `amount` for the current round |
| `bid(id, member, discount)` | Bid mode, inside the bid window, must beat the current bid |
| `payout(id) -> Address` | anyone; Bid mode also needs the window closed |
| `withdraw(id, member) -> i128` | only when Done; returns unused collateral |
| `get(id)`, `round_info(id, round)`, `reputation(who)`, `list(start, limit)` | reads |

Events: `created`, `joined`, `left`, `paid`, `defaulted`, `collateral_used`, `bid_placed`, `payout (winner, pot, discount)`, `unlocked`, `withdrawn`.

Known limits: a seat that locks 0 (the last receiver) cannot cover a missed payment, so that round's pot is short; Soroban's PRNG is not an unbiasable randomness beacon, so Random mode suits friends, not adversarial stakes.

## Web app

The frontend lives in [`web/`](web/README.md): Next.js + Tailwind + Framer Motion, Freighter for signing. It runs on demo data by default (`NEXT_PUBLIC_MOCK=true`) and against the deployed testnet contract with `NEXT_PUBLIC_MOCK=false`.

```bash
cd web && cp .env.example .env.local && npm install && npm run dev
```

## Run, test, deploy

```bash
cargo test                          # 14 contract tests
stellar contract build              # -> target/wasm32v1-none/release/circle.wasm

# deploy (uses stellar CLI identities; no secret keys in the repo)
stellar keys generate circlefi-deployer --network testnet --fund
stellar contract deploy --wasm target/wasm32v1-none/release/circle.wasm \
  --source circlefi-deployer --network testnet --alias circlefi

# TypeScript client
stellar contract bindings typescript --contract-id <ID> --network testnet \
  --output-dir packages/circlefi-client --overwrite
(cd packages/circlefi-client && npm install && npm run build)

# demo data: 5 funded accounts, a mid-way circle (round 2) and an Open circle
cp .env.example .env                # public ids only
./scripts/seed.sh

# FX helper demo
(cd packages/circlefi-fx && npm install && npm run demo)
```

## Demo steps

- **No setup:** open `/demo` and press *Run the sample circle*. A server route signs with four seeded testnet wallets and runs one round on testnet in about two minutes: four members join, two bid, one skips, collateral covers the skip, the payout splits the discount. Every step links to Stellar Expert. Needs `DEMO_SECRETS` in the server env (see `web/.env.example`).
- **UI tour:** the site runs on simulated data by default (`NEXT_PUBLIC_MOCK=true`). Open a Bid circle such as `/circle/16`, connect the demo wallet and place a bid.
- **Live:** `NEXT_PUBLIC_MOCK=false` with Freighter on testnet; `./scripts/seed.sh` creates sample circles.

## Stellar tools used

- **Soroban** (soroban-sdk 30) for the contract.
- **Stellar Asset Contract (SAC)** for the token. The deployed demo uses a test asset `tUSDC` issued by a throwaway testnet issuer. On mainnet, point `token` at the real USDC SAC.
- **Reflector** FX oracle (SEP-40) so the UI can show `100 USDC ≈ ₹9,298` (`packages/circlefi-fx`).
- **Freighter** for wallet signing in the frontend, using the generated client in `packages/circlefi-client`.
- **stellar CLI** for build, deploy, bindings and seeding.

### Reflector FX coverage

| Oracle | Supported currencies (base USD) |
|---|---|
| Testnet FX `CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W` | EUR GBP CHF CAD MXN ARS BRL THB XAU |
| Mainnet FX `CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC` | EUR GBP CAD BRL JPY CNY MXN KRW TRY ARS PEN VES CLP CRC CDF COP HKD INR NGN PHP RUB ZAR XAU KES |

**INR, TRY and CLP are not on the testnet FX oracle**, only on mainnet. `usdTo()` therefore tries testnet, then reads the mainnet oracle (read-only, public data, no signing), then falls back to a clearly labelled static snapshot (`source: "fallback"`, rendered as "(indicative)").

## Testnet deployment

| | |
|---|---|
| CircleFi contract | `CCXOA6ZWFAW4TF4FN7DENDLCYO7CIXGOEYMGHIFT4PISIIUA5S4D2LBR` |
| tUSDC token (SAC) | `CBJO6X65CIVHPBM4SQ3FZXD7ZOXJUKUG6HSOHS7UB3MPFSC376AXJ3QK` |
| Website | https://circlefi-app.vercel.app |
| Explorer | https://stellar.expert/explorer/testnet/contract/CCXOA6ZWFAW4TF4FN7DENDLCYO7CIXGOEYMGHIFT4PISIIUA5S4D2LBR |

Testnet is reset periodically; redeploy and rerun `scripts/seed.sh` after a reset, then update `.env.example`.

## Team

- **Sayan**: smart contracts, deployment, oracle helper
- **Souvik**: frontend
