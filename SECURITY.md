# Security

## Scope: testnet only, no real funds

CircleFi runs on the **Stellar testnet**. Nothing here holds real money: the tokens (`tUSDC`, testnet USDC) and the XLM have no value, and the server refuses to sign unless the network is the testnet (`assertTestnet` in `web/lib/env.ts`). There is no mainnet deployment and no mainnet key anywhere in this repo.

## Which keys exist, and which are throwaway

| Name | What it is | Where it lives | Throwaway? |
|---|---|---|---|
| `DEMO_SECRETS` | Four testnet wallets used by the "Try demo" button | Server env only (`web/.env.local`, Vercel) | Yes: testnet, hold test tokens only |
| `DEMO_CLINIC_SECRET` | Testnet "clinic" account, receiver of the escrow demo | Server env only | Yes |
| `TRUSTLESS_WORK_API_KEY` | Trustless Work **testnet** API key | Server env only | Yes: revoke and re-issue in their dashboard |
| `VERCEL_OIDC_TOKEN` | Written by the Vercel CLI into `.env.local` | Local only, short-lived | Rotates by itself |
| `stellar keys` identities (`circlefi-deployer`, `circlefi-issuer`, `demo*`) | Used by `scripts/` to deploy and seed | The local Stellar CLI store, outside the repo | Yes: testnet |

Everything named `NEXT_PUBLIC_*` is public by design (RPC URL, contract IDs, network passphrase, feature flags). No secret may ever use that prefix.

## How secrets are handled

- Secrets are read in one file, `web/lib/env.ts`, which imports `server-only`: a client component that imports it breaks the build.
- The browser never calls Trustless Work. It calls our server route, which holds the key.
- Errors returned to the browser are generic; known secret values and key-shaped strings are scrubbed from anything logged (`redact` in `web/lib/guard.ts`).
- `.env*` (except `.env.example`), `*.pem`, `*.key`, `.stellar/`, `.soroban/` and `.vercel/` are git-ignored.
- A pre-commit hook and CI (`scripts/scan-secrets.sh`, plus gitleaks) block secret-shaped strings and forbidden files. Install the hook once per clone: `./scripts/install-hooks.sh`.
- The demo routes check the request origin, validate every field, fix amounts and payees on the server, and limit abuse (per-IP rate, one run at a time, daily cap). The limits are in memory per server instance, so on a serverless host they are a best-effort brake, not a hard global quota.

## Reporting a problem

Open a GitHub issue **without** secrets or exploit details, or email the maintainers listed in the README team section, and we will follow up privately. Please do not test against other people's wallets. If you find a live key anywhere in this repo or its history, say so and we will rotate it straight away.
