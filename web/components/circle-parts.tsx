"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import { pot, receiver, requiredCollateral } from "@/lib/circlefi";
import { contractUrl, MOCK, NETWORK, txUrl } from "@/lib/config";
import { formatLocal } from "@/lib/fx";
import { formatUnits, periodLabel, splitDuration, toNumber } from "@/lib/format";
import { displayName, hueFor, initials } from "@/lib/names";
import type { Circle, Status, TxStatus } from "@/lib/types";
import { CountUp } from "./brand";
import { ArrowUpRight, Check, Copy, Spinner } from "./icons";
import { useCurrency } from "./providers";
import { RingStage, type Seat } from "./ring";

/** The circle as a ring: who receives, who paid, whose collateral was used. */
export function CircleRing({ c, me }: { c: Circle; me: string | null }) {
  const { currency, quote } = useCurrency();
  const rcv = receiver(c);
  const seats: Seat[] = Array.from({ length: c.size }, (_, i) => {
    const m = c.members[i];
    if (!m) return { key: `empty-${i}`, name: "Open", mark: "", hue: 0, state: "empty" };
    const paid = c.paid.includes(m);
    return {
      key: m,
      name: displayName(m, me),
      mark: initials(m, me) === "You" ? "You" : initials(m, me).charAt(0).toUpperCase(),
      hue: hueFor(m),
      me: m === me,
      state: c.status === "Active" ? (paid ? "paid" : "unpaid") : "idle",
      receiver: m === rcv,
      received: c.status === "Done" || c.winners.includes(m),
      defaulted: c.defaulted.includes(m),
    };
  });

  const collected = BigInt(c.paid.length) * c.amount;
  const summary =
    c.status === "Open"
      ? `${c.members.length} of ${c.size} seats filled.`
      : c.status === "Active"
        ? `Round ${c.round + 1} of ${c.size}. ${c.paid.length} of ${c.size} members paid. ${rcv ? displayName(rcv, me) : ""} receives the pot.`
        : `All ${c.size} rounds paid out.`;

  return (
    <RingStage
      seats={seats}
      label={summary}
      base={10}
      tilt={5}
      depth={0.8}
      center={
        c.status === "Open" ? (
          <>
            <span className="text-[11px] font-medium text-paper-2 sm:text-xs">Seats filled</span>
            <span className="display tnum my-0.5 text-[34px] leading-none sm:my-1 sm:text-6xl">
              {c.members.length}<span className="text-paper-3">/{c.size}</span>
            </span>
            <span className="text-[11px] text-paper-2 sm:text-xs">{formatUnits(pot(c))} USDC pot</span>
          </>
        ) : c.status === "Active" ? (
          <>
            <span className="text-[11px] font-medium text-paper-2 sm:text-xs">Round {c.round + 1} of {c.size}</span>
            <span className="display my-0.5 text-[34px] leading-none text-gold-2 sm:my-1 sm:text-6xl">
              <CountUp value={toNumber(collected)} />
            </span>
            <span className="text-[11px] text-paper-2 sm:text-xs">of {formatUnits(pot(c))} USDC</span>
            <span className="mt-0.5 hidden text-xs text-paper-3 sm:block">≈ {formatLocal(toNumber(collected), currency, quote)}</span>
          </>
        ) : (
          <>
            <span className="text-[11px] font-medium text-paper-2 sm:text-xs">Complete</span>
            <span className="display my-0.5 text-[34px] leading-none text-gold-2 sm:my-1 sm:text-6xl">{c.size}</span>
            <span className="text-[11px] text-paper-2 sm:text-xs">pots paid out</span>
          </>
        )
      }
    />
  );
}

/** Live countdown to the round deadline, in big serif numerals. */
export function Countdown({ deadline, now }: { deadline: number; now: number }) {
  const left = deadline * 1000 - now;
  const { days, hours, minutes, seconds } = splitDuration(left);
  const pad = (n: number) => String(n).padStart(2, "0");
  if (left <= 0) return <p className="display text-4xl text-coral sm:text-5xl">Deadline passed</p>;
  const parts = [
    ...(days > 0 ? [{ v: String(days), u: days === 1 ? "day" : "days" }] : []),
    { v: pad(hours), u: "hrs" },
    { v: pad(minutes), u: "min" },
    { v: pad(seconds), u: "sec" },
  ];
  return (
    <p className="flex items-end gap-1.5 min-[360px]:gap-2 sm:gap-3" aria-live="off">
      {parts.map((p) => (
        <span key={p.u} className="flex flex-col items-start">
          <span className="display tnum flex rounded-xl border border-line bg-ink-3/70 px-1.5 py-1.5 text-[clamp(30px,9.5vw,40px)] leading-none shadow-[var(--shadow-1)] min-[360px]:px-2 sm:text-[52px]">
            {p.v.split("").map((d, i) => (
              <RollingDigit key={i} d={d} />
            ))}
          </span>
          <span className="mt-1.5 pl-1 text-xs text-paper-3">{p.u}</span>
        </span>
      ))}
    </p>
  );
}

/** A tick that draws itself when a step completes. */
function DrawnCheck() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden>
      <motion.path
        d="m5 12.5 4.5 4.5L19 7.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  );
}

/** One digit that rolls up when it changes, like a mechanical counter. */
function RollingDigit({ d }: { d: string }) {
  return (
    <span className="relative inline-block overflow-hidden" style={{ width: "0.52em", height: "1em" }}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={d}
          className="absolute inset-0 text-center"
          initial={{ y: "-70%", opacity: 0 }}
          animate={{ y: "0%", opacity: 1 }}
          exit={{ y: "70%", opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        >
          {d}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/** One segment per member: verdigris when paid. */
export function PotProgress({ c, me }: { c: Circle; me: string | null }) {
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-paper-2">
          <span className="tnum font-medium text-paper">{c.paid.length}</span> of {c.size} paid
        </span>
        <span className="tnum text-paper-2">
          {formatUnits(BigInt(c.paid.length) * c.amount)} / {formatUnits(pot(c))} USDC
        </span>
      </div>
      <div className="mt-3 flex gap-1" role="img" aria-label={`${c.paid.length} of ${c.size} members paid this round`}>
        {c.members.map((m) => {
          const paid = c.paid.includes(m);
          return (
            <motion.span
              key={m}
              title={`${displayName(m, me)}: ${paid ? "paid" : "not paid yet"}`}
              className="h-2.5 flex-1 rounded-full shadow-[inset_0_1px_2px_rgb(0_0_0/0.6)]"
              initial={false}
              animate={{
                backgroundColor: paid ? "var(--color-verdigris)" : "var(--color-ink-3)",
                boxShadow: paid ? "0 0 12px -2px rgb(111 183 200 / 0.55), inset 0 1px 0 rgb(255 255 255 / 0.25)" : "inset 0 1px 2px rgb(0 0 0 / 0.6)",
              }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            />
          );
        })}
      </div>
    </div>
  );
}

export function StatusChip({ status }: { status: Status }) {
  const style = {
    Open: "border-verdigris/40 text-verdigris",
    Active: "border-gold/40 text-gold",
    Done: "border-line-2 text-paper-2",
  }[status];
  const text = { Open: "Open to join", Active: "In progress", Done: "Complete" }[status];
  return <span className={`inline-flex h-7 items-center rounded-full border px-3 text-xs font-medium ${style}`}>{text}</span>;
}

export const MODE_LABEL = { Fixed: "Fixed order", Random: "Random draw", Bid: "Bid (chit fund)" } as const;

export const terms = (c: Circle) =>
  `${formatUnits(c.amount)} USDC ${periodLabel(c.period)} · ${c.size} members · ${MODE_LABEL[c.mode]} · collateral ${formatUnits(requiredCollateral(c.amount, c.size, 1))} → 0 USDC by seat`;

/** signing -> submitting -> confirmed / failed, with the explorer link when done. */
export function TxProgress({ status, hash, error, onRetry }: { status: TxStatus; hash: string | null; error: string | null; onRetry?: () => void }) {
  if (status === "idle") return null;
  const steps: { key: TxStatus; label: string }[] = [
    { key: "signing", label: MOCK ? "Approve in demo wallet" : "Approve in Freighter" },
    { key: "submitting", label: "Submitting to Stellar" },
    { key: "confirmed", label: "Confirmed" },
  ];
  const order = ["signing", "submitting", "confirmed"];
  const at = order.indexOf(status);
  return (
    <AnimatePresence>
      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="overflow-hidden" aria-live="polite">
        {status === "cancelled" ? (
          <div role="status" className="mt-4 rounded-2xl border border-line-2 bg-ink-3 p-4 text-sm">
            <p className="font-medium text-paper">Cancelled</p>
            <p className="mt-1 text-paper-2">{error}</p>
            {onRetry && (
              <button onClick={onRetry} className="mt-3 font-medium text-paper underline underline-offset-4 hover:text-gold">
                Try again
              </button>
            )}
          </div>
        ) : status === "failed" ? (
          <motion.div
            role="alert"
            className="mt-4 rounded-2xl border border-coral/30 bg-coral/[0.06] p-4 text-sm"
            initial={{ x: 0 }}
            animate={{ x: [0, -7, 6, -4, 2, 0] }}
            transition={{ duration: 0.45 }}
          >
            <p className="font-medium text-coral">Transaction failed</p>
            <p className="mt-1 text-paper-2">{error}</p>
            {onRetry && (
              <button onClick={onRetry} className="mt-3 font-medium text-paper underline underline-offset-4 hover:text-gold">
                Try again
              </button>
            )}
          </motion.div>
        ) : (
          <ol className="mt-4 space-y-2.5 text-sm">
            {steps.map((s, i) => {
              const done = i < at || status === "confirmed";
              const current = i === at && status !== "confirmed";
              return (
                <li key={s.key} className={`flex items-center gap-3 ${done ? "text-paper" : current ? "text-paper" : "text-paper-3"}`}>
                  <span className={`flex h-5 w-5 items-center justify-center rounded-full ${done ? "bg-verdigris text-ink" : "border border-line-2"}`}>
                    {done ? <DrawnCheck /> : current ? <Spinner width={12} height={12} className="text-gold" /> : null}
                  </span>
                  {s.label}
                  {s.key === "confirmed" && status === "confirmed" && hash && <TxLink hash={hash} className="ml-auto" />}
                </li>
              );
            })}
          </ol>
        )}
      </motion.div>
    </AnimatePresence>
  );
}

export function TxLink({ hash, className = "" }: { hash?: string; className?: string }) {
  if (!hash) return <span className={`text-xs text-paper-3 ${className}`}>tx outside RPC history</span>;
  if (MOCK)
    return (
      <span className={`tnum text-xs text-paper-3 ${className}`} title="Simulated transaction in demo mode">
        {hash.slice(0, 6)}…{hash.slice(-4)} · demo
      </span>
    );
  return (
    <a href={txUrl(hash)} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1 text-xs text-verdigris hover:underline ${className}`}>
      View on Stellar Expert (testnet)
      <ArrowUpRight width={13} height={13} />
    </a>
  );
}

/** The deployed contract on Stellar Expert. Real in both modes: the contract exists on testnet. */
export function ContractLink({ className = "" }: { className?: string }) {
  if (!NETWORK.contractId) return null;
  return (
    <a href={contractUrl(NETWORK.contractId)} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-1 text-xs text-verdigris hover:underline ${className}`}>
      View contract on Stellar Expert (testnet)
      <ArrowUpRight width={13} height={13} />
    </a>
  );
}

export function ShareButton({ id }: { id: number }) {
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(location.origin), []);
  const url = `${origin}/circle/${id}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      /* clipboard blocked */
    }
  };
  const pill = "inline-flex h-10 items-center gap-2 rounded-full border border-line-2 px-4 text-sm font-medium transition-colors hover:bg-ink-2";
  return (
    <div className="flex flex-wrap gap-2">
      <button onClick={copy} className={pill}>
        {copied ? <Check className="text-verdigris" /> : <Copy />}
        <span aria-live="polite">{copied ? "Invite link copied" : "Copy invite link"}</span>
      </button>
      <a
        className={pill}
        target="_blank"
        rel="noreferrer"
        href={`https://wa.me/?text=${encodeURIComponent(`Join my savings circle on CircleFi: ${url}`)}`}
      >
        <ArrowUpRight width={15} height={15} /> WhatsApp
      </a>
    </div>
  );
}
