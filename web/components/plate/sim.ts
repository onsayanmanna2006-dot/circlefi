/**
 * The landing hero's circle, as a plain state machine: idle → pay → wait → payout → settle, six rounds, then reset.
 * No React and no three.js here. The 3D scene ticks it every frame and reads positions; the HUD subscribes to
 * discrete changes (pot, round, log, seat states).
 */

import type { Key } from "@/lib/i18n";

export type Mode = "fixed" | "random" | "bid";
export type Ink = "prussian" | "carmine";

export const NAMES = ["Arjun", "Diego", "Valentina", "Mehmet", "Priya", "Ayşe"] as const;
export const N = NAMES.length;
export const AMOUNT = 100;
const DIEGO = 1;
const SKIP_ROUND = 2; // "round 3"
const BID_SHARE = 0.96;

// Geometry (turntable-local units; the turntable top is at y = TOP).
export const TOP = 0.36;
export const SEAT_R = 3.55;
export const STACK_R = 4.5;
export const PED_H = 0.3;
export const PUCK_H = 0.14;
export const COIN_H = 0.06;
export const DISH_H = 0.14;
export const DISH_FLOOR = TOP + DISH_H;
export const LIFT = 0.55;

export const seatAngle = (i: number) => -Math.PI / 2 + (i / N) * Math.PI * 2;
export const seatXZ = (i: number, r = SEAT_R): [number, number] => [Math.cos(seatAngle(i)) * r, Math.sin(seatAngle(i)) * r];

export type V3 = [number, number, number];
export interface Flight {
  from: V3;
  to: V3;
  delay: number;
  dur: number;
  t: number;
  ink: Ink;
  launched: boolean;
  onLaunch?: () => void;
  onLand: () => void;
}

export interface LogEntry {
  id: number;
  key: Key;
  vars: Record<string, string | number>;
}

export type SeatState = "waiting" | "next" | "skip" | "received";

export interface Snapshot {
  round: number; // 0-based; N once the last round has closed
  pot: number;
  log: LogEntry[];
  seats: { state: SeatState; position: number; locked: number }[];
}

const shuffle = <T,>(a: T[]) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export class Plate {
  mode: Mode = "fixed";
  skip = true;
  paused = false;

  /** order[k] = seat that receives in round k. */
  order: number[] = [];
  /** Collateral coins left on each seat's stack. */
  coll: number[] = [];
  received: boolean[] = [];
  round = 0;
  pot = 0;
  /** Coins sitting in the dish, bottom first. */
  dish: Ink[] = [];
  flights: Flight[] = [];
  /** Current and target lift (0..1) and colour of each puck. */
  lift: number[] = Array(N).fill(0);
  liftTo: number[] = Array(N).fill(0);
  puck: ("ink" | "receiving" | "spent")[] = Array(N).fill("ink");
  log: LogEntry[] = [];

  private phase: "idle" | "pay" | "wait" | "payout" | "settle" | "done" = "idle";
  private timer = 0;
  private logId = 0;
  private listeners = new Set<() => void>();
  private snap: Snapshot | null = null;

  constructor() {
    this.reset();
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  snapshot = (): Snapshot => {
    if (!this.snap) {
      const skipping = this.skipsNow();
      this.snap = {
        round: this.round,
        pot: Math.round(this.pot),
        log: this.log,
        seats: Array.from({ length: N }, (_, s) => ({
          state: this.received[s] && !(skipping && s === DIEGO)
            ? "received"
            : skipping && s === DIEGO
              ? "skip"
              : this.round < N && this.order[this.round] === s
                ? "next"
                : "waiting",
          position: this.order.indexOf(s),
          locked: this.coll[s] * AMOUNT,
        })),
      };
    }
    return this.snap;
  };
  private emit() {
    this.snap = null;
    this.listeners.forEach((f) => f());
  }
  private say(key: Key, vars: LogEntry["vars"] = {}) {
    this.log = [{ id: ++this.logId, key, vars }, ...this.log].slice(0, 4);
  }

  /** Diego pays from collateral this round. */
  private skipsNow() {
    return this.skip && this.round === SKIP_ROUND && this.received[DIEGO];
  }

  setMode(m: Mode) {
    this.mode = m;
    this.reset();
  }
  setSkip(on: boolean) {
    this.skip = on;
    this.reset();
  }

  reset() {
    const seats = Array.from({ length: N }, (_, i) => i);
    if (this.mode === "fixed") this.order = seats;
    else {
      this.order = shuffle(seats);
      // Keep Diego in the first two seats so he has already received by round 3.
      const d = this.order.indexOf(DIEGO);
      if (this.skip && d > 1) {
        const k = Math.floor(Math.random() * 2);
        [this.order[d], this.order[k]] = [this.order[k], this.order[d]];
      }
    }
    // Seat k in payout order locks amount × (N − 1 − k): one coin per round still owed after receiving.
    this.coll = Array(N).fill(0);
    this.order.forEach((s, k) => (this.coll[s] = N - 1 - k));
    this.received = Array(N).fill(false);
    this.round = 0;
    this.pot = 0;
    this.dish = [];
    this.flights = [];
    this.liftTo = Array(N).fill(0);
    this.puck = Array(N).fill("ink");
    this.log = [];
    this.say("log.start");
    this.phase = "idle";
    this.timer = 1;
    this.emit();
  }

  tick(dt: number) {
    if (this.paused) return;
    dt = Math.min(dt, 0.1);
    for (let i = 0; i < N; i++) this.lift[i] += (this.liftTo[i] - this.lift[i]) * Math.min(1, dt * 7);

    for (const f of this.flights) {
      f.t += dt;
      if (!f.launched && f.t >= f.delay) {
        f.launched = true;
        f.onLaunch?.();
      }
    }
    const landed = this.flights.filter((f) => f.t >= f.delay + f.dur);
    if (landed.length) {
      this.flights = this.flights.filter((f) => f.t < f.delay + f.dur);
      landed.forEach((f) => f.onLand());
    }

    this.timer -= dt;
    switch (this.phase) {
      case "idle":
        if (this.timer <= 0) this.pay();
        break;
      case "pay":
        if (!this.flights.length) {
          this.say("log.paid", { r: this.round + 1, pot: Math.round(this.pot) });
          this.phase = "wait";
          this.timer = 0.8;
          this.emit();
        }
        break;
      case "wait":
        if (this.timer <= 0) this.payout();
        break;
      case "payout":
        if (!this.flights.length && this.timer <= 0) this.settle();
        break;
      case "settle":
        if (this.timer <= 0) this.next();
        break;
      case "done":
        if (this.timer <= 0) this.reset();
        break;
    }
  }

  private pay() {
    this.phase = "pay";
    const skipping = this.skipsNow();
    for (let s = 0; s < N; s++) {
      const fromStack = skipping && s === DIEGO;
      const [x, z] = fromStack ? seatXZ(s, STACK_R) : seatXZ(s);
      const y = fromStack ? TOP + (this.coll[s] - 0.5) * COIN_H : TOP + PED_H + PUCK_H + COIN_H / 2;
      const ink: Ink = fromStack ? "carmine" : "prussian";
      const slot = s; // dish height reserved in launch order
      this.flights.push({
        from: [x, y, z],
        to: [0, DISH_FLOOR + slot * COIN_H + COIN_H / 2, 0],
        delay: s * 0.13,
        dur: 0.9,
        t: 0,
        ink,
        launched: false,
        onLaunch: fromStack
          ? () => {
              this.coll[s] -= 1;
              this.say("log.skip");
              this.emit();
            }
          : undefined,
        onLand: () => {
          this.dish.push(ink);
          this.pot += AMOUNT;
          this.emit();
        },
      });
    }
    this.emit();
  }

  private payout() {
    this.phase = "payout";
    const s = this.order[this.round];
    const [x, z] = seatXZ(s);
    const per = this.mode === "bid" ? AMOUNT * BID_SHARE : AMOUNT;
    this.liftTo[s] = 1;
    this.puck[s] = "receiving";
    const coins = this.dish.length;
    for (let i = 0; i < coins; i++) {
      const level = coins - 1 - i; // top coin leaves first
      const ink = this.dish[level];
      this.flights.push({
        from: [0, DISH_FLOOR + level * COIN_H + COIN_H / 2, 0],
        to: [x, TOP + PED_H + LIFT + PUCK_H + COIN_H / 2, z],
        delay: 0.45 + i * 0.13,
        dur: 0.9,
        t: 0,
        ink,
        launched: false,
        onLaunch: () => void this.dish.pop(),
        onLand: () => {
          this.pot = Math.max(0, this.pot - per);
          this.emit();
        },
      });
    }
    this.timer = 0.45;
    this.emit();
  }

  private settle() {
    const s = this.order[this.round];
    const name = NAMES[s];
    const full = N * AMOUNT;
    if (this.mode === "bid") {
      const take = Math.round(full * BID_SHARE);
      this.say("log.bid", { name, take, share: full - take });
    } else this.say("log.recv", { name, pot: full });
    this.pot = 0;
    this.received[s] = true;
    this.liftTo[s] = 0;
    this.puck[s] = "spent";
    this.phase = "settle";
    this.timer = 1;
    this.emit();
  }

  private next() {
    this.round += 1;
    if (this.round >= N) {
      this.say("log.done");
      this.coll = Array(N).fill(0);
      this.phase = "done";
      this.timer = 3.5;
    } else {
      this.phase = "idle";
      this.timer = 0.6;
    }
    this.emit();
  }
}

/** A coin's position and flip along its arc, at time t of flight f. Height +2.2, one full flip. */
export function flightPose(f: Flight): { p: V3; flip: number } {
  const s = Math.min(1, Math.max(0, (f.t - f.delay) / f.dur));
  const e = s < 0.5 ? 4 * s * s * s : 1 - Math.pow(-2 * s + 2, 3) / 2;
  return {
    p: [
      f.from[0] + (f.to[0] - f.from[0]) * e,
      f.from[1] + (f.to[1] - f.from[1]) * e + 2.2 * Math.sin(Math.PI * e),
      f.from[2] + (f.to[2] - f.from[2]) * e,
    ],
    flip: e * Math.PI * 2,
  };
}

/** Fill "{name}"-style slots in a translated string. */
export const fill = (s: string, vars: Record<string, string | number> = {}) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
