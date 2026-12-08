"use client";

import Link from "next/link";
import { hasPaid, isMember, pot, seatsLeft } from "@/lib/circlefi";
import { formatLocal } from "@/lib/fx";
import { formatUnits, periodLabel, relativeDate, toNumber } from "@/lib/format";
import { circleName } from "@/lib/names";
import type { Circle } from "@/lib/types";
import { StatusChip } from "./circle-parts";
import { Tilt } from "./depth";
import { ArrowRight } from "./icons";
import { useCurrency } from "./providers";

/** Seats as dots on a ring: filled, empty, already-paid-out (gold) and the current receiver. */
export function MiniRing({ c, size = 64 }: { c: Circle; size?: number }) {
  const r = size / 2 - 6;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden className="shrink-0">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-line-2)" />
      {Array.from({ length: c.size }, (_, i) => {
        const a = (i / c.size) * Math.PI * 2 - Math.PI / 2;
        const x = size / 2 + r * Math.cos(a);
        const y = size / 2 + r * Math.sin(a);
        const filled = i < c.members.length;
        const done = c.status === "Done" || (c.status === "Active" && i < c.round);
        const now = c.status === "Active" && i === c.round;
        const dot = c.size > 8 ? 3 : 4;
        return (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={now ? dot + 1.5 : dot}
            fill={now ? "var(--color-gold)" : done ? "var(--color-gold-deep)" : filled ? "var(--color-paper)" : "var(--color-ink)"}
            stroke={filled || now ? "none" : "var(--color-paper-3)"}
            strokeDasharray={filled ? undefined : "1.5 1.5"}
          />
        );
      })}
      <circle cx={size / 2} cy={size / 2} r={size > 56 ? 6 : 4.5} fill="var(--color-gold)" opacity=".85" />
    </svg>
  );
}

export function CircleCard({ c, me }: { c: Circle; me: string | null }) {
  const { currency, quote } = useCurrency();
  const mine = isMember(c, me);
  const left = seatsLeft(c);
  const detail =
    c.status === "Open"
      ? left === 1 ? "1 seat left" : `${left} seats left`
      : c.status === "Active"
        ? `Round ${c.round + 1} of ${c.size} · ${c.paid.length}/${c.size} paid`
        : `All ${c.size} rounds paid out`;

  return (
    <Link href={`/circle/${c.id}`} className="group block h-full rounded-3xl">
      <Tilt max={5} className="h-full" innerClassName="surface flex flex-col gap-5 rounded-3xl p-5 transition-[border-color] duration-300 group-hover:border-line-2 sm:p-6">
      <div className="flex items-start gap-4" style={{ transform: "translateZ(18px)" }}>
        <MiniRing c={c} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="display text-2xl">{circleName(c.id)}</span>
            {mine && <span className="rounded-full bg-paper px-2 py-0.5 text-[11px] font-semibold text-ink">You’re in</span>}
          </div>
          <p className="mt-1 text-sm text-paper-2">{detail}</p>
        </div>
        <StatusChip status={c.status} />
      </div>

      <dl className="grid grid-cols-3 gap-3 border-t border-line pt-4 text-sm">
        <div>
          <dt className="text-xs text-paper-3">Each pays</dt>
          <dd className="tnum mt-0.5 font-medium">{formatUnits(c.amount)} <span className="text-paper-3">USDC</span></dd>
          <dd className="text-xs text-paper-3">{periodLabel(c.period)}</dd>
        </div>
        <div>
          <dt className="text-xs text-paper-3">Pot</dt>
          <dd className="tnum mt-0.5 font-medium text-gold-2">{formatUnits(pot(c))} <span className="text-paper-3">USDC</span></dd>
          <dd className="tnum text-xs text-paper-3">≈ {formatLocal(toNumber(pot(c)), currency, quote)}</dd>
        </div>
        <div>
          <dt className="text-xs text-paper-3">Collateral</dt>
          <dd className="tnum mt-0.5 font-medium">{formatUnits(c.collateral)} <span className="text-paper-3">USDC</span></dd>
          <dd className="text-xs text-paper-3">{c.collateral >= pot(c) ? "full cover" : "partial cover"}</dd>
        </div>
      </dl>

      <div className="flex items-center justify-between text-sm">
        <span className="text-paper-2">
          {c.status === "Active" && mine && !hasPaid(c, me) ? (
            <span className="text-gold">Your payment is due {relativeDate(c.deadline)}</span>
          ) : c.status === "Open" && !mine ? (
            "Join to take seat " + (c.members.length + 1)
          ) : (
            "View circle"
          )}
        </span>
        <ArrowRight className="text-paper-3 transition-transform duration-300 group-hover:translate-x-1 group-hover:text-paper" />
      </div>
      </Tilt>
    </Link>
  );
}
