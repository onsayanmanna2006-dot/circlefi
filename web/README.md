# CircleFi web

Next.js (App Router) + TypeScript + Tailwind v4 + Framer Motion. Wallet: Freighter. Chain: Stellar testnet.

```bash
cd web
cp .env.example .env.local   # NEXT_PUBLIC_MOCK=true by default
npm install
npm run dev                  # http://localhost:3000
```

## Pages

| Route | What it does |
|---|---|
| `/` | Landing: animated circle, the three cultures, how it works, why Stellar |
| `/create` | Amount, members (2–12), weekly/monthly, collateral, with a live preview in INR / TRY / CLP |
| `/circles` | Explore circles, filtered by status, amount and round length |
| `/circle/[id]` | Dashboard: member ring, countdown, pot progress, the one action for your state, payout timeline, invite link |
| `/me` | Your circles, next payment due, collateral locked |

## Data layer

Pages only import `lib/circlefi.ts`. It loads one of two implementations of `CircleFiImpl`:

- `lib/mock.ts` (`NEXT_PUBLIC_MOCK=true`): ten demo circles in memory, a demo wallet, simulated transactions (signing → submitting → confirmed / failed) that follow the contract's rules and error codes. Resets on reload.
- `lib/live.ts` (`NEXT_PUBLIC_MOCK=false`): the deployed contract through the generated bindings in `lib/contract/bindings.ts`, signing with Freighter. Payout history comes from contract `payout` events; rounds older than the RPC's event retention fall back to `members[round]` from state and show no tx link.

Local currency comes from `lib/fx.ts` (Reflector FX oracle on testnet, falling back to a dated static rate, marked "indicative").

## Going live: checklist

The contract is already deployed and wired in. To switch, set `NEXT_PUBLIC_MOCK=false` (locally in `.env.local`, on Vercel in the project's environment variables) and confirm these values with the contract owner:

- [ ] **Contract ID** → `NEXT_PUBLIC_CONTRACT_ID` (currently `CB7XQH35NQTZT42XI6H46JBUHND2BOUCWAR47VFYA7TA4TKEUS5MMU75`)
- [ ] **Bindings**: if the contract interface changes, regenerate (`stellar contract bindings typescript … --output-dir packages/circlefi-client`) and copy `src/index.ts` into `web/lib/contract/bindings.ts` (drop its three `export * from` lines)
- [ ] **RPC URL** → `NEXT_PUBLIC_RPC_URL` (default `https://soroban-testnet.stellar.org`) and `NEXT_PUBLIC_NETWORK_PASSPHRASE`
- [ ] **Token address** (SAC of the USDC every new circle uses) → `NEXT_PUBLIC_TOKEN_ID` (currently the test token `CBJO6X65…J3QK`)
- [ ] **Funded test wallets**: Freighter on Testnet, with XLM for fees, a trustline to the test USDC, and test USDC from the issuer (`scripts/seed.sh` shows how)

## Deploy (Vercel)

Import the repo, set **Root Directory** to `web`, add the env vars above, deploy. Or from this folder: `npx vercel --prod`.
