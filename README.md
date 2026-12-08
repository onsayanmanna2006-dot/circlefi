# CircleFi

**Live site: https://circlefi-lyart.vercel.app**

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

```mermaid
sequenceDiagram
    participant C as Creator
    participant M as Members (N)
    participant K as CircleFi contract
    C->>K: create(token, amount, collateral, size, period)
    M->>K: join(id)  (locks collateral)
    Note over K: Nth member joins → status Active, deadline = now + period
    loop each round r = 0..N-1
        M->>K: contribute(id)  (amount each)
        Note over K: all paid OR deadline passed
        K-->>K: slash collateral of non-payers, record in `defaulted`
        M->>K: payout(id)  (anyone can call)
        K->>M: pot → members[r]
    end
    Note over K: round == N → status Done
    M->>K: withdraw(id)  (unslashed collateral back)
```

Rules worth knowing:
- `round` is 0-based and is also the index of that round's winner in join order. "Round 2" means two payouts are done.
- A slash is at most `amount` per missed round, so a repeat defaulter's collateral can run out, and the pot is then smaller. Set `collateral >= size * amount` for full protection.
- Contributions are rejected after the round deadline; `payout` before the deadline fails unless everyone has paid.
- The contract's token balance is exactly 0 once every member has withdrawn (covered by tests).
- Circle state lives in persistent storage; every write extends its TTL to 30 days. A circle untouched for >30 days on testnet can still expire.

## Contract interface

| Function | Notes |
|---|---|
| `create(creator, token, amount, collateral, size, period) -> u32` | ids start at 1; `2 <= size <= 50`, `period` in seconds |
| `join(id, member)` | locks `collateral`; the last seat flips the circle to Active |
| `leave(id, member)` | only while Open; refunds collateral, keeps join order |
| `contribute(id, member)` | pays `amount` for the current round |
| `payout(id) -> Address` | anyone; returns the winner |
| `withdraw(id, member) -> i128` | only when Done; returns unslashed collateral |
| `get(id) -> Circle` | `token, amount, collateral, size, period, status (Open/Active/Done), round, deadline, members, locked, paid, defaulted` |
| `list(start, limit) -> Vec<(u32, Circle)>` | up to 50 circles with id ≥ `start`; the UI filters on `status` |

Events: `("created",) → id` · `("joined", id) → member` · `("left", id) → member` · `("paid", id, round) → member` · `("payout", id, round) → (winner, pot)`

Errors (contract error codes): `1 NotFound, 2 BadParams, 3 NotOpen, 4 AlreadyJoined, 5 NotActive, 6 NotMember, 7 AlreadyPaid, 8 TooLate, 9 TooEarly, 10 NotDone, 11 NothingToWithdraw`.

## Web app

The frontend lives in [`web/`](web/README.md): Next.js + Tailwind + Framer Motion, Freighter for signing. It runs on demo data by default (`NEXT_PUBLIC_MOCK=true`) and against the deployed testnet contract with `NEXT_PUBLIC_MOCK=false`.

```bash
cd web && cp .env.example .env.local && npm install && npm run dev
```

## Run, test, deploy

```bash
cargo test                          # 9 contract tests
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
| CircleFi contract | `CCV2IDRT7Z3OOD6RMFAQ7YF5ULKL3YRY3KLJOD5O4SGBSAM45HZBYV6M` |
| tUSDC token (SAC) | `CBJO6X65CIVHPBM4SQ3FZXD7ZOXJUKUG6HSOHS7UB3MPFSC376AXJ3QK` |
| Website | https://circlefi-lyart.vercel.app |
| Explorer | https://lab.stellar.org/r/testnet/contract/CCV2IDRT7Z3OOD6RMFAQ7YF5ULKL3YRY3KLJOD5O4SGBSAM45HZBYV6M |

Testnet is reset periodically; redeploy and rerun `scripts/seed.sh` after a reset, then update `.env.example`.

## Team

- **Sayan**: smart contracts, deployment, oracle helper
- **Souvik**: frontend
