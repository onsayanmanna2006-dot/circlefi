// Live mode: the deployed CircleFi contract on Stellar testnet, through the generated bindings.
import { nativeToScVal, rpc, scValToNative, StrKey, type xdr } from "@stellar/stellar-sdk";
import type { AssembledTransaction } from "@stellar/stellar-sdk/contract";
import type { CircleFiImpl } from "./circlefi";
import { CircleFiError } from "./circlefi";
import { NETWORK } from "./config";
import { Client, type Circle as RawCircle } from "./contract/bindings";
import type { Circle, LeaveResult, OnStatus, Payout, Reputation, TxResult } from "./types";
import { signWithFreighter } from "./wallet";

if (!NETWORK.contractId) console.warn("NEXT_PUBLIC_CONTRACT_ID is not set; live mode cannot reach the contract.");

const opts = { contractId: NETWORK.contractId, networkPassphrase: NETWORK.passphrase, rpcUrl: NETWORK.rpcUrl };
const reader = new Client(opts);
const server = new rpc.Server(NETWORK.rpcUrl);

function toMap(m: unknown): Record<string, bigint> {
  if (m instanceof Map) return Object.fromEntries([...m].map(([k, v]) => [String(k), BigInt(v)]));
  if (Array.isArray(m)) return Object.fromEntries(m.map(([k, v]) => [String(k), BigInt(v)]));
  return Object.fromEntries(Object.entries((m ?? {}) as Record<string, bigint>).map(([k, v]) => [k, BigInt(v)]));
}

function normalise(id: number, c: RawCircle): Circle {
  return {
    id,
    token: c.token,
    amount: BigInt(c.amount),
    size: Number(c.size),
    period: Number(c.period),
    mode: c.mode.tag,
    bidWindow: Number(c.bid_window),
    status: c.status.tag,
    round: Number(c.round),
    deadline: Number(c.deadline),
    members: [...c.members],
    winners: [...c.winners],
    locked: toMap(c.locked),
    paid: [...c.paid],
    defaulted: [...c.defaulted],
    bidWho: c.bid_who ?? null,
    bidAmt: BigInt(c.bid_amt),
  };
}

type Confirmed = rpc.Api.GetSuccessfulTransactionResponse;

/** Simulate, ask Freighter to sign, submit, and wait for the ledger. */
async function send<T>(source: string, on: OnStatus, build: (c: Client) => Promise<AssembledTransaction<T>>): Promise<TxResult<T> & { confirmed: Confirmed }> {
  const client = new Client({ ...opts, publicKey: source, signTransaction: signWithFreighter });
  on("signing");
  const tx = await build(client); // simulation; contract errors surface here
  await tx.sign();
  on("submitting");
  const sent = await tx.send();
  const hash = sent.sendTransactionResponse?.hash ?? "";
  const res = sent.getTransactionResponse;
  if (res?.status !== rpc.Api.GetTransactionStatus.SUCCESS)
    throw new CircleFiError("The network rejected this transaction. Nothing was charged except the fee.");
  on("confirmed");
  return { hash, value: sent.result, confirmed: res };
}

/**
 * The amount the token contract moved to `to` in a confirmed transaction, read from its SEP-41
 * `transfer` events. Returns null when no such event can be found or decoded.
 */
export function transferredTo(confirmed: Confirmed, token: string, to: string): bigint | null {
  let total: bigint | null = null;
  const events: xdr.ContractEvent[] = (confirmed.events?.contractEventsXdr ?? []).flat();
  for (const ev of events) {
    try {
      const id = ev.contractId();
      if (!id || StrKey.encodeContract(id as unknown as Buffer) !== token) continue;
      const body = ev.body().v0();
      const topics = body.topics().map((t) => scValToNative(t));
      if (topics[0] !== "transfer" || topics[2] !== to) continue;
      const data = scValToNative(body.data()) as bigint | { amount: bigint };
      const amount = typeof data === "bigint" ? data : BigInt(data.amount);
      total = (total ?? 0n) + amount;
    } catch {
      /* not a decodable transfer event: skip */
    }
  }
  return total;
}

/** Transaction hash and time of each payout, by round. Only as old as the RPC's event retention. */
async function payoutTxs(id: number): Promise<Map<number, { txHash: string; at: number }>> {
  const topics = [[
    nativeToScVal("payout", { type: "symbol" }).toXDR("base64"),
    nativeToScVal(id, { type: "u32" }).toXDR("base64"),
    "*",
  ]];
  const filters = [{ type: "contract" as const, contractIds: [NETWORK.contractId], topics }];
  const latest = (await server.getLatestLedger()).sequence;
  const out = new Map<number, { txHash: string; at: number }>();
  // The RPC scans a bounded ledger range per call, so walk forward by cursor. It keeps about a week of events.
  let cursor: string | undefined;
  for (let page = 0; page < 40; page++) {
    const res = await server.getEvents(
      cursor ? { cursor, filters, limit: 200 } : { startLedger: Math.max(1, latest - 120_000), filters, limit: 200 },
    );
    for (const e of res.events)
      out.set(Number(scValToNative(e.topic[2])), { txHash: e.txHash, at: Math.floor(new Date(e.ledgerClosedAt).getTime() / 1000) });
    if (res.cursor === cursor) break;
    cursor = res.cursor;
  }
  return out;
}

export const liveImpl: CircleFiImpl = {
  async list() {
    const out: Circle[] = [];
    for (let start = 1; ; ) {
      const page = (await reader.list({ start, limit: 50 })).result;
      for (const [id, c] of page) out.push(normalise(Number(id), c));
      if (page.length < 50) break;
      start = Number(page[page.length - 1][0]) + 1;
    }
    return out.sort((a, b) => b.id - a.id);
  },
  async get(id) {
    try {
      return normalise(id, (await reader.get({ id })).result);
    } catch (e) {
      if (/#1\)/.test(String(e))) throw new CircleFiError("This circle does not exist.");
      throw e;
    }
  },
  async payouts(c) {
    // Round results live in contract state, so they never expire; only the tx links depend on event retention.
    const [txs, rounds] = await Promise.all([
      payoutTxs(c.id).catch(() => new Map<number, { txHash: string; at: number }>()),
      Promise.all(Array.from({ length: c.round }, (_, r) => reader.round_info({ id: c.id, round: r }).then((x) => x.result))),
    ]);
    return rounds
      .map((r, i): Payout => ({
        round: i,
        winner: r.winner,
        amount: BigInt(r.pot),
        discount: BigInt(r.discount),
        defaulted: [...r.defaulted],
        covered: BigInt(r.covered),
        ...txs.get(i),
      }))
      .reverse();
  },
  async reputation(address) {
    const r = (await reader.reputation({ who: address })).result;
    return { circlesCompleted: r.circles_completed, roundsPaidOnTime: r.rounds_paid_on_time, defaults: r.defaults } satisfies Reputation;
  },
  create: (creator, p, on) =>
    send(creator, on, (c) =>
      c.create({ creator, token: NETWORK.tokenId, amount: p.amount, size: p.size, period: BigInt(p.period), mode: { tag: p.mode, values: undefined }, bid_window: BigInt(p.mode === "Bid" ? p.bidWindow : 0) }),
    ).then((r) => ({ ...r, value: Number(r.value) })),
  join: (id, member, on) => send(member, on, (c) => c.join({ id, member })).then((r) => ({ ...r, value: undefined })),
  async leave(id, member, on): Promise<TxResult<LeaveResult>> {
    const token = (await reader.get({ id })).result.token;
    const r = await send(member, on, (c) => c.leave({ id, member }));
    // Only claim a refund the ledger shows: the token transfer inside this confirmed transaction.
    return { hash: r.hash, value: { refunded: transferredTo(r.confirmed, token, member) } };
  },
  contribute: (id, member, on) => send(member, on, (c) => c.contribute({ id, member })).then((r) => ({ ...r, value: undefined })),
  bid: (id, member, discount, on) => send(member, on, (c) => c.bid({ id, member, discount })).then((r) => ({ ...r, value: undefined })),
  payout: (id, caller, on) => send(caller, on, (c) => c.payout({ id })),
  withdraw: (id, member, on) => send(member, on, (c) => c.withdraw({ id, member })).then((r) => ({ ...r, value: BigInt(r.value) })),
};
