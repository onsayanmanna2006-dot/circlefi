# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router) + TypeScript + Tailwind + Framer Motion, in `web/` at the repo root. Wallet: Freighter via `@stellar/freighter-api`. Chain: `@stellar/stellar-sdk` on Stellar TESTNET. Deployed to Vercel (root directory `web`). Minimal dependencies.

## Users

- **Savers** in Latin America, Türkiye and India who already save through informal rotating circles (tanda / pandero / cundina, altın günü, chit fund / committee) with friends, family or coworkers. Their job: put away a fixed amount every round and receive the whole pot once, without trusting an organiser to hold the cash.
- **Hackathon judges** (Stellar Development Foundation, Rise In, Stellar Chile, Trustless Work) evaluating CircleFi in the *Build Your Bridge* hackathon, mostly through a demo video and by opening the deployed app, possibly on a phone. The landing page and the circle dashboard are tuned for them first.

## Product Purpose

CircleFi is a rotating savings circle on Stellar. Members join a circle, each pays a fixed amount (e.g. 100 USDC) per round, and every round one member, in join order, receives the whole pot. Members lock collateral when joining; a missed contribution is paid from the defaulter's collateral, so the pot is still paid. Success: a group can run a full circle with no trusted organiser, and anyone can see who paid, who received, and whose collateral was used.

Tagline: "One savings habit. Three cultures. One contract."

## Positioning

The same savings habit exists in three cultures; CircleFi replaces the trusted organiser with one Soroban contract that holds funds, enforces the payout order and slashes collateral from members who skip a round. Fees under $0.01, ~5-second finality, USDC.

## Operating Context

- Circle lifecycle: Open (filling seats) → Active (rounds running) → Done (collateral withdrawable).
- Each round has a deadline; contributions after it are rejected; `payout` can be called by anyone once everyone paid or the deadline passed.
- Users sign with the Freighter browser wallet; transactions go through states signing → submitting → confirmed / failed.
- Transactions link to stellar.expert (testnet).
- Amounts are shown in USDC with an approximate local-currency value (INR / TRY / CLP), from the Reflector FX oracle with a static fallback (`packages/circlefi-fx`).

## Capabilities and Constraints

- Contract interface: `create(creator, token, amount, collateral, size, period) -> u32`, `join`, `contribute`, `payout -> winner`, `withdraw -> i128`, `get(id) -> Circle`, `list(start, limit)`. Circle = `token, amount, collateral, size, period, status, round, deadline, members, locked, paid, defaulted`.
- Ids start at 1; `2 <= size <= 50` on-chain, the UI offers 2–12 members. `round` is 0-based and equals the index of that round's winner in join order.
- A slash is at most `amount` per missed round; full protection needs `collateral >= size * amount`.
- Amounts are i128 with 7 decimals.
- Contract deployed on testnet: `CB7XQH35NQTZT42XI6H46JBUHND2BOUCWAR47VFYA7TA4TKEUS5MMU75`; test token tUSDC SAC `CBJO6X65CIVHPBM4SQ3FZXD7ZOXJUKUG6HSOHS7UB3MPFSC376AXJ3QK`. Generated bindings in `packages/circlefi-client`.
- Data access lives behind `web/lib/circlefi.ts` with a MOCK mode (`NEXT_PUBLIC_MOCK=true`) of realistic fake circles and a live mode against the deployed contract.
- Testnet only; no mainnet claims.

## Brand Commitments

- Name: CircleFi. Tagline: "One savings habit. Three cultures. One contract."
- Must look like a real funded fintech product, not a generic AI template or a stock "crypto" site.
- Binding visual constraints from the owner: dark, premium, warm; near-black background with one warm accent (amber/gold, for savings/gold) and one cool secondary; soft grain texture; glass cards used sparingly; a distinctive display face plus Inter for UI; big confident numbers. Avoid purple gradients, generic emoji icons and stock crypto visuals.
- Cultural names are written correctly: tanda, pandero, altın günü, chit fund.

## Evidence on Hand

- Working, tested Soroban contract (`contracts/circle`, 9 tests) and a seed script (`scripts/seed.sh`) that creates a mid-way circle and an open circle on testnet.
- No users, testimonials, volumes, partners or press exist. Never fabricate them; mock data is labelled as demo data.

## Product Principles

1. The contract is the organiser: always show what the contract enforces (order, deadline, collateral), not promises.
2. Every number is checkable: pot, paid count, collateral locked and payouts link back to on-chain state.
3. One clear next action per state: join, pay, trigger payout or withdraw.
4. Respect the three cultures equally; none is the "default" one.
5. Honest about testnet and demo data.

## Accessibility & Inclusion

Fully responsive (judges may open it on a phone); WCAG AA contrast on the dark theme; motion respects reduced-motion preferences; status never conveyed by color alone (paid / unpaid / defaulted also carry text or icons).
