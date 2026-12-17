// The only module pages talk to. MOCK mode serves in-memory demo circles; live mode calls the
// deployed Soroban contract through the generated bindings. Both implement `CircleFiImpl`.
import { MOCK } from "./config";
import type { Circle, CreateParams, LeaveResult, OnStatus, Payout, Reputation, TxResult } from "./types";

export interface CircleFiImpl {
  list(): Promise<Circle[]>;
  get(id: number): Promise<Circle>;
  payouts(circle: Circle): Promise<Payout[]>;
  reputation(address: string): Promise<Reputation>;
  create(creator: string, p: CreateParams, on: OnStatus): Promise<TxResult<number>>;
  join(id: number, member: string, on: OnStatus): Promise<TxResult>;
  /** Open circles only: gives up the seat and returns the member's locked collateral. */
  leave(id: number, member: string, on: OnStatus): Promise<TxResult<LeaveResult>>;
  contribute(id: number, member: string, on: OnStatus): Promise<TxResult>;
  /** Bid mode: offer `discount` (base units) for this round's pot. */
  bid(id: number, member: string, discount: bigint, on: OnStatus): Promise<TxResult>;
  /** Anyone may trigger a payout; `caller` signs and pays the fee. */
  payout(id: number, caller: string, on: OnStatus): Promise<TxResult<string>>;
  withdraw(id: number, member: string, on: OnStatus): Promise<TxResult<bigint>>;
}

// Loaded lazily so mock mode never ships the Stellar SDK, and live mode never ships the demo data.
let implPromise: Promise<CircleFiImpl> | null = null;
const impl = () =>
  (implPromise ??= MOCK ? import("./mock").then((m) => m.mockImpl) : import("./live").then((m) => m.liveImpl));

// Tiny change feed so every mounted view refetches after a confirmed transaction.
const listeners = new Set<() => void>();
export const onChange = (fn: () => void) => (listeners.add(fn), () => void listeners.delete(fn));
const changed = <T>(r: T) => (listeners.forEach((fn) => fn()), r);

export const circlefi = {
  list: () => impl().then((i) => i.list()),
  get: (id: number) => impl().then((i) => i.get(id)),
  payouts: (c: Circle) => impl().then((i) => i.payouts(c)),
  reputation: (a: string) => impl().then((i) => i.reputation(a)),
  create: (creator: string, p: CreateParams, on: OnStatus) => impl().then((i) => i.create(creator, p, on)).then(changed),
  join: (id: number, member: string, on: OnStatus) => impl().then((i) => i.join(id, member, on)).then(changed),
  leave: (id: number, member: string, on: OnStatus) => impl().then((i) => i.leave(id, member, on)).then(changed),
  contribute: (id: number, member: string, on: OnStatus) => impl().then((i) => i.contribute(id, member, on)).then(changed),
  bid: (id: number, member: string, discount: bigint, on: OnStatus) => impl().then((i) => i.bid(id, member, discount, on)).then(changed),
  payout: (id: number, caller: string, on: OnStatus) => impl().then((i) => i.payout(id, caller, on)).then(changed),
  withdraw: (id: number, member: string, on: OnStatus) => impl().then((i) => i.withdraw(id, member, on)).then(changed),
};

// ---------- errors ----------

const CONTRACT_ERRORS: Record<number, string> = {
  1: "This circle does not exist.",
  2: "Those circle settings are not allowed.",
  3: "This circle has already started, so seats can no longer be taken or given up.",
  4: "You are already a member of this circle.",
  5: "This circle is not active.",
  6: "Only members of this circle can do that.",
  7: "You have already paid this round.",
  8: "The deadline for this round has passed.",
  9: "Not everyone has paid and the deadline has not passed yet.",
  10: "Collateral can be withdrawn once the circle is done.",
  11: "You have no collateral left to withdraw.",
  12: "In a fixed-order circle only the last member to join can leave, so nobody's seat changes.",
  13: "Bidding only exists in Bid-mode circles.",
  14: "Your bid must be higher than the current highest discount.",
  15: "You already received a pot, so you can't bid again.",
  16: "The bid window for this round has closed.",
};

export class CircleFiError extends Error {}

/** The member said no in their wallet: nothing was signed or sent. */
export class TxCancelled extends CircleFiError {
  constructor() {
    super("You declined the request in your wallet. Nothing was sent.");
  }
}

export const isCancellation = (e: unknown) =>
  e instanceof TxCancelled || (!(e instanceof CircleFiError) && /declined|rejected|denied/i.test(e instanceof Error ? e.message : String(e)));

/** Turns wallet, RPC and contract failures into one sentence a member can act on. */
export function explainError(e: unknown): string {
  if (e instanceof CircleFiError) return e.message;
  const msg = e instanceof Error ? e.message : String(e);
  const code = msg.match(/Error\(Contract, #(\d+)\)/)?.[1];
  if (code && CONTRACT_ERRORS[+code]) return CONTRACT_ERRORS[+code];
  if (isCancellation(e)) return new TxCancelled().message;
  if (/balance|underfunded|insufficient/i.test(msg)) return "Not enough USDC in this wallet for this payment.";
  if (/trustline/i.test(msg)) return "This wallet has no USDC trustline yet. Add USDC in Freighter, then try again.";
  if (/fetch|network|timeout/i.test(msg)) return "Could not reach the Stellar network. Check your connection and try again.";
  return msg.length > 160 ? msg.slice(0, 157) + "…" : msg;
}

// ---------- derived state ----------

export const pot = (c: Circle) => c.amount * BigInt(c.size);
/** Payments a member still owes after receiving the pot at `position` (1-based): amount × (N − k). */
export const requiredCollateral = (amount: bigint, size: number, position: number) => amount * BigInt(size - position);
/** What a member locks on joining: their own seat's requirement in Fixed order, the worst case (seat 1) otherwise. */
export const lockOnJoin = (c: { amount: bigint; size: number; mode: Circle["mode"]; members: unknown[] }) =>
  requiredCollateral(c.amount, c.size, c.mode === "Fixed" ? c.members.length + 1 : 1);
/** Mirrors `TIERS` in contracts/circle_v2: [minimum on-time payments, percent of the full collateral]. Any missed payment means 100%. */
export const TIERS = [[6, 50], [3, 75]] as const;
export const collateralPercent = (r?: { roundsPaidOnTime: number; defaults: number } | null) =>
  !r || r.defaults > 0 ? 100 : (TIERS.find(([min]) => r.roundsPaidOnTime >= min)?.[1] ?? 100);
export const reducedLock = (full: bigint, percent: number) => (full * BigInt(percent) + 99n) / 100n;
export const seatsLeft = (c: Circle) => c.size - c.members.length;
/** Known in advance only in Fixed order; Random and Bid decide at payout time. */
export const receiver = (c: Circle) => (c.status === "Active" && c.mode === "Fixed" ? c.members[c.round] : undefined);
export const isMember = (c: Circle, me?: string | null) => !!me && c.members.includes(me);
export const hasPaid = (c: Circle, me?: string | null) => !!me && c.paid.includes(me);
export const deadlinePassed = (c: Circle, nowMs = Date.now()) => c.status === "Active" && nowMs >= c.deadline * 1000;
/** Unix ms when bidding closes in the running round (Bid mode). */
export const bidEnds = (c: Circle) => (c.deadline - c.period + c.bidWindow) * 1000;
export const bidOpen = (c: Circle, nowMs = Date.now()) => c.status === "Active" && c.mode === "Bid" && nowMs < bidEnds(c);
export const roundLabel = (c: Circle) => (c.status === "Done" ? `${c.size} of ${c.size}` : `${c.round + 1} of ${c.size}`);

export type Action =
  | { kind: "connect" }
  | { kind: "join" }
  | { kind: "full" }
  | { kind: "waiting-members" }
  | { kind: "pay" }
  | { kind: "paid-waiting" }
  | { kind: "payout" }
  | { kind: "withdraw"; amount: bigint }
  | { kind: "done" };

/** The one thing the viewer can do with this circle right now. */
export function nextAction(c: Circle, me: string | null | undefined, nowMs = Date.now()): Action {
  const everyonePaid = c.paid.length >= c.members.length;
  if (c.status === "Open") {
    if (isMember(c, me)) return { kind: "waiting-members" };
    if (seatsLeft(c) <= 0) return { kind: "full" };
    return me ? { kind: "join" } : { kind: "connect" };
  }
  if (c.status === "Active") {
    if ((everyonePaid || deadlinePassed(c, nowMs)) && !bidOpen(c, nowMs)) return me ? { kind: "payout" } : { kind: "connect" };
    if (!me) return { kind: "connect" };
    if (!isMember(c, me)) return { kind: "paid-waiting" };
    return hasPaid(c, me) ? { kind: "paid-waiting" } : { kind: "pay" };
  }
  const left = me ? c.locked[me] ?? 0n : 0n;
  return left > 0n ? { kind: "withdraw", amount: left } : { kind: "done" };
}
