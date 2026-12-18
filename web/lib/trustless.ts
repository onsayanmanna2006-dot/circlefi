// Trustless Work escrow helper. SERVER ONLY (`server-only` breaks the build if a client component imports it).
// The API key comes from lib/env.ts and must never get a NEXT_PUBLIC_ prefix.
// Every Trustless Work call returns an unsigned transaction; we sign it with a server-held demo key and submit it through
// their /helper/send-transaction. Testnet only (dev.api.trustlesswork.com).
import "server-only";
import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { NETWORK } from "@/lib/config";
import { assertTestnet, safeMessage, trustlessWork } from "@/lib/env";

/**
 * The escrow only accepts standard testnet USDC (issuer below). The circle itself runs on the demo tUSDC, which the
 * escrow rejects ("wallet does not have the required asset"), so the escrow step is funded with this other test USDC.
 */
export const ESCROW_ASSET = { address: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5", symbol: "USDC" } as const;

/** One call to the API. Errors carry the API's own message and never the key. */
async function call(path: string, body: unknown): Promise<Record<string, unknown>> {
  const { key, baseUrl } = trustlessWork();
  let res: Response;
  try {
    res = await fetch(baseUrl + path, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    // Never rethrow the fetch error: it can carry request details.
    throw new Error("Escrow service: could not be reached.");
  }
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  if (!res.ok) throw new Error(`Escrow service: ${typeof json.message === "string" ? safeMessage(new Error(json.message), 160) : `HTTP ${res.status}`}`);
  return json;
}

/** Sign the unsigned transaction a call returned and submit it. Returns the escrow contract id when the call created one. */
async function signAndSubmit(res: Record<string, unknown>, signer: Keypair): Promise<{ contractId?: string; hash?: string }> {
  const xdr = res.unsignedTransaction;
  if (typeof xdr !== "string") throw new Error("Escrow service returned no transaction to sign.");
  assertTestnet(NETWORK.passphrase);
  const tx = TransactionBuilder.fromXDR(xdr, NETWORK.passphrase);
  tx.sign(signer);
  const sent = await call("/helper/send-transaction", { signedXdr: tx.toXDR() });
  return { contractId: typeof sent.contractId === "string" ? sent.contractId : undefined, hash: tx.hash().toString("hex") };
}

export interface EscrowParties {
  /** Funds the escrow, approves the work and releases the money (the circle's side). */
  funder: Keypair;
  /** Does the work and is paid: the clinic. Its key is only held for the scripted demo. */
  provider: Keypair;
}

/** Deploy a single-release escrow with one milestone: "invoice from the payee". `amount` is in USDC units. */
export async function deployEscrow(p: EscrowParties, amount: number, title: string, milestone: string) {
  const f = p.funder.publicKey(), c = p.provider.publicKey();
  const res = await call("/deployer/single-release", {
    signer: f, engagementId: `circlefi-${Date.now()}`, title, description: title,
    roles: { approver: f, serviceProvider: c, platformAddress: f, releaseSigner: f, disputeResolver: f, receiver: c },
    amount, platformFee: 0, milestones: [{ description: milestone }], trustline: ESCROW_ASSET,
  });
  const sent = await signAndSubmit(res, p.funder);
  if (!sent.contractId) throw new Error("Escrow was deployed but no contract id came back.");
  return { contractId: sent.contractId, hash: sent.hash };
}

export async function fundEscrow(p: EscrowParties, contractId: string, amount: number) {
  return signAndSubmit(await call("/escrow/single-release/fund-escrow", { contractId, signer: p.funder.publicKey(), amount }), p.funder);
}

/** The payee says the work is done and attaches evidence (for example an invoice reference). */
export async function markDone(p: EscrowParties, contractId: string, evidence: string) {
  return signAndSubmit(
    await call("/escrow/single-release/change-milestone-status", {
      contractId, milestoneIndex: "0", newStatus: "completed", newEvidence: evidence, serviceProvider: p.provider.publicKey(),
    }),
    p.provider,
  );
}

export async function approve(p: EscrowParties, contractId: string) {
  return signAndSubmit(
    await call("/escrow/single-release/approve-milestone", { contractId, milestoneIndex: "0", approver: p.funder.publicKey() }),
    p.funder,
  );
}

export async function release(p: EscrowParties, contractId: string) {
  return signAndSubmit(
    await call("/escrow/single-release/release-funds", { contractId, releaseSigner: p.funder.publicKey() }),
    p.funder,
  );
}
