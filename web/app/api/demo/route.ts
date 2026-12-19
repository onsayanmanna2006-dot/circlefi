// "Try demo": runs one round of a sample circle on Stellar testnet with seeded wallets, so a reviewer needs no wallet.
// The secret keys stay on the server (DEMO_SECRETS); the browser only sends which step to run, one per request.
import { Asset, Keypair, SorobanDataBuilder, TransactionBuilder, xdr } from "@stellar/stellar-sdk";
import { basicNodeSigner, type AssembledTransaction } from "@stellar/stellar-sdk/contract";
import { NextResponse } from "next/server";
import { EMERGENCY, FEATURES, NETWORK, SITE_URL } from "@/lib/config";
import { assertTestnet, clinicKeypair, demoKeypairs, escrowAvailable, safeMessage } from "@/lib/env";
import { clientIp, Guard, isRunEnd, isRunStart, limitMessage, parseStep, sameOrigin, UserError, type Step } from "@/lib/guard";
import { Client } from "@/lib/contract/bindings";
import { reflectorQuote, usdcStroops } from "@/lib/reflector";
import * as escrow from "@/lib/trustless";

export const maxDuration = 60;

const U = 10_000_000n; // tUSDC has 7 decimals
// Four members, 10 USDC a round, 140 s rounds with bidding open for the first 75 s (slack for a slow testnet call). Used to recognise demo circles.
const DEMO = { amount: 10n * U, size: 4, period: 140n, bidWindow: 75n };

const TOKEN_ISSUER = "GCDDDFPIOKWAF56HAFFHVYGP4QJUKTPW75MFRAD63VBE72WP6ZZWNS2O"; // issuer of the demo tUSDC (public)
const MODE_TAG = { fixed: "Fixed", random: "Random", bidding: "Bid" } as const;

/**
 * Random draw: the contract's PRNG picks a different winner when the transaction runs than when it was simulated,
 * so the simulated footprint may miss the real winner's tUSDC trustline and the transaction traps on-chain.
 * Declare every member's trustline up front (with a little extra resource budget).
 */
function coverEveryWinner(tx: AssembledTransaction<unknown>, members: string[]) {
  const asset = new Asset("tUSDC", TOKEN_ISSUER);
  const built = tx.built!;
  const data = built.toEnvelope().v1().tx().ext().sorobanData();
  const res = data.resources();
  const fp = res.footprint();
  const have = new Set(fp.readWrite().map((k) => k.toXDR("base64")));
  const extra = members
    .map((m) =>
      xdr.LedgerKey.trustline(
        new xdr.LedgerKeyTrustLine({ accountId: Keypair.fromPublicKey(m).xdrAccountId(), asset: asset.toTrustLineXDRObject() }),
      ),
    )
    .filter((k) => !have.has(k.toXDR("base64")));
  const upgraded = new Set(extra.map((k) => k.toXDR("base64")));
  const sd = new SorobanDataBuilder(data)
    .setFootprint(fp.readOnly().filter((k) => !upgraded.has(k.toXDR("base64"))), [...fp.readWrite(), ...extra])
    .setResources(res.instructions(), res.diskReadBytes() + 2048, res.writeBytes() + 2048)
    .setResourceFee(BigInt(data.resourceFee().toString()) + 2_000_000n)
    .build();
  // sign() re-applies the simulation's Soroban data, so replace that too or the widened footprint is dropped.
  void tx.simulationData;
  (tx as unknown as { simulationTransactionData: xdr.SorobanTransactionData }).simulationTransactionData = sd;
  tx.built = TransactionBuilder.cloneFrom(built, { fee: String(Number(built.fee) + 2_000_000), networkPassphrase: NETWORK.passphrase })
    .setSorobanData(sd)
    .build();
}

const guard = new Guard();
const refuse = (v: Parameters<typeof limitMessage>[0]) => {
  console.warn(`demo route: refused (${v.reason}), retry in ${v.retryAfterSec}s`); // the case only, never the IP
  return fail(limitMessage(v), 429, { "retry-after": String(v.retryAfterSec) });
};
const fail = (error: string, status: number, headers?: Record<string, string>) => NextResponse.json({ error }, { status, headers });

export async function POST(req: Request) {
  // 1. Only our own pages may call this (it signs testnet transactions and spends the escrow API quota).
  if (!sameOrigin(req.headers.get("origin"), req.headers.get("host"), SITE_URL)) return fail("Forbidden.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 2048) return fail("Bad request.", 413);
  // 2. Validate the body into a clean Step; anything unknown is refused. Amounts, payees and wallets are never taken from the browser.
  const body = parseStep(await req.json().catch(() => null));
  if (!body) return fail("Bad request.", 400);
  // 3. Abuse limits: per-IP rate, one run at a time, daily cap. Checked before any chain or escrow work.
  const ip = clientIp(req.headers);
  const start = isRunStart(body);
  const verdict = guard.check(ip, start);
  if (!verdict.ok) return refuse(verdict);
  let ok = false;
  try {
    assertTestnet(NETWORK.passphrase); // refuse to sign anywhere but the testnet
    const kps = demoKeypairs();
    if (kps.length < 4) return fail("Demo wallets are not configured on this server.", 503);
    const res = await handle(body, kps);
    ok = res.ok;
    return res;
  } catch (e) {
    // Generic to the browser: a contract error code is passed on (the page needs it), anything else is scrubbed and capped.
    const msg = safeMessage(e);
    console.error("demo route:", msg);
    const shown = e instanceof UserError || msg.startsWith("Escrow service:") ? msg : msg.match(/Error\(Contract, #\d+\)/)?.[0];
    return fail(shown ?? "The demo step failed. Please try again.", 502);
  } finally {
    // Always release: a finished run frees the lock, and a run that failed to even start frees both the lock and its quota.
    if (isRunEnd(body)) guard.finish(ip);
    else if (start && !ok) { guard.finish(ip); guard.refund(ip); }
  }
}

async function handle(body: Step, kps: Keypair[]): Promise<Response> {
  // Emergency runs use the separate v3 contract, and only while the feature is on.
  const em = body.em === true;
  if (em && !FEATURES.emergency) return NextResponse.json({ error: "Emergency payouts are not enabled." }, { status: 400 });
  const as = (kp: Keypair) =>
    new Client({
      contractId: em ? EMERGENCY.contractId : NETWORK.contractId,
      networkPassphrase: NETWORK.passphrase,
      rpcUrl: NETWORK.rpcUrl,
      publicKey: kp.publicKey(),
      ...basicNodeSigner(kp, NETWORK.passphrase),
    });

  {
    // Escrow add-on (Trustless Work). Not tied to a circle: the amount is fixed here, never taken from the browser.
    if (body.step.startsWith("es_")) {
      if (!em || !FEATURES.escrow || !escrowAvailable()) return NextResponse.json({ error: "Escrow is not enabled." }, { status: 400 });
      const parties = { funder: kps[0], provider: clinicKeypair() };
      const ESCROW_USDC = 1;
      if (body.step === "es_deploy") {
        const r = await escrow.deployEscrow(parties, ESCROW_USDC, "Clinic bill: surgery deposit", "Invoice from the clinic");
        return NextResponse.json({ contractId: r.contractId, hash: r.hash, usdc: ESCROW_USDC });
      }
      const contractId = "contractId" in body ? body.contractId : "";
      const r =
        body.step === "es_fund" ? await escrow.fundEscrow(parties, contractId, ESCROW_USDC)
        : body.step === "es_done" ? await escrow.markDone(parties, contractId, "Invoice 0001, surgery deposit")
        : body.step === "es_approve" ? await escrow.approve(parties, contractId)
        : await escrow.release(parties, contractId);
      return NextResponse.json({ hash: r.hash });
    }

    if (body.step === "create") {
      const c = as(kps[0]);
      // Local-currency sample: the server reads the Reflector price itself, so the client cannot choose the amount.
      const allowed = FEATURES.gold ? ["MXN", "ARS", "XAU"] : ["MXN", "ARS"];
      const q = body.local && allowed.includes(body.local.code) && body.local.amount > 0 && body.local.amount <= 100_000 ? await reflectorQuote(body.local.code) : null;
      const stroops = q ? usdcStroops(body.local!.amount, q) : null; // exact, rounded up to the stroop
      const usdc = stroops ? Number(stroops) / 1e7 : null;
      const tx = await c.create({
        creator: kps[0].publicKey(), token: NETWORK.tokenId, amount: stroops ?? DEMO.amount, size: DEMO.size,
        period: DEMO.period, mode: { tag: em ? "Fixed" : MODE_TAG[body.mode ?? "bidding"] ?? "Bid", values: undefined }, bid_window: DEMO.bidWindow,
      });
      const sent = await tx.signAndSend();
      return NextResponse.json({ hash: sent.sendTransactionResponse?.hash, id: Number(sent.result), usdc, quote: q });
    }

    // Every other step must target a circle shaped like the demo and belonging to the demo wallets.
    if (!("id" in body)) return NextResponse.json({ error: "Bad request." }, { status: 400 });
    const { id } = body;
    const reader = as(kps[0]);
    const c = (await reader.get({ id })).result;
    const mine = new Set(kps.map((k) => k.publicKey()));
    if (c.size !== DEMO.size || !["Fixed", "Random", "Bid"].includes(c.mode.tag) || c.amount <= 0n || BigInt(c.amount) > 100n * U || BigInt(c.period) !== DEMO.period || c.members.some((m) => !mine.has(m)))
      return NextResponse.json({ error: "That is not a demo circle." }, { status: 400 });

    if (body.step === "summary") {
      const addr = kps.map((k) => k.publicKey());
      const locked = new Map<string, bigint>([...(c.locked as unknown as Iterable<[string, bigint]>)]); // a Map or an array of pairs
      const [r, reps] = await Promise.all([
        reader.round_info({ id, round: 0 }).then((x) => x.result).catch(() => {
          throw new UserError("This round has no result yet: the payout did not go through.");
        }),
        Promise.all(addr.map((who) => reader.reputation({ who }).then((x) => x.result))),
      ]);
      const e = em ? await reader.emergency({ id, round: 0 }).then((x) => x.result).catch(() => undefined) : undefined;
      return NextResponse.json({
        emergency: e && {
          requester: addr.indexOf(e.requester), status: e.status.tag, ask: String(e.amount), paid: String(e.paid), reason: e.reason,
          yes: e.yes.map((a) => addr.indexOf(a)), no: e.no.map((a) => addr.indexOf(a)), payee: e.payee === EMERGENCY.payee ? EMERGENCY.payeeName : "a named payee",
        },
        mode: c.mode.tag, winner: addr.indexOf(r.winner), pot: String(r.pot), discount: String(r.discount), covered: String(r.covered),
        missed: r.defaulted.map((a) => addr.indexOf(a)),
        locked: addr.map((a) => String(locked.get(a) ?? 0n)),
        reps: reps.map((x) => ({ paid: x.rounds_paid_on_time, defaults: x.defaults })),
      });
    }

    if (body.step === "em_open") {
      // Valentina (seat 1) asks for the pot for a clinic bill. She asks for the most the safety rule allows:
      // the pot minus whatever her reduced collateral still has to be topped up with.
      const need = (c.amount * BigInt(c.size - 1)); // collateral for seat 1 at 100%
      const have = new Map<string, bigint>([...(c.locked as unknown as Iterable<[string, bigint]>)]).get(kps[0].publicKey()) ?? 0n;
      const pot = c.amount * BigInt(c.size);
      const ask = pot - (need > have ? need - have : 0n);
      const tx = await as(kps[0]).open_emergency({ id, requester: kps[0].publicKey(), payee: EMERGENCY.payee, amount: ask, reason: "Clinic bill: surgery deposit", window: 100n });
      const sent = await tx.signAndSend();
      return NextResponse.json({ hash: sent.sendTransactionResponse?.hash, ask: String(ask) });
    }
    if (body.step === "em_vote") {
      const kp = kps[body.who];
      if (!kp || body.who === 0) return NextResponse.json({ error: "Bad request." }, { status: 400 });
      const tx = await as(kp).vote_emergency({ id, voter: kp.publicKey(), yes: body.yes === true });
      const sent = await tx.signAndSend();
      return NextResponse.json({ hash: sent.sendTransactionResponse?.hash });
    }

    // Pay-time quote (local-currency circles): read the price first; a missing or stale price throws and nothing is paid.
    if (body.step === "pay" && body.quote === "XAU" && !FEATURES.gold) return NextResponse.json({ error: "Gold circles are not enabled." }, { status: 400 });
    const q = body.step === "pay" && body.quote ? await reflectorQuote(body.quote) : null;
    const kp = kps["who" in body ? body.who : 0];
    if (!kp) return NextResponse.json({ error: "Bad request." }, { status: 400 });
    const client = as(kp);
    const member = kp.publicKey();
    const tx =
      body.step === "join" ? await client.join({ id, member })
      : body.step === "pay" ? await client.contribute({ id, member })
      : body.step === "bid" ? await client.bid({ id, member, discount: BigInt(Math.floor(Number(body.discount))) * U })
      : body.step === "payout" ? await client.payout({ id })
      : null;
    if (!tx) return NextResponse.json({ error: "Bad request." }, { status: 400 });
    if (body.step === "payout" && c.mode.tag === "Random") coverEveryWinner(tx, c.members);
    const sent = await tx.signAndSend();
    // A submitted transaction can still fail on-chain: never report it as done.
    const status = sent.getTransactionResponse?.status;
    if (status && status !== "SUCCESS") throw new UserError(`The transaction was rejected on-chain: ${sent.sendTransactionResponse?.hash}`);
    return NextResponse.json({ hash: sent.sendTransactionResponse?.hash, quote: q, usdc: q ? Number(c.amount) / Number(U) : null });
  }
}

/** Public addresses of the demo members, so the page can show them and read their credit history. */
export async function GET(req: Request) {
  // Public read, but it queries the RPC for every member, so it shares the per-IP request cap.
  const v = guard.check(clientIp(req.headers), false);
  if (!v.ok) return refuse(v);
  const kps = demoKeypairs();
  const members = kps.map((k) => k.publicKey());
  if (kps.length < 4) return NextResponse.json({ members });
  try {
    const reader = new Client({ contractId: NETWORK.contractId, networkPassphrase: NETWORK.passphrase, rpcUrl: NETWORK.rpcUrl, publicKey: members[0] });
    const history = await Promise.all(
      members.map(async (who) => ({
        percent: (await reader.collateral_percent({ who })).result,
        paid: (await reader.reputation({ who })).result.rounds_paid_on_time,
        missed: (await reader.reputation({ who })).result.defaults,
      })),
    );
    return NextResponse.json({ members, history });
  } catch {
    return NextResponse.json({ members });
  }
}
