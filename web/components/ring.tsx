"use client";

import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { useId, type ReactNode } from "react";
import { useFinePointer } from "./depth";

export type SeatState = "paid" | "unpaid" | "covered" | "idle" | "empty";

export interface Seat {
  key: string;
  name: string;
  /** Text inside the disc ("You", "V", "GB"). */
  mark: string;
  hue: number;
  state: SeatState;
  /** This seat receives the pot this round. */
  receiver?: boolean;
  /** This seat already received a pot. */
  received?: boolean;
  /** Ever missed a round: collateral was used. */
  defaulted?: boolean;
  me?: boolean;
}

const S = 560; // viewBox
const C = S / 2;
const R = 178; // seat orbit
const POT = 96; // pot disc radius
const PAD = 80; // side room for labels
const VB = `${-PAD} 0 ${S + 2 * PAD} ${S}`;

const polar = (i: number, n: number, r = R) => {
  const a = (i / n) * Math.PI * 2 - Math.PI / 2;
  return { x: C + r * Math.cos(a), y: C + r * Math.sin(a), cos: Math.cos(a), sin: Math.sin(a) };
};

const STROKE: Record<SeatState, string> = {
  paid: "var(--color-verdigris)",
  unpaid: "var(--color-paper-3)",
  covered: "var(--color-coral)",
  idle: "var(--color-line-2)",
  empty: "var(--color-paper-3)",
};

/**
 * Seats around a lacquered table with the pot in the middle, built as stacked 3D layers:
 * table, flows, seats, glass pot, coin. Paid seats stream verdigris into the pot, covered seats
 * stream coral (collateral), and the pot streams gold to this round's receiver.
 * `base` tips the table toward the viewer; `tilt` lets the pointer turn it, separating the layers.
 */
export function RingStage({ seats, center, label, orbTo, showNames = true, base = 0, tilt = 0, depth = 1 }: {
  seats: Seat[];
  center: ReactNode;
  label: string;
  /** Index of the seat the pot orb travels to (payout moment), or null to keep it centred. */
  orbTo?: number | null;
  showNames?: boolean;
  /** Resting tilt toward the viewer, in degrees. */
  base?: number;
  /** Extra tilt the pointer can add, in degrees (0 = none). */
  tilt?: number;
  /** Scale for the distance between layers. */
  depth?: number;
}) {
  const uid = useId().replace(/:/g, "");
  const n = seats.length;
  const r = Math.min(27, ((Math.PI * R) / n) * 0.5); // disc radius shrinks for big circles
  const names = showNames && n <= 12;
  const target = orbTo != null ? polar(orbTo, n) : null;
  const ri = seats.findIndex((s) => s.receiver);
  const rest = ri >= 0 ? polar(ri, n, POT + 2) : { x: C, y: C - POT - 2 };

  const reduce = useReducedMotion();
  const fine = useFinePointer();
  const interactive = tilt > 0 && fine && !reduce;
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const spring = { stiffness: 90, damping: 20, mass: 0.8 };
  // centre maps to exactly `base`; tilting back (pointer low) is shallower than tilting forward
  const rotateX = useSpring(useTransform(py, [0, 0.5, 1], [base + tilt, base, base - tilt * 0.6]), spring);
  const rotateY = useSpring(useTransform(px, [0, 1], [-tilt, tilt]), spring);
  const z = (v: number) => ({ transform: `translateZ(${v * depth}px)` });
  const layer = "pointer-events-none absolute inset-0 h-full w-full overflow-visible";

  return (
    <div
      className="relative mx-auto aspect-[720/560] w-full max-w-[680px]"
      style={{ perspective: 1400 }}
      onPointerMove={
        interactive
          ? (e) => {
              const b = e.currentTarget.getBoundingClientRect();
              px.set((e.clientX - b.left) / b.width);
              py.set((e.clientY - b.top) / b.height);
            }
          : undefined
      }
      onPointerLeave={interactive ? () => (px.set(0.5), py.set(0.5)) : undefined}
    >
      <motion.div
        className="absolute inset-0"
        style={{ transformStyle: "preserve-3d", rotateX: interactive ? rotateX : base, rotateY: interactive ? rotateY : 0 }}
      >
        {/* contact shadow under the table */}
        <div
          aria-hidden
          className="absolute left-1/2 top-1/2 aspect-square w-[66%] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ ...z(-36), background: "radial-gradient(closest-side, rgb(0 0 0 / 0.7), transparent)", filter: "blur(18px)" }}
        />

        {/* the table */}
        <svg viewBox={VB} className={layer} style={z(0)} aria-hidden>
          <defs>
            <radialGradient id={`pot-glow-${uid}`}>
              <stop offset="0%" stopColor="var(--color-gold)" stopOpacity=".55" />
              <stop offset="55%" stopColor="var(--color-gold)" stopOpacity=".12" />
              <stop offset="100%" stopColor="var(--color-gold)" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`orb-${uid}`} cx="38%" cy="32%">
              <stop offset="0%" stopColor="#fff3d1" />
              <stop offset="45%" stopColor="var(--color-gold)" />
              <stop offset="100%" stopColor="var(--color-gold-deep)" />
            </radialGradient>
            <radialGradient id={`lacquer-${uid}`} cx="50%" cy="42%">
              <stop offset="0%" stopColor="#1f1a14" />
              <stop offset="70%" stopColor="#14110d" />
              <stop offset="100%" stopColor="#0e0c09" />
            </radialGradient>
            <linearGradient id={`rim-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgb(246 207 125)" stopOpacity=".35" />
              <stop offset="50%" stopColor="rgb(244 226 190)" stopOpacity=".08" />
              <stop offset="100%" stopColor="rgb(0 0 0)" stopOpacity=".4" />
            </linearGradient>
          </defs>
          <circle cx={C} cy={C} r={R + 56} fill={`url(#lacquer-${uid})`} stroke={`url(#rim-${uid})`} strokeWidth="1.5" />
          <circle cx={C} cy={C} r={R + 44} fill="none" stroke="var(--color-line)" />
          <circle cx={C} cy={C} r={R} fill="none" stroke="var(--color-line-2)" strokeDasharray="1 7" strokeLinecap="round" />
          <circle className="breathe" cx={C} cy={C} r={POT * 1.9} fill={`url(#pot-glow-${uid})`} />
        </svg>

        {/* contributions and payout */}
        <svg viewBox={VB} className={layer} style={z(10)} aria-hidden>
          {seats.map((s, i) => {
            const p = polar(i, n, R - r - 8);
            const q = polar(i, n, POT + 10);
            if (s.state === "paid" || s.state === "covered")
              return (
                <motion.line
                  key={`in-${s.key}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.5 }}
                  x1={p.x} y1={p.y} x2={q.x} y2={q.y}
                  stroke={STROKE[s.state]}
                  strokeWidth="1.6"
                  strokeDasharray="2 10"
                  strokeLinecap="round"
                  className="flow"
                />
              );
            return null;
          })}
          {seats.map((s, i) => {
            if (!s.receiver) return null;
            const p = polar(i, n, POT + 10);
            const q = polar(i, n, R - r - 12);
            return (
              <line key="out" x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="var(--color-gold)" strokeWidth="2.4" strokeDasharray="4 8" strokeLinecap="round" className="flow" />
            );
          })}

        </svg>

        {/* the members */}
        <svg viewBox={VB} className={layer} style={z(28)} role="img" aria-label={label}>
          {seats.map((s, i) => {
            const { x, y, cos, sin } = polar(i, n);
            const anchor = cos > 0.3 ? "start" : cos < -0.3 ? "end" : "middle";
            const caption = s.receiver || s.defaulted || s.state === "empty";
            const gap = r + (s.receiver ? 28 : s.defaulted ? 22 : 16);
            const lx = x + cos * gap;
            // Labels sit outside the seat; above the top seat, the caption line goes above the name.
            const ly = y + sin * gap + (Math.abs(cos) <= 0.3 ? (sin > 0 ? 20 : caption ? -28 : -6) : caption ? -6 : 6);
            return (
              <g key={s.key}>
                {s.receiver && (
                  <>
                    <circle className="breathe" cx={x} cy={y} r={r + 18} fill="var(--color-gold)" opacity=".18" />
                    <circle cx={x} cy={y} r={r + 9} fill="none" stroke="var(--color-gold)" strokeWidth="2" />
                  </>
                )}
                {s.defaulted && !s.receiver && (
                  <circle cx={x} cy={y} r={r + 9} fill="none" stroke="var(--color-coral)" strokeWidth="1.6" strokeOpacity=".85" />
                )}
                <motion.circle
                  cx={x} cy={y} r={r + 4.5}
                  fill="none"
                  animate={{ stroke: s.receiver ? "var(--color-gold)" : STROKE[s.state] }}
                  transition={{ duration: 0.5 }}
                  strokeWidth={s.state === "paid" || s.state === "covered" ? 2.4 : 1.4}
                  strokeDasharray={s.state === "unpaid" || s.state === "empty" ? "3 4" : undefined}
                />
                {s.state === "empty" ? (
                  <>
                    <circle cx={x} cy={y} r={r} fill="var(--color-ink)" />
                    <path d={`M${x - 6} ${y}h12M${x} ${y - 6}v12`} stroke="var(--color-paper-3)" strokeWidth="1.6" strokeLinecap="round" />
                  </>
                ) : (
                  <>
                    <circle cx={x} cy={y} r={r} fill={s.me ? "var(--color-paper)" : `oklch(0.36 0.05 ${s.hue})`} />
                    <text
                      x={x} y={y}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={s.me ? r * 0.62 : r * 0.82}
                      fontWeight="600"
                      fill={s.me ? "var(--color-ink)" : `oklch(0.9 0.04 ${s.hue})`}
                      style={{ fontFamily: "var(--font-sans)" }}
                    >
                      {s.mark}
                    </text>
                  </>
                )}
                {/* status pip: tick for paid, coin for received, bang for covered */}
                {(s.state === "paid" || s.received || s.state === "covered") && (
                  <g transform={`translate(${x + r * 0.74} ${y - r * 0.74})`}>
                    <circle r="9" fill={s.state === "covered" ? "var(--color-coral)" : s.received && s.state !== "paid" ? "var(--color-gold)" : "var(--color-verdigris)"} stroke="var(--color-ink)" strokeWidth="2.5" />
                    {s.state === "covered" ? (
                      <path d="M0 -4v4M0 3.2v.1" stroke="var(--color-ink)" strokeWidth="2" strokeLinecap="round" />
                    ) : s.received && s.state !== "paid" ? (
                      <circle r="3.2" fill="none" stroke="var(--color-ink)" strokeWidth="1.6" />
                    ) : (
                      <path d="m-3.6 0 2.4 2.4 4.8-4.8" fill="none" stroke="var(--color-ink)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                    )}
                  </g>
                )}
                {names && (
                  <text x={lx} y={ly} textAnchor={anchor} style={{ fontFamily: "var(--font-sans)" }}>
                    <tspan fontSize="22" fontWeight="500" fill={s.receiver ? "var(--color-gold-2)" : "var(--color-paper)"}>{s.name}</tspan>
                    {caption && (
                      <tspan x={lx} dy="22" fontSize="17" fill={s.receiver ? "var(--color-gold)" : s.state === "empty" ? "var(--color-paper-3)" : "var(--color-coral)"}>
                        {s.receiver ? "receives the pot" : s.state === "empty" ? "open seat" : "collateral used"}
                      </tspan>
                    )}
                  </text>
                )}
              </g>
            );
          })}

        </svg>

        {/* glass pot with the numbers */}
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center" style={z(44)}>
          <div
            className="flex aspect-square w-[27.5%] flex-col items-center justify-center rounded-full border border-gold/25 bg-ink/55 text-center backdrop-blur-md"
            style={{ boxShadow: "inset 0 1px 0 rgb(246 207 125 / 0.22), inset 0 -12px 24px -12px rgb(233 180 76 / 0.18), 0 24px 50px -18px rgb(0 0 0 / 0.8), 0 0 40px -12px rgb(233 180 76 / 0.35)" }}
          >
            {center}
          </div>
        </div>

        {/* the pot as a coin: rests on the rim facing this round's receiver, travels to them on payout */}
        <svg viewBox={VB} className={layer} style={z(60)} aria-hidden>
          <motion.circle
            r="15"
            fill={`url(#orb-${uid})`}
            initial={false}
            animate={target ? { cx: target.x, cy: target.y } : { cx: rest.x, cy: rest.y }}
            transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            style={{ filter: "drop-shadow(0 6px 6px rgb(0 0 0 / 0.5)) drop-shadow(0 0 12px rgb(233 180 76 / 0.7))" }}
          />
        </svg>
      </motion.div>
    </div>
  );
}
