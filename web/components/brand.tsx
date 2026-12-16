"use client";

import { animate, useInView, useMotionValue, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { hueFor, initials } from "@/lib/names";

/** The mark: two interlocking rounded squares. */
export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" fill="currentColor" aria-hidden>
      <path d="M 128.005 191.173 C 128.448 156.208 156.93 128 192 128 L 192 64 L 128 64 C 128 99.346 99.346 128 64 128 L 64 192 L 128 192 Z M 192 256 L 64 256 C 28.654 256 0 227.346 0 192 L 0 64 L 64 64 L 64 0 L 192 0 C 227.346 0 256 28.654 256 64 L 256 192 L 192 192 Z" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="flex items-center gap-2.5">
      <Logo />
      <span className="text-2xl font-medium leading-none tracking-tight">CircleFi</span>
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
