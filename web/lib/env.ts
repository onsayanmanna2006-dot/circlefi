// The ONLY place that reads secrets. `server-only` makes the build fail if any client component imports this file.
// Errors name the variable, never its value.
import "server-only";
import { Keypair } from "@stellar/stellar-sdk";
import { redact } from "@/lib/guard";

const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
// The escrow key is only ever sent to this host. An env override cannot point it elsewhere.
const TRUSTLESS_WORK_TESTNET = "https://dev.api.trustlesswork.com";

const raw = (name: string) => (process.env[name] ?? "").trim();

/** Which secrets are configured, as booleans only. Safe to log or return. */
export function configured() {
  return {
    demoWallets: raw("DEMO_SECRETS").split(",").filter((s) => s.trim()).length >= 4,
    clinic: raw("DEMO_CLINIC_SECRET") !== "",
    escrowKey: raw("TRUSTLESS_WORK_API_KEY") !== "",
  };
}

/** Escrow turns itself off when its key or its clinic account is missing; the rest of the demo keeps working. */
export const escrowAvailable = () => {
  const c = configured();
  return c.escrowKey && c.clinic && c.demoWallets;
};

/** The four demo wallets (testnet, throwaway). Empty when not configured. */
export function demoKeypairs(): Keypair[] {
  const out: Keypair[] = [];
  for (const [i, s] of raw("DEMO_SECRETS").split(",").map((x) => x.trim()).filter(Boolean).entries()) {
    try { out.push(Keypair.fromSecret(s)); } catch { throw new Error(`DEMO_SECRETS entry ${i + 1} is not a valid Stellar secret key.`); }
  }
  return out;
}

export function clinicKeypair(): Keypair {
  const s = raw("DEMO_CLINIC_SECRET");
  if (!s) throw new Error("DEMO_CLINIC_SECRET is not set.");
  try { return Keypair.fromSecret(s); } catch { throw new Error("DEMO_CLINIC_SECRET is not a valid Stellar secret key."); }
}

export function trustlessWork(): { key: string; baseUrl: string } {
  const key = raw("TRUSTLESS_WORK_API_KEY");
  if (!key) throw new Error("TRUSTLESS_WORK_API_KEY is not set.");
  return { key, baseUrl: TRUSTLESS_WORK_TESTNET };
}

/** Every live secret value, for scrubbing error messages. */
export function secretValues(): string[] {
  return [...raw("DEMO_SECRETS").split(","), raw("DEMO_CLINIC_SECRET"), raw("TRUSTLESS_WORK_API_KEY"), raw("VERCEL_OIDC_TOKEN")].map((s) => s.trim()).filter(Boolean);
}

/** Message safe to return to a browser or write to a log. */
export const safeMessage = (e: unknown, max = 200) => redact(e instanceof Error ? e.message : String(e), secretValues()).slice(0, max);

/** Refuse to sign anything unless the network is the Stellar testnet. Call before every signing path. */
export function assertTestnet(passphrase: string) {
  if (passphrase !== TESTNET_PASSPHRASE) throw new Error("Refusing to sign: this server only signs on the Stellar testnet.");
}
