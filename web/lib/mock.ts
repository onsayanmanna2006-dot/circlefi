// MOCK mode: realistic demo circles held in memory, mutated exactly the way the contract would.
// Nothing here touches the network. Data resets on reload.
import type { CircleFiImpl } from "./circlefi";
import { CircleFiError } from "./circlefi";
import { MONTH, WEEK } from "./format";
import { DEMO_ADDRESS, MOCK_ADDRESSES as A } from "./mock-people";
import { requiredCollateral } from "./circlefi";
import type { Circle, PayoutMode, Payout, Reputation, Status } from "./types";
import type { OnStatus } from "./types";

const U = 10_000_000n; // 1 USDC in base units
const TOKEN = "CBJO6X65CIVHPBM4SQ3FZXD7ZOXJUKUG6HSOHS7UB3MPFSC376AXJ3QK";
const ME = DEMO_ADDRESS;
const now = () => Math.floor(Date.now() / 1000);
const H = 3600;
const D = 24 * H;

let hashSeed = 0x5eed;
function fakeHash() {
  let out = "";
  for (let i = 0; i < 64; i++) {
    hashSeed = (hashSeed * 1103515245 + 12345) & 0x7fffffff;
    out += (hashSeed >> 16).toString(16).slice(-1);
  }
  return out;
}

interface Seed {
  id: number;
  amount: number;
  size: number;
  period: number;
  mode?: PayoutMode;
  status: Status;
  round?: number;
  /** Seconds from now (negative = already passed). */
  deadlineIn?: number;
  members: string[];
  /** Payout order of finished rounds when it is not join order (Random, Bid). */
  winners?: string[];
  paid?: string[];
  /** Members who missed past rounds, and how many each missed. */
  missed?: Record<string, number>;
  withdrawn?: string[];
  bid?: [string, number];
  bidWindow?: number;
}

const seeds: Seed[] = [
  // The demo hero: weekly, round 3 of 6, Diego missed round 2 and his collateral covered it.
  { id: 7, amount: 100, size: 6, period: WEEK, status: "Active", round: 2, deadlineIn: 2 * D + 5 * H + 14 * 60,
    members: [A[1], A[2], A[3], A[4], ME, A[5]], paid: [A[1], A[2], A[5]], missed: { [A[4]]: 1 } },
  // A chit-fund style circle: members bid for the pot. The demo wallet has not been paid yet, so it can bid.
  { id: 16, amount: 100, size: 5, period: WEEK, mode: "Bid", bidWindow: 3 * D, status: "Active", round: 1, deadlineIn: 4 * D + 3 * H,
    members: [A[3], ME, A[39], A[38], A[37]], winners: [A[39]], paid: [A[3], A[39]], bid: [A[38], 60] },
  { id: 12, amount: 50, size: 8, period: WEEK, status: "Open", members: [A[6], A[7], A[8], A[9], A[10]] },
  { id: 9, amount: 250, size: 4, period: MONTH, status: "Active", round: 1, deadlineIn: -3 * H,
    members: [A[11], ME, A[12], A[13]], paid: [A[11], ME, A[12]] },
  { id: 3, amount: 200, size: 5, period: MONTH, status: "Done", round: 5,
    members: [ME, A[14], A[15], A[16], A[17]], missed: { [A[16]]: 1 }, withdrawn: [A[14]] },
  { id: 14, amount: 20, size: 12, period: WEEK, mode: "Random", status: "Open", members: [A[18], A[19], A[20]] },
  { id: 15, amount: 500, size: 3, period: MONTH, status: "Open", members: [A[21]] },
  { id: 11, amount: 100, size: 10, period: MONTH, status: "Open", members: A.slice(22, 31) },
  { id: 10, amount: 75, size: 5, period: WEEK, status: "Active", round: 3, deadlineIn: 4 * D + 2 * H,
    members: [A[31], A[32], A[33], A[34], A[35]], paid: [A[31], A[33]] },
  { id: 13, amount: 30, size: 6, period: WEEK, status: "Open", members: [A[36], ME, A[37]] },
  { id: 5, amount: 150, size: 4, period: WEEK, status: "Done", round: 4, members: [A[38], A[39], A[1], A[2]],
    withdrawn: [A[38], A[39], A[1], A[2]] },
];

const circles = new Map<number, Circle>();
const history = new Map<number, Payout[]>();
/** Rounds each member missed per circle, for the reputation counters. */
const missedBy = new Map<number, Record<string, number>>();

/** Collateral a member holds before slashing: exact seat in Fixed, worst case until their turn otherwise. */
function lockFor(c: Pick<Circle, "mode" | "amount" | "size" | "members" | "winners">, m: string, seat: number) {
  const won = c.winners.indexOf(m);
  if (won >= 0) return requiredCollateral(c.amount, c.size, won + 1);
  return requiredCollateral(c.amount, c.size, c.mode === "Fixed" ? seat + 1 : 1);
}

for (const s of seeds) {
  const amount = BigInt(s.amount) * U;
  const mode = s.mode ?? "Fixed";
  const round = s.round ?? 0;
  const winners = s.winners ?? (mode === "Fixed" || s.status === "Done" ? s.members.slice(0, round) : []);
  const locked: Record<string, bigint> = {};
  const base = { mode, amount, size: s.size, members: s.members, winners };
  s.members.forEach((m, i) => {
    const slashed = BigInt(s.missed?.[m] ?? 0) * amount;
    const have = lockFor(base, m, i) - slashed;
    locked[m] = s.withdrawn?.includes(m) ? 0n : have > 0n ? have : 0n;
  });
  circles.set(s.id, {
    id: s.id, token: TOKEN, amount, size: s.size, period: s.period, mode, bidWindow: s.bidWindow ?? 0,
    status: s.status, round,
    deadline: s.status === "Active" ? now() + (s.deadlineIn ?? s.period) : s.status === "Done" ? now() - 9 * D : 0,
    members: [...s.members], winners: [...winners], locked, paid: [...(s.paid ?? [])], defaulted: Object.keys(s.missed ?? {}),
    bidWho: s.bid?.[0] ?? null, bidAmt: BigInt(s.bid?.[1] ?? 0) * U,
  });
  missedBy.set(s.id, { ...(s.missed ?? {}) });
  // Past payouts: one per finished round, oldest first, spaced one period apart. Missed rounds are placed in round 2.
  const lastPayout = s.status === "Done" ? now() - 9 * D : now() + (s.deadlineIn ?? 0) - s.period;
  history.set(s.id, Array.from({ length: round }, (_, r) => {
    const missed = r === Math.min(1, round - 1) ? Object.keys(s.missed ?? {}) : [];
    return {
      round: r, winner: winners[r] ?? s.members[r], amount: amount * BigInt(s.size), discount: 0n,
      defaulted: missed, covered: BigInt(missed.length) * amount, txHash: fakeHash(),
      at: lastPayout - (round - 1 - r) * s.period,
    };
  }));
}
let nextId = 17;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clone = (c: Circle): Circle => structuredClone(c);

function load(id: number): Circle {
  const c = circles.get(id);
  if (!c) throw new CircleFiError("This circle does not exist.");
  return c;
}

/** Walks the same states a real transaction goes through, with believable timings. */
async function tx<T>(on: OnStatus, apply: () => T): Promise<{ hash: string; value: T }> {
  on("signing");
  await wait(900);
  on("submitting");
  await wait(1400);
  const value = apply(); // throws a CircleFiError the same way the contract would fail
  on("confirmed");
  return { hash: fakeHash(), value };
}

const bidEnd = (c: Circle) => c.deadline - c.period + c.bidWindow;

export const mockImpl: CircleFiImpl = {
  async list() {
    await wait(350);
    return [...circles.values()].map(clone).sort((a, b) => b.id - a.id);
  },
  async get(id) {
    await wait(250);
    return clone(load(id));
  },
  async payouts(c) {
    return [...(history.get(c.id) ?? [])].reverse();
  },
  async reputation(address) {
    const r: Reputation = { circlesCompleted: 0, roundsPaidOnTime: 0, defaults: 0 };
    for (const c of circles.values()) {
      if (!c.members.includes(address)) continue;
      const missed = missedBy.get(c.id)?.[address] ?? 0;
      r.defaults += missed;
      r.roundsPaidOnTime += c.round - missed + (c.status === "Active" && c.paid.includes(address) ? 1 : 0);
      if (c.status === "Done" && !c.defaulted.includes(address)) r.circlesCompleted += 1;
    }
    return r;
  },
  create(_creator, p, on) {
    return tx(on, () => {
      const id = nextId++;
      circles.set(id, {
        id, token: TOKEN, amount: p.amount, size: p.size, period: p.period, mode: p.mode,
        bidWindow: p.mode === "Bid" ? p.bidWindow : 0, status: "Open", round: 0, deadline: 0,
        members: [], winners: [], locked: {}, paid: [], defaulted: [], bidWho: null, bidAmt: 0n,
      });
      history.set(id, []);
      missedBy.set(id, {});
      return id;
    });
  },
  join(id, member, on) {
    return tx(on, () => {
      const c = load(id);
      if (c.status !== "Open") throw new CircleFiError("This circle is no longer open to join.");
      if (c.members.includes(member)) throw new CircleFiError("You are already a member of this circle.");
      c.members.push(member);
      c.locked[member] = lockFor(c, member, c.members.length - 1);
      if (c.members.length === c.size) {
        c.status = "Active";
        c.deadline = now() + c.period;
      }
    });
  },
  leave(id, member, on) {
    return tx(on, () => {
      const c = load(id);
      if (c.status !== "Open") throw new CircleFiError("This circle has already started, so seats can no longer be taken or given up.");
      const idx = c.members.indexOf(member);
      if (idx < 0) throw new CircleFiError("Only members of this circle can do that.");
      if (c.mode === "Fixed" && idx !== c.members.length - 1) throw new CircleFiError("In a fixed-order circle only the last member to join can leave, so nobody's seat changes.");
      const refunded = c.locked[member] ?? 0n;
      c.members.splice(idx, 1);
      delete c.locked[member];
      return { refunded };
    });
  },
  contribute(id, member, on) {
    return tx(on, () => {
      const c = load(id);
      if (c.status !== "Active") throw new CircleFiError("This circle is not active.");
      if (!c.members.includes(member)) throw new CircleFiError("Only members can pay into this circle.");
      if (c.paid.includes(member)) throw new CircleFiError("You have already paid this round.");
      if (now() >= c.deadline) throw new CircleFiError("The deadline for this round has passed.");
      c.paid.push(member);
    });
  },
  bid(id, member, discount, on) {
    return tx(on, () => {
      const c = load(id);
      if (c.status !== "Active") throw new CircleFiError("This circle is not active.");
      if (c.mode !== "Bid") throw new CircleFiError("Bidding only exists in Bid-mode circles.");
      if (!c.members.includes(member)) throw new CircleFiError("Only members of this circle can do that.");
      if (c.winners.includes(member)) throw new CircleFiError("You already received a pot, so you can't bid again.");
      if (now() >= bidEnd(c)) throw new CircleFiError("The bid window for this round has closed.");
      if (discount <= 0n || discount > c.amount * BigInt(c.size)) throw new CircleFiError("Those circle settings are not allowed.");
      if (discount <= c.bidAmt) throw new CircleFiError("Your bid must be higher than the current highest discount.");
      c.bidWho = member;
      c.bidAmt = discount;
    });
  },
  payout(id, _caller, on) {
    return tx(on, () => {
      const c = load(id);
      if (c.status !== "Active") throw new CircleFiError("This circle is not active.");
      if ((c.mode === "Bid" && now() < bidEnd(c)) || (c.paid.length < c.members.length && now() < c.deadline))
        throw new CircleFiError("Not everyone has paid and the deadline has not passed yet.");
      let total = BigInt(c.paid.length) * c.amount;
      let covered = 0n;
      const missed: string[] = [];
      for (const m of c.members) {
        if (c.paid.includes(m)) continue;
        const have = c.locked[m] ?? 0n;
        const used = have < c.amount ? have : c.amount;
        c.locked[m] = have - used;
        total += used;
        covered += used;
        missed.push(m);
        if (!c.defaulted.includes(m)) c.defaulted.push(m);
        const by = missedBy.get(id)!;
        by[m] = (by[m] ?? 0) + 1;
      }
      const pool = c.members.filter((m) => !c.winners.includes(m));
      const winner =
        c.mode === "Fixed" ? c.members[c.round]
        : c.mode === "Random" ? pool[Math.floor(Math.random() * pool.length)]
        : c.bidWho ?? pool[0];
      const discount = c.bidWho ? (c.bidAmt < total ? c.bidAmt : total) : 0n;
      c.winners.push(winner);
      const need = requiredCollateral(c.amount, c.size, c.round + 1);
      if ((c.locked[winner] ?? 0n) > need) c.locked[winner] = need; // released to the winner
      history.get(id)!.push({ round: c.round, winner, amount: total, discount, defaulted: missed, covered, txHash: fakeHash(), at: now() });
      c.round += 1;
      c.paid = [];
      c.bidWho = null;
      c.bidAmt = 0n;
      if (c.round === c.size) c.status = "Done";
      else c.deadline = now() + c.period;
      return winner;
    });
  },
  withdraw(id, member, on) {
    return tx(on, () => {
      const c = load(id);
      if (c.status !== "Done") throw new CircleFiError("Collateral can be withdrawn once the circle is done.");
      const amt = c.locked[member] ?? 0n;
      if (amt === 0n) throw new CircleFiError("You have no collateral left to withdraw.");
      c.locked[member] = 0n;
      return amt;
    });
  },
};
