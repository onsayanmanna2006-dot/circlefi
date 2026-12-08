"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { RingStage, type Seat, type SeatState } from "./ring";

// An illustrative six-person weekly circle, 100 USDC each. Diego skips round 3; his collateral pays.
const PEOPLE = [
  { name: "Valentina", hue: 200 },
  { name: "Mehmet", hue: 150 },
  { name: "Priya", hue: 330 },
  { name: "Diego", hue: 18 },
  { name: "Ayşe", hue: 265 },
  { name: "Arjun", hue: 95 },
];
const N = PEOPLE.length;
const AMOUNT = 100;
const SKIPPER = 3;
const SKIP_ROUND = 2;

interface Frame {
  round: number;
  states: SeatState[];
  paying: boolean; // pot travelling to receiver
}

const fresh = (round: number): Frame => ({ round, states: Array(N).fill("unpaid"), paying: false });

export function HeroRing() {
  const reduce = useReducedMotion();
  const [f, setF] = useState<Frame>(() => fresh(0));

  useEffect(() => {
    if (reduce) {
      setF({ round: SKIP_ROUND, states: ["paid", "paid", "unpaid", "covered", "paid", "paid"], paying: false });
      return;
    }
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, fn: () => void) => timers.push(setTimeout(() => alive && fn(), ms));

    const playRound = (round: number, t0: number) => {
      let t = t0 + 700;
      at(t0, () => setF(fresh(round)));
      for (let k = 1; k <= N; k++) {
        const seat = (round + k) % N; // pay in turn, receiver last
        const skip = round === SKIP_ROUND && seat === SKIPPER;
        t += skip ? 0 : 520;
        if (!skip) at(t, () => setF((p) => ({ ...p, states: p.states.map((s, i) => (i === seat ? "paid" : s)) })));
      }
      if (round === SKIP_ROUND) {
        t += 900; // deadline passes, collateral covers
        at(t, () => setF((p) => ({ ...p, states: p.states.map((s, i) => (i === SKIPPER ? "covered" : s)) })));
      }
      t += 700;
      at(t, () => setF((p) => ({ ...p, paying: true })));
      t += 1900;
      return t;
    };

    const loop = (t0: number) => {
      let t = t0;
      for (let r = 0; r < N; r++) t = playRound(r, t);
      at(t, () => loop(0));
    };
    loop(0);
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
    };
  }, [reduce]);

  const collected = f.states.filter((s) => s === "paid" || s === "covered").length * AMOUNT;
  const seats: Seat[] = PEOPLE.map((p, i) => ({
    key: p.name,
    name: p.name,
    mark: p.name.charAt(0),
    hue: p.hue,
    state: f.states[i],
    receiver: i === f.round,
    received: i < f.round,
    defaulted: i === SKIPPER && (f.round > SKIP_ROUND || f.states[SKIPPER] === "covered"),
  }));

  return (
    <div>
      <RingStage
        seats={seats}
        orbTo={f.paying ? f.round : null}
        base={18}
        tilt={9}
        label="Illustration: six members each pay 100 USDC a round; the pot goes to one member per round, and a member who skips is covered by their collateral."
        center={
          <>
            <span className="text-[11px] font-medium text-paper-2 sm:text-xs">Round {f.round + 1} of {N}</span>
            <span className="display tnum my-0.5 text-[34px] leading-none text-gold-2 sm:my-1 sm:text-6xl">{collected}</span>
            <span className="text-[11px] text-paper-2 sm:text-xs">
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={f.paying ? "to" : "usdc"} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="inline-block">
                  {f.paying ? `USDC to ${PEOPLE[f.round].name}` : "USDC in the pot"}
                </motion.span>
              </AnimatePresence>
            </span>
          </>
        }
      />
    </div>
  );
}
