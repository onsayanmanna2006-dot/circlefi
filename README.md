# CircleFi

[![CI](https://github.com/onsayanmanna2006-dot/circlefi/actions/workflows/ci.yml/badge.svg)](https://github.com/onsayanmanna2006-dot/circlefi/actions/workflows/ci.yml)

**Live demo: https://circlefi-app.vercel.app/demo** (Stellar testnet, no wallet needed)

**Rotating savings circles on Stellar.** Built for the *Build Your Bridge* hackathon (Stellar Chile, Rise In, SDF, Trustless Work).

## The problem

Hundreds of millions of people save in rotating circles (tanda, pandero and cundina in Latin America, altın günü in Türkiye, chit funds in India) because banks are expensive, distant or untrusted. Everyone pays in each round and one member takes the pot, so the whole thing runs on trust in an organiser who holds the cash. When it goes wrong, the organiser vanishes or a member who already received the pot stops paying, and the people who needed the circle most lose their savings.

## What CircleFi does

A Soroban contract replaces the organiser. It holds the USDC, enforces the order, and covers a skipped payment from the skipper's locked collateral, so the pot stays full. Members get an on-chain savings credit history, and people with a clean history lock less collateral.

### Default protection: collateral

The member who receives the pot in round *k* of *N* needs `amount × (N − k)` locked, exactly the payments still owed afterwards (first receiver the most, last receiver nothing). In Random and Bid modes the seat is not known at join, so the worst case (seat 1) is locked and the excess is released on winning.

### Three payout modes (chosen at `create`)

| Mode | Receiver |
|---|---|
| `Fixed` | join order (tanda) |
| `Random` | Soroban PRNG among members who have not received the pot |
| `Bid` | chit-fund auction: the highest discount wins; the winner gets pot − discount and the discount is split equally among everyone else. Example: pot 40, discount 12 → winner 28, the other three 4 each |

### Reputation-based collateral (the new part)

Locking 3× the contribution keeps out the poorest members, who need circles most. The contract already records on-time and missed payments per address, so `contracts/circle_v2` uses that record:

| History | Collateral locked |
|---|---|
| fewer than 3 on-time payments | 100% |
| 3+ on time, 0 missed | 75% |
| 6+ on time, 0 missed | 50% |
| any missed payment | 100% |

The tiers are the `TIERS` constant in `contracts/circle_v2/src/lib.rs`. History of the original deployment counts too (the new contract reads `reputation()` from it through a constructor argument), so the demo wallets keep their record.

**Safety invariant (enforced and tested):** a member who has received the pot always has locked collateral ≥ the payments they still owe. If a reduced-collateral member wins, the shortfall is *withheld from their prize and locked* (it comes back at the end), so a later default can never leave the others short. The contract emits a `retained` event when this happens. Tests in `contracts/circle_v2/src/test.rs` cover it (`reduced_member_who_defaults_after_winning_cannot_leave_others_short`, `assert_covered`). Removing the retention line makes four tests fail, which we checked.

Limits: a seat that locks 0 (the last receiver) cannot cover a missed payment; if several members default with no collateral left, the pot itself is short (the retained amount is capped by the pot). Soroban's PRNG is not an unbiasable randomness beacon, so Random mode suits friends, not adversarial stakes.

### Reflector local-currency circles

In countries with inflation a circle fixed in dollars loses its meaning for members who earn in pesos or lira. On `/create`, "Denominated in" accepts a local currency (MXN, ARS: the currencies on Reflector's **testnet** FX oracle; TRY and INR are on Reflector's mainnet feed only). The app reads Reflector's `lastprice` with a read-only call through the existing RPC client and shows local amount, rate, USDC amount and "price from Reflector, updated HH:MM" in the create and pay steps. A missing or stale price (older than 15 min, i.e. three missed 5-minute updates) **blocks creating and paying** with a clear message; there is no silent fallback.

What is and is not on-chain: the USDC amount is fixed when the circle is created. There is **no on-chain price check** and the contract does not re-price later rounds; that is on the Roadmap. The pay step shows today's local value of the fixed USDC amount.

## Tools used

Soroban (Rust contracts, 36 unit tests), Stellar testnet, USDC (test asset tUSDC through its Stellar Asset Contract), Freighter (wallet signing), Reflector (FX oracle, SEP-40), Next.js / Tailwind / Framer Motion. Passkey Kit, Trustless Work, Cavos and ZK are **not** used.

## Run it

```bash
cd web && cp .env.example .env.local && npm install && npm run dev   # http://localhost:3000, demo data by default
```

Live testnet mode: set `NEXT_PUBLIC_MOCK=false`. The `/demo` page runs a real circle with four server-held testnet wallets; set `DEMO_SECRETS` (four secret keys, comma separated, see `web/.env.example`).

```bash
cargo test                                  # 16 tests (original) + 20 tests (circle_v2)
stellar contract build --package circle_v2  # -> target/wasm32v1-none/release/circle_v2.wasm
stellar contract deploy --wasm target/wasm32v1-none/release/circle_v2.wasm --source <identity> --network testnet \
  -- --legacy '"CCXOA6ZWFAW4TF4FN7DENDLCYO7CIXGOEYMGHIFT4PISIIUA5S4D2LBR"'   # or: -- --legacy null
cd web && npx tsc --noEmit && npm run build
```

CI (GitHub Actions) runs `cargo test`, the type check and `next build` on every push.

## Deployments (Stellar testnet)

| | |
|---|---|
| **Current contract** (`circle_v2`: reputation collateral, used by `/demo`) | `CCWVLPJ2MI7RHZI5TNY66SPNU5QKUONZ3TWGMCFOKS2VZA6WVUKUEOLJ` |
| **Original deployment** (bidding demo, 11 successful transactions, unchanged) | `CCXOA6ZWFAW4TF4FN7DENDLCYO7CIXGOEYMGHIFT4PISIIUA5S4D2LBR` |
| tUSDC token (SAC) | `CBJO6X65CIVHPBM4SQ3FZXD7ZOXJUKUG6HSOHS7UB3MPFSC376AXJ3QK` |
| Reflector FX oracle (testnet) | `CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W` |

Testnet is reset periodically; redeploy and update the ids if it is.

## Contract interface (`circle_v2`)

| Function | Notes |
|---|---|
| `__constructor(legacy: Option<Address>)` | original deployment whose history also counts |
| `create(creator, token, amount, size, period, mode, bid_window) -> u32` | `mode`: `Fixed \| Random \| Bid`; `bid_window` only for Bid |
| `required_collateral(id, position)` | full requirement, `amount × (size − position)` |
| `collateral_percent(who)`, `join_collateral(id, who)` | the member's tier and exactly what they would lock |
| `join` / `leave` / `contribute` / `bid` / `payout` / `withdraw` | as in the original; `payout` applies the retention rule |
| `get`, `round_info`, `reputation` (own + legacy), `list` | reads |

Events: `created`, `joined`, `left`, `paid`, `defaulted`, `collateral_used`, `bid_placed`, `retained`, `payout`, `unlocked`, `withdrawn`.

## Real vs simulated

- **Real:** the contracts, every transaction on `/demo` (each row links to Stellar Expert), the on-chain credit history, the Reflector price reads.
- **Simulated / not real money:** it is **testnet only**. tUSDC is a test asset with no value. The four `/demo` wallets are held by the server so a reviewer needs no wallet, and their credit history accumulates across demo runs (Diego's missed count keeps growing). The home page and `/circles` use demo data unless `NEXT_PUBLIC_MOCK=false`. Local-currency amounts are quotes; nothing is paid in pesos.
- **Not built:** passkey sign-in, Trustless Work, on-chain price validation, mainnet.

## Roadmap

- On-chain price validation: check the Reflector price inside `contribute` (about 1% tolerance) and re-price rounds, which needs per-round amounts and a collateral buffer for price moves.
- Store the denomination on-chain instead of in the share link.
- Passkey sign-in (Passkey Kit) beside Freighter.
- TRY / INR circles once a mainnet RPC and mainnet USDC are wired in.
- Security review before any mainnet use.

## Team

- **Sayan**: smart contracts, deployment, oracle helper
- **Souvik**: frontend

More docs: [`docs/PITCH.md`](docs/PITCH.md), [`docs/VIDEO_SCRIPT.md`](docs/VIDEO_SCRIPT.md), [`docs/USER_FEEDBACK.md`](docs/USER_FEEDBACK.md), [`docs/CHECKLIST.md`](docs/CHECKLIST.md).
