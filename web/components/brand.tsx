"use client";

import { animate, useInView, useMotionValue, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { hueFor, initials } from "@/lib/names";

/** The mark: seats on a ring, one of them holding the pot. */
export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <circle cx="16" cy="16" r="10.5" fill="none" stroke="var(--color-paper)" strokeOpacity=".35" strokeWidth="1.5" />
      {[0, 1, 2, 3, 4].map((i) => {
        const a = ((i + 1) / 6) * Math.PI * 2 - Math.PI / 2;
        return <circle key={i} cx={16 + 10.5 * Math.cos(a)} cy={16 + 10.5 * Math.sin(a)} r="2.2" fill="var(--color-paper)" />;
      })}
      <circle cx="16" cy="5.5" r="4" fill="var(--color-gold)" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <Logo />
      <span className="display text-[26px] leading-none tracking-[-0.01em]">CircleFi</span>
    </span>
  );
}

/** Deterministic member disc: initial on a muted hue derived from the address. */
export function Avatar({ address, me, size = 36, className = "" }: { address: string; me?: string | null; size?: number; className?: string }) {
  const label = initials(address, me);
  const isMe = label === "You";
  const hue = hueFor(address);
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: isMe ? size * 0.3 : size * 0.4,
        background: isMe ? "var(--color-paper)" : `oklch(0.36 0.05 ${hue})`,
        color: isMe ? "var(--color-ink)" : `oklch(0.9 0.04 ${hue})`,
      }}
    >
      {isMe ? "You" : label.charAt(0).toUpperCase()}
    </span>
  );
}

/** Counts up to `value` once visible (instant with reduced motion). */
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString("en-US"), duration = 1.1 }: {
  value: number; format?: (n: number) => string; duration?: number;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const [text, setText] = useState(format(reduce ? value : 0));

  useEffect(() => mv.on("change", (v) => setText(format(v))), [mv, format]);
  useEffect(() => {
    if (!inView) return;
    if (reduce) return void mv.set(value);
    const c = animate(mv, value, { duration, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [inView, value, reduce, duration, mv]);

  return <span ref={ref} className="tnum">{text}</span>;
}
