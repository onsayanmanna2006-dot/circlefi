// "Try demo": runs one round of a sample circle on Stellar testnet with seeded wallets, so a reviewer needs no wallet.
// The secret keys stay on the server (DEMO_SECRETS); the browser only sends which step to run, one per request.
import { Keypair } from "@stellar/stellar-sdk";
import { basicNodeSigner } from "@stellar/stellar-sdk/contract";
import { NextResponse } from "next/server";
import { NETWORK } from "@/lib/config";
import { Client } from "@/lib/contract/bindings";
import { reflectorQuote, usdcFor } from "@/lib/reflector";

export const maxDuration = 60;

const U = 10_000_000n; // tUSDC has 7 decimals
// Four members, 10 USDC a round, 100 s rounds with bidding open for the first 40 s. Used to recognise demo circles.
const DEMO = { amount: 10n * U, size: 4, period: 100n, bidWindow: 40n };

const MODE_TAG = { fixed: "Fixed", random: "Random", bidding: "Bid" } as const;

const keys = () =>
  (process.env.DEMO_SECRETS ?? "").split(",").map((k) => k.trim()).filter(Boolean).map((k) => Keypair.fromSecret(k));

type Step =
  | { step: "create"; mode?: "fixed" | "random" | "bidding"; local?: { code: "MXN" | "ARS"; amount: number } }
  | { step: "join" | "pay" | "bid"; id: number; who: number; discount?: number; quote?: string }
  | { step: "payout" | "summary"; id: number };

export async function POST(req: Request) {
  const kps = keys();
  if (kps.length < 4) return NextResponse.json({ error: "Demo wallets are not configured on this server." }, { status: 503 });
  const body = (await req.json().catch(() => null)) as Step | null;
  if (!body) return NextResponse.json({ error: "Bad request." }, { status: 400 });

  const as = (kp: Keypair) =>
    new Client({
      contractId: NETWORK.contractId,
      networkPassphrase: NETWORK.passphrase,
      rpcUrl: NETWORK.rpcUrl,
      publicKey: kp.publicKey(),
      ...basicNodeSigner(kp, NETWORK.passphrase),
    });

  try {
    if (body.step === "create") {
      const c = as(kps[0]);
      // Local-currency sample: the server reads the Reflector price itself, so the client cannot choose the amount.
      const q = body.local && ["MXN", "ARS"].includes(body.local.code) && body.local.amount > 0 && body.local.amount <= 100_000 ? await reflectorQuote(body.local.code) : null;
      const usdc = q ? usdcFor(body.local!.amount, q) : null;
      const tx = await c.create({
        creator: kps[0].publicKey(), token: NETWORK.tokenId, amount: usdc ? BigInt(Math.round(usdc * 100)) * (U / 100n) : DEMO.amount, size: DEMO.size,
        period: DEMO.period, mode: { tag: MODE_TAG[body.mode ?? "bidding"] ?? "Bid", values: undefined }, bid_window: DEMO.bidWindow,
      });
      const sent = await tx.signAndSend();
      return NextResponse.json({ hash: sent.sendTransactionResponse?.hash, id: Number(sent.result), usdc, quote: q });
    }

    // Every other step must target a circle shaped like the demo and belonging to the demo wallets.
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
        reader.round_info({ id, round: 0 }).then((x) => x.result),
        Promise.all(addr.map((who) => reader.reputation({ who }).then((x) => x.result))),
      ]);
      return NextResponse.json({
        mode: c.mode.tag, winner: addr.indexOf(r.winner), pot: String(r.pot), discount: String(r.discount), covered: String(r.covered),
        missed: r.defaulted.map((a) => addr.indexOf(a)),
        locked: addr.map((a) => String(locked.get(a) ?? 0n)),
        reps: reps.map((x) => ({ paid: x.rounds_paid_on_time, defaults: x.defaults })),
      });
    }

    // Pay-time quote (local-currency circles): read the price first; a missing or stale price throws and nothing is paid.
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
    const sent = await tx.signAndSend();
    return NextResponse.json({ hash: sent.sendTransactionResponse?.hash, quote: q, usdc: q ? Number(c.amount) / Number(U) : null });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: (msg.match(/Error\(Contract, #\d+\)/)?.[0] ?? msg).slice(0, 200) }, { status: 502 });
  }
}

/** Public addresses of the demo members, so the page can show them and read their credit history. */
export async function GET() {
  const kps = keys();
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
