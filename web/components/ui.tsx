"use client";

import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Alert } from "./icons";

type Variant = "primary" | "secondary" | "ghost";

const btn: Record<Variant, string> = {
  primary:
    "bg-[linear-gradient(180deg,var(--color-gold-2),var(--color-gold)_55%)] text-ink shadow-[inset_0_1px_0_rgb(255_250_235/0.55),inset_0_-2px_0_rgb(138_100_32/0.35),0_10px_24px_-10px_rgb(233_180_76/0.6),0_2px_4px_-1px_rgb(0_0_0/0.5)] hover:-translate-y-px hover:shadow-[inset_0_1px_0_rgb(255_250_235/0.6),inset_0_-2px_0_rgb(138_100_32/0.35),0_16px_32px_-12px_rgb(233_180_76/0.7),0_3px_6px_-2px_rgb(0_0_0/0.5)] active:translate-y-px active:shadow-[inset_0_2px_4px_rgb(138_100_32/0.4),0_4px_10px_-6px_rgb(233_180_76/0.5)] disabled:translate-y-0 disabled:bg-none disabled:bg-ink-3 disabled:text-paper-3 disabled:shadow-none",
  secondary:
    "border border-line-2 bg-ink-2/40 text-paper shadow-[inset_0_1px_0_rgb(255_240_210/0.05)] hover:-translate-y-px hover:border-paper-3 hover:bg-ink-2 active:translate-y-px disabled:translate-y-0 disabled:text-paper-3",
  ghost: "text-paper-2 hover:text-paper hover:bg-ink-2 disabled:text-paper-3",
};

export const buttonClass = (variant: Variant = "primary", size: "md" | "lg" = "md") =>
  `inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-[background,color,border,transform,box-shadow] duration-200 ease-[var(--ease-out-expo)] disabled:cursor-not-allowed ${
    size === "lg" ? "h-13 px-7 text-[15px]" : "h-10 px-5 text-sm"
  } ${btn[variant]}`;

export function Button({ variant = "primary", size = "md", className = "", ...p }: ComponentProps<"button"> & { variant?: Variant; size?: "md" | "lg" }) {
  return <button {...p} className={`${buttonClass(variant, size)} ${className}`} />;
}

export function LinkButton({ variant = "primary", size = "md", className = "", ...p }: ComponentProps<typeof Link> & { variant?: Variant; size?: "md" | "lg" }) {
  return <Link {...p} className={`${buttonClass(variant, size)} ${className}`} />;
}

/** Pill segmented control (radio group). */
export function Segmented<T extends string>({ value, options, onChange, label, size = "md" }: {
  value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; label: string; size?: "sm" | "md";
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full overflow-x-auto rounded-full border border-line bg-ink-3/80 p-1 shadow-[inset_0_1px_3px_rgb(0_0_0/0.5)] [scrollbar-width:none]">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.value)}
            className={`shrink-0 whitespace-nowrap rounded-full font-medium transition-colors duration-200 ${size === "sm" ? "h-7 px-3 text-xs" : "h-9 px-3 text-sm sm:px-4"} ${
              on ? "bg-paper text-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.7),0_2px_6px_-1px_rgb(0_0_0/0.6)]" : "text-paper-2 hover:text-paper"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export const Skeleton = ({ className = "" }: { className?: string }) => <div aria-hidden className={`skeleton ${className}`} />;

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-4 rounded-2xl border border-coral/30 bg-coral/[0.06] p-6">
      <div className="flex items-center gap-2 text-coral">
        <Alert />
        <span className="font-medium">Something went wrong</span>
      </div>
      <p className="max-w-prose text-paper-2">{message}</p>
      {onRetry && <Button variant="secondary" onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-3xl border border-dashed border-line-2 px-6 py-16 text-center">
      <EmptyRing />
      <h3 className="display text-3xl">{title}</h3>
      {children && <p className="max-w-md text-paper-2">{children}</p>}
      {action}
    </div>
  );
}

/** Six empty seats around a table: the empty state's one picture. */
function EmptyRing() {
  return (
    <svg width="72" height="72" viewBox="0 0 72 72" aria-hidden>
      <circle cx="36" cy="36" r="24" fill="none" stroke="var(--color-line-2)" />
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        return <circle key={i} cx={36 + 24 * Math.cos(a)} cy={36 + 24 * Math.sin(a)} r="5" fill="var(--color-ink)" stroke="var(--color-paper-3)" strokeDasharray="2 2" />;
      })}
      <circle cx="36" cy="36" r="5" fill="var(--color-gold)" opacity=".8" />
    </svg>
  );
}

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: ReactNode; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-4">
        <label htmlFor={htmlFor} className="text-sm font-medium text-paper">{label}</label>
        {hint && <span className="text-xs text-paper-3">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

export const Divider = () => <hr className="border-line" />;
