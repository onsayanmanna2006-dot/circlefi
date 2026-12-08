"use client";

import { useMemo, useState } from "react";
import { CircleCard } from "@/components/circle-card";
import { useWallet } from "@/components/providers";
import { EmptyState, ErrorState, LinkButton, Segmented, Skeleton } from "@/components/ui";
import { MONTH, WEEK, toNumber } from "@/lib/format";
import { useCircles } from "@/lib/hooks";
import type { Status } from "@/lib/types";

type StatusFilter = Status | "All";
type Size = "any" | "small" | "mid" | "large";
type Period = "any" | "week" | "month";

const SIZES: Record<Size, [number, number]> = { any: [0, Infinity], small: [0, 50], mid: [50, 200], large: [200, Infinity] };

export default function ExplorePage() {
  const { data, error, loading, reload } = useCircles();
  const { address: me } = useWallet();
  const [status, setStatus] = useState<StatusFilter>("Open");
  const [size, setSize] = useState<Size>("any");
  const [period, setPeriod] = useState<Period>("any");

  const counts = useMemo(() => {
    const out: Record<StatusFilter, number> = { All: 0, Open: 0, Active: 0, Done: 0 };
    data?.forEach((c) => (out[c.status]++, out.All++));
    return out;
  }, [data]);

  const shown = useMemo(
    () =>
      (data ?? []).filter((c) => {
        const amt = toNumber(c.amount);
        const [lo, hi] = SIZES[size];
        return (
          (status === "All" || c.status === status) &&
          amt >= lo && amt < hi &&
          (period === "any" || c.period === (period === "week" ? WEEK : MONTH))
        );
      }),
    [data, status, size, period],
  );

  const filtered = size !== "any" || period !== "any";

  return (
    <div className="mx-auto max-w-6xl px-5 pt-10 sm:px-8 sm:pt-14">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="display text-[clamp(2.75rem,6vw,4.5rem)]">Explore circles</h1>
          <p className="mt-3 max-w-xl text-lg text-paper-2">Open circles are looking for members. Join one and your seat number is your turn to receive the pot.</p>
        </div>
        <LinkButton href="/create" variant="secondary">Start your own</LinkButton>
      </div>

      <div className="mt-10 flex flex-col gap-3 border-y border-line py-4 lg:flex-row lg:items-center lg:justify-between">
        <Segmented
          label="Status"
          value={status}
          onChange={setStatus}
          options={(["Open", "Active", "Done", "All"] as const).map((s) => ({
            value: s,
            label: (
              <>
                {s === "Done" ? "Complete" : s === "Active" ? "In progress" : s}
                <span className="tnum ml-1.5 opacity-60">{data ? counts[s] : "–"}</span>
              </>
            ),
          }))}
        />
        <div className="flex flex-wrap gap-3">
          <Segmented
            label="Amount per round"
            size="sm"
            value={size}
            onChange={setSize}
            options={[
              { value: "any", label: "Any amount" },
              { value: "small", label: "< 50" },
              { value: "mid", label: "50–200" },
              { value: "large", label: "200+" },
            ]}
          />
          <Segmented
            label="Round length"
            size="sm"
            value={period}
            onChange={setPeriod}
            options={[
              { value: "any", label: "Any" },
              { value: "week", label: "Weekly" },
              { value: "month", label: "Monthly" },
            ]}
          />
        </div>
      </div>

      <div className="mt-8">
        {error && !data ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data ? (
          <div className="grid gap-4 md:grid-cols-2" aria-busy="true" aria-label="Loading circles">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-60 rounded-3xl" />)}
          </div>
        ) : shown.length === 0 ? (
          <EmptyState
            title={filtered ? "No circles match these filters" : status === "Open" ? "No open circles right now" : "Nothing here yet"}
            action={
              filtered ? (
                <button className="text-sm font-medium underline underline-offset-4" onClick={() => (setSize("any"), setPeriod("any"))}>
                  Clear filters
                </button>
              ) : (
                <LinkButton href="/create">Start a circle</LinkButton>
              )
            }
          >
            {filtered ? "Try another amount or round length." : "Start one and share the link with the people you already save with."}
          </EmptyState>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {shown.map((c) => (
              <li key={c.id}>
                <CircleCard c={c} me={me} />
              </li>
            ))}
          </ul>
        )}
        {loading && data && <p className="sr-only" aria-live="polite">Refreshing</p>}
      </div>
    </div>
  );
}
