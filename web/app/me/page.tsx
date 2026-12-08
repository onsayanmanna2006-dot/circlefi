"use client";

import Link from "next/link";
import { CircleCard } from "@/components/circle-card";
import { Wallet } from "@/components/icons";
import { useCurrency, useWallet } from "@/components/providers";
import { Button, EmptyState, ErrorState, LinkButton, Skeleton } from "@/components/ui";
import { hasPaid, isMember, receiver } from "@/lib/circlefi";
import { MOCK } from "@/lib/config";
import { formatLocal } from "@/lib/fx";
import { formatUnits, relativeDate, toNumber } from "@/lib/format";
import { circleName } from "@/lib/names";
import { useCircles, useNow } from "@/lib/hooks";

export default function MePage() {
  const { address: me, connect, connecting, error: walletError } = useWallet();
  const { data, error, reload } = useCircles();
  const { currency, quote } = useCurrency();
  const now = useNow(30_000);

  if (!me)
    return (
      <Page>
        <EmptyState
          title="Connect to see your circles"
          action={
            <Button onClick={() => void connect()} disabled={connecting}>
              <Wallet /> {connecting ? "Connecting…" : MOCK ? "Use demo wallet" : "Connect Freighter"}
            </Button>
          }
        >
          {MOCK ? "The demo wallet is already a member of a few circles, so you can try every action." : "CircleFi reads your circles from the contract using your Freighter address. Nothing is signed until you act."}
          {walletError && <span className="mt-3 block text-coral">{walletError}</span>}
        </EmptyState>
      </Page>
    );

  if (error && !data) return <Page><ErrorState message={error} onRetry={reload} /></Page>;
  if (!data)
    return (
      <Page>
        <Skeleton className="h-44 rounded-[28px]" />
        <div className="mt-8 grid gap-4 md:grid-cols-2">{[0, 1].map((i) => <Skeleton key={i} className="h-60 rounded-3xl" />)}</div>
      </Page>
    );

  const mine = data.filter((c) => isMember(c, me));
  const locked = mine.reduce((sum, c) => sum + (c.locked[me] ?? 0n), 0n);
  const due = mine
    .filter((c) => c.status === "Active" && !hasPaid(c, me) && c.deadline * 1000 > now)
    .sort((a, b) => a.deadline - b.deadline);
  const next = due[0];
  const incoming = mine.filter((c) => c.status === "Active" && receiver(c) === me);
  const withdrawable = mine.filter((c) => c.status === "Done" && (c.locked[me] ?? 0n) > 0n);

  return (
    <Page>
      {mine.length === 0 ? (
        <EmptyState title="You’re not in a circle yet" action={<div className="flex gap-3"><LinkButton href="/circles">Explore circles</LinkButton><LinkButton href="/create" variant="secondary">Start one</LinkButton></div>}>
          Join an open circle or start one with the people you already save with.
        </EmptyState>
      ) : (
        <>
          <section aria-label="Summary" className="surface-hi grid overflow-hidden rounded-[28px] md:grid-cols-[1.4fr_1fr_1fr]">
            <div className="border-b border-line p-6 sm:p-8 md:border-b-0 md:border-r">
              <p className="text-sm text-paper-2">Next payment due</p>
              {next ? (
                <>
                  <p className="mt-2 flex items-baseline gap-3">
                    <span className="display tnum text-6xl text-gold-2">{formatUnits(next.amount)}</span>
                    <span className="text-paper-2">USDC</span>
                  </p>
                  <p className="mt-1 text-paper-2">
                    to <Link href={`/circle/${next.id}`} className="text-paper underline underline-offset-4">{circleName(next.id)}</Link>, due {relativeDate(next.deadline)}
                  </p>
                  <LinkButton href={`/circle/${next.id}`} className="mt-5">Pay round {next.round + 1}</LinkButton>
                </>
              ) : (
                <p className="display mt-2 text-4xl">All paid up</p>
              )}
            </div>
            <div className="border-b border-line p-6 sm:p-8 md:border-b-0 md:border-r">
              <p className="text-sm text-paper-2">Collateral locked</p>
              <p className="display tnum mt-2 text-5xl">{formatUnits(locked)}</p>
              <p className="mt-1 text-sm text-paper-2">USDC across {mine.length} {mine.length === 1 ? "circle" : "circles"} · ≈ {formatLocal(toNumber(locked), currency, quote)}</p>
            </div>
            <div className="p-6 sm:p-8">
              <p className="text-sm text-paper-2">Coming to you</p>
              {incoming.length ? (
                <>
                  <p className="display tnum mt-2 text-5xl text-gold-2">{formatUnits(incoming.reduce((s, c) => s + c.amount * BigInt(c.size), 0n))}</p>
                  <p className="mt-1 text-sm text-paper-2">USDC: you receive this round’s pot in {circleName(incoming[0].id)}</p>
                </>
              ) : withdrawable.length ? (
                <>
                  <p className="display tnum mt-2 text-5xl">{formatUnits(withdrawable.reduce((s, c) => s + (c.locked[me] ?? 0n), 0n))}</p>
                  <p className="mt-1 text-sm text-paper-2">USDC collateral ready to withdraw from {circleName(withdrawable[0].id)}</p>
                </>
              ) : (
                <p className="mt-2 text-paper-2">Your pot arrives on your seat’s round.</p>
              )}
            </div>
          </section>

          {due.length > 1 && (
            <p className="mt-4 text-sm text-paper-2">
              Also due: {due.slice(1).map((c) => `${circleName(c.id)} ${relativeDate(c.deadline)}`).join(", ")}.
            </p>
          )}

          <h2 className="display mt-14 text-3xl">Your circles</h2>
          <ul className="mt-5 grid gap-4 md:grid-cols-2">
            {mine.map((c) => (
              <li key={c.id}>
                <CircleCard c={c} me={me} />
              </li>
            ))}
          </ul>
        </>
      )}
    </Page>
  );
}

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-5 pt-10 sm:px-8 sm:pt-14">
      <h1 className="display mb-10 text-[clamp(2.75rem,6vw,4.5rem)]">My circles</h1>
      {children}
    </div>
  );
}
