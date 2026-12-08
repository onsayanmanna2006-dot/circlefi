"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CircleRing, Countdown, PotProgress, ShareButton, StatusChip, TxLink, TxProgress, terms } from "@/components/circle-parts";
import { Avatar } from "@/components/brand";
import { LeaveCircle } from "@/components/leave-circle";
import { Check, Shield } from "@/components/icons";
import { useCurrency, useWallet } from "@/components/providers";
import { Button, EmptyState, ErrorState, LinkButton, Skeleton } from "@/components/ui";
import { circlefi, deadlinePassed, isMember, nextAction, receiver, type Action } from "@/lib/circlefi";
import { accountUrl, MOCK } from "@/lib/config";
import { formatLocal } from "@/lib/fx";
import { formatUnits, periodNoun, relativeDate, shortAddr, shortDate, toNumber } from "@/lib/format";
import { useCircle, useNow, usePayouts, useTx } from "@/lib/hooks";
import { circleName, displayName } from "@/lib/names";
import type { Circle } from "@/lib/types";

export default function CirclePage() {
  const { id } = useParams<{ id: string }>();
  const num = Number(id);
  const { data: c, error, loading, reload } = useCircle(num);
  const { address: me } = useWallet();

  if (!Number.isInteger(num) || num < 1)
    return <Shell><EmptyState title="That is not a circle link" action={<LinkButton href="/circles">Explore circles</LinkButton>}>Circle links look like /circle/7.</EmptyState></Shell>;
  if (error && !c)
    return (
      <Shell>
        {/does not exist/.test(error) ? (
          <EmptyState title={`Circle #${num} doesn’t exist`} action={<LinkButton href="/circles">Explore open circles</LinkButton>}>
            The link may be mistyped, or the circle was created on another network.
          </EmptyState>
        ) : (
          <ErrorState message={error} onRetry={reload} />
        )}
      </Shell>
    );
  if (!c || (loading && !c)) return <Shell><DashboardSkeleton /></Shell>;

  return (
    <Shell>
      <header className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="display text-5xl sm:text-6xl">{circleName(c.id)}</h1>
            <StatusChip status={c.status} />
          </div>
          <p className="mt-3 text-paper-2">{terms(c)}</p>
        </div>
        <ShareButton id={c.id} />
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.25fr_1fr] lg:gap-10">
        <section aria-label="Members" className="surface relative rounded-[28px] px-2 py-6 sm:px-8 sm:py-10">
          <div aria-hidden className="pointer-events-none absolute inset-0 rounded-[28px]" style={{ background: "radial-gradient(60% 50% at 50% 42%, rgb(233 180 76 / 0.07), transparent)" }} />
          <CircleRing c={c} me={me} />
          {c.status === "Active" && <Legend />}
        </section>
        <aside className="flex flex-col gap-4">
          <ActionPanel c={c} me={me} />
          <YourPosition c={c} me={me} />
        </aside>
      </div>

      <div className="mt-12 grid gap-10 lg:grid-cols-[1.25fr_1fr] lg:gap-10">
        <Members c={c} me={me} />
        <Timeline c={c} me={me} />
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-6xl px-5 pb-8 pt-8 sm:px-8 sm:pt-12">
      <Link href="/circles" className="text-sm text-paper-2 hover:text-paper">← All circles</Link>
      <div className="mt-6">{children}</div>
    </div>
  );
}

function Legend() {
  const item = (color: string, label: string, dashed = false) => (
    <li className="flex items-center gap-2">
      <span className="h-3 w-3 rounded-full border-2" style={{ borderColor: color, borderStyle: dashed ? "dashed" : "solid" }} />
      {label}
    </li>
  );
  return (
    <ul className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs text-paper-2">
      {item("var(--color-gold)", "Receives this round")}
      {item("var(--color-verdigris)", "Paid")}
      {item("var(--color-paper-3)", "Not paid yet", true)}
      {item("var(--color-coral)", "Missed a round, collateral used")}
    </ul>
  );
}

function ActionPanel({ c, me }: { c: Circle; me: string | null }) {
  const now = useNow(1000);
  const { connect, connecting } = useWallet();
  const { currency, quote } = useCurrency();
  const tx = useTx<unknown>();
  const action = nextAction(c, me, now);
  const rcv = receiver(c);

  const run = (a: Action) => {
    if (!me) return;
    if (a.kind === "join") void tx.run((on) => circlefi.join(c.id, me, on));
    if (a.kind === "pay") void tx.run((on) => circlefi.contribute(c.id, me, on));
    if (a.kind === "payout") void tx.run((on) => circlefi.payout(c.id, me, on));
    if (a.kind === "withdraw") void tx.run((on) => circlefi.withdraw(c.id, me, on));
  };

  const amountLocal = formatLocal(toNumber(c.amount), currency, quote);
  const copy: Record<Action["kind"], { label: string; help: string; enabled: boolean }> = {
    connect: { label: MOCK ? "Use demo wallet" : "Connect Freighter", help: "Connect a wallet to join, pay or trigger the payout.", enabled: true },
    join: {
      label: `Join and lock ${formatUnits(c.collateral)} USDC`,
      help: `You’ll pay ${formatUnits(c.amount)} USDC (≈ ${amountLocal}) each ${periodNoun(c.period)} and receive the full pot in round ${c.members.length + 1}. Your collateral comes back at the end, less any round you miss.`,
      enabled: true,
    },
    full: { label: "All seats are taken", help: "This circle will start as soon as the contract activates it.", enabled: false },
    "waiting-members": {
      label: `Waiting for ${c.size - c.members.length} more ${c.size - c.members.length === 1 ? "member" : "members"}`,
      help: "Round one starts automatically when the last seat is filled. Share the invite link to fill it faster.",
      enabled: false,
    },
    pay: {
      label: `Pay ${formatUnits(c.amount)} USDC for round ${c.round + 1}`,
      help: `≈ ${amountLocal}. This round’s pot goes to ${rcv ? displayName(rcv, me) : "the next member"}.`,
      enabled: true,
    },
    "paid-waiting": isMember(c, me)
      ? { label: `You’ve paid round ${c.round + 1}`, help: "The payout opens when everyone has paid or the deadline passes.", enabled: false }
      : { label: "Members are paying this round", help: "Only members pay in. Anyone can trigger the payout once it opens.", enabled: false },
    payout: {
      label: `Pay out ${rcv ? `to ${displayName(rcv, me)}` : "this round"}`,
      help: deadlinePassed(c, now)
        ? "The deadline passed. Anyone can trigger the payout; unpaid members are covered from their collateral."
        : "Everyone has paid. Anyone can trigger the payout now.",
      enabled: true,
    },
    withdraw: {
      label: `Withdraw ${action.kind === "withdraw" ? formatUnits(action.amount) : ""} USDC collateral`,
      help: "Every round is paid out. Take back what is left of your collateral.",
      enabled: true,
    },
    done: {
      label: "Circle complete",
      help: isMember(c, me) ? "Every pot is paid and your collateral is withdrawn." : "Every round of this circle has been paid out.",
      enabled: false,
    },
  };
  const a = copy[action.kind];
  const busy = tx.pending;

  return (
    <div className="surface-hi rounded-[28px] p-6 sm:p-7">
      {c.status === "Active" && (
        <>
          <p className="text-sm text-paper-2">Round {c.round + 1} {deadlinePassed(c, now) ? "deadline" : "closes in"}</p>
          <div className="mt-3">
            <Countdown deadline={c.deadline} now={now} />
          </div>
          <div className="mt-7">
            <PotProgress c={c} me={me} />
          </div>
        </>
      )}
      {c.status === "Open" && (
        <>
          <p className="text-sm text-paper-2">Seats</p>
          <p className="display tnum mt-2 text-6xl">
            {c.members.length}<span className="text-paper-3"> / {c.size}</span>
          </p>
          <p className="mt-2 text-sm text-paper-2">The circle starts when every seat is taken.</p>
        </>
      )}
      {c.status === "Done" && (
        <>
          <p className="text-sm text-paper-2">Paid out in total</p>
          <p className="display tnum mt-2 text-6xl text-gold-2">{formatUnits(c.amount * BigInt(c.size) * BigInt(c.size))}</p>
          <p className="mt-2 text-sm text-paper-2">USDC across {c.size} rounds</p>
        </>
      )}

      <div className="mt-7 border-t border-line pt-6">
        {tx.status === "confirmed" ? (
          <motion.div
            className="flex items-center gap-2 text-verdigris"
            initial={{ opacity: 0, scale: 0.94, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          >
            <Check /> <span className="font-medium">Done. The circle is updated.</span>
          </motion.div>
        ) : (
          <Button
            size="lg"
            className="w-full"
            disabled={!a.enabled || busy || connecting}
            onClick={() => (action.kind === "connect" ? void connect() : run(action))}
          >
            {busy ? (tx.status === "signing" ? "Waiting for approval…" : "Submitting…") : a.label}
          </Button>
        )}
        {tx.status === "idle" && <p className="mt-3 text-sm leading-relaxed text-paper-2">{a.help}</p>}
        <TxProgress status={tx.status} hash={tx.hash} error={tx.error} onRetry={() => (tx.reset(), run(action))} />
        {tx.status === "confirmed" && (
          <button onClick={tx.reset} className="mt-4 text-sm text-paper-2 underline underline-offset-4 hover:text-paper">
            Close
          </button>
        )}
        {me && !busy && <LeaveCircle c={c} me={me} />}
      </div>
    </div>
  );
}

function YourPosition({ c, me }: { c: Circle; me: string | null }) {
  if (!me || !isMember(c, me)) return null;
  const seat = c.members.indexOf(me);
  const left = c.locked[me] ?? 0n;
  const turn =
    c.status === "Done" || seat < c.round
      ? "You already received your pot"
      : c.status === "Active" && seat === c.round
        ? "Your turn: you receive this round’s pot"
        : c.status === "Active"
          ? `Your turn: round ${seat + 1}, ${relativeDate(c.deadline + (seat - c.round) * c.period)}`
          : `Your turn: round ${seat + 1}`;
  return (
    <div className="surface flex items-start gap-4 rounded-[28px] p-6">
      <Shield className="mt-0.5 shrink-0 text-gold" width={22} height={22} />
      <div className="text-sm">
        <p className="font-medium text-paper">{turn}</p>
        <p className="mt-1 text-paper-2">
          <span className="tnum">{formatUnits(left)}</span> of {formatUnits(c.collateral)} USDC collateral locked
          {c.defaulted.includes(me) ? ". Part of it covered a missed round." : "."}
        </p>
      </div>
    </div>
  );
}

function Members({ c, me }: { c: Circle; me: string | null }) {
  return (
    <section>
      <h2 className="display text-3xl">Members</h2>
      <p className="mt-1 text-sm text-paper-2">In payout order. Seat 1 receives round 1.</p>
      <ul className="mt-5 divide-y divide-line border-y border-line">
        {c.members.map((m, i) => {
          const status =
            c.status === "Active"
              ? i === c.round
                ? { t: "Receives this round", cls: "text-gold" }
                : c.paid.includes(m)
                  ? { t: "Paid", cls: "text-verdigris" }
                  : { t: "Not paid yet", cls: "text-paper-3" }
              : c.status === "Done"
                ? { t: "Received", cls: "text-paper-2" }
                : { t: "Joined", cls: "text-paper-2" };
          const paidToo = c.status === "Active" && i === c.round && c.paid.includes(m);
          return (
            <li key={m} className="flex items-center gap-3 py-3.5">
              <span className="tnum w-5 text-right text-sm text-paper-3">{i + 1}</span>
              <Avatar address={m} me={me} size={34} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {displayName(m, me)}
                  {!MOCK || m === me ? null : <span className="ml-2 text-xs font-normal text-paper-3 tnum">{shortAddr(m)}</span>}
                </p>
                <p className="text-xs text-paper-3">
                  <span className="tnum">{formatUnits(c.locked[m] ?? 0n)}</span> USDC collateral
                  {c.defaulted.includes(m) && <span className="text-coral"> · missed a round, collateral used</span>}
                </p>
              </div>
              <span className={`text-right text-sm ${status.cls}`}>
                {status.t}
                {paidToo && <span className="block text-xs text-verdigris">and paid</span>}
              </span>
            </li>
          );
        })}
        {Array.from({ length: c.size - c.members.length }, (_, k) => (
          <li key={`open-${k}`} className="flex items-center gap-3 py-3.5 text-paper-3">
            <span className="tnum w-5 text-right text-sm">{c.members.length + k + 1}</span>
            <span className="h-[34px] w-[34px] rounded-full border border-dashed border-paper-3" />
            <span className="text-sm">Open seat</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Timeline({ c, me }: { c: Circle; me: string | null }) {
  const { data, loading, error, reload } = usePayouts(c);
  return (
    <section>
      <h2 className="display text-3xl">Payouts</h2>
      <p className="mt-1 text-sm text-paper-2">Every pot paid so far, newest first.</p>
      {error ? (
        <div className="mt-5"><ErrorState message={error} onRetry={reload} /></div>
      ) : !data && loading ? (
        <div className="mt-5 space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-14" />)}</div>
      ) : !data?.length ? (
        <p className="mt-5 rounded-2xl border border-dashed border-line-2 p-6 text-sm text-paper-2">
          {c.status === "Open" ? "No rounds yet. The first payout happens one period after the last seat fills." : "The first pot hasn’t been paid out yet."}
        </p>
      ) : (
        <ol className="relative mt-5 space-y-0 border-l border-line pl-6">
          {data.map((p) => (
            <li key={p.round} className="relative pb-6 last:pb-0">
              <span className="absolute -left-[31px] top-1.5 h-2.5 w-2.5 rounded-full bg-gold ring-4 ring-ink" />
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="text-sm">
                  <span className="text-paper-3">Round {p.round + 1}</span>
                  <span className="mx-2 text-line-2">·</span>
                  {MOCK || p.winner === me ? (
                    <span className="font-medium">{displayName(p.winner, me)}</span>
                  ) : (
                    <a className="font-medium hover:underline" href={accountUrl(p.winner)} target="_blank" rel="noreferrer">{displayName(p.winner, me)}</a>
                  )}
                </p>
                <p className="display tnum text-2xl text-gold-2">{formatUnits(p.amount)} <span className="font-sans text-xs text-paper-2">USDC</span></p>
              </div>
              <div className="mt-1 flex items-center gap-3 text-xs text-paper-3">
                {p.at && <span>{shortDate(p.at)}</span>}
                <TxLink hash={p.txHash} />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading circle">
      <Skeleton className="h-14 w-64" />
      <Skeleton className="mt-4 h-5 w-96 max-w-full" />
      <div className="mt-8 grid gap-8 lg:grid-cols-[1.25fr_1fr]">
        <div className="surface flex aspect-square w-full items-center justify-center rounded-[28px]">
          <RingLoader />
        </div>
        <Skeleton className="h-96 rounded-[28px]" />
      </div>
    </div>
  );
}

/** Loading state: empty seats lighting up in turn around the table. */
function RingLoader() {
  return (
    <div role="status" className="flex w-1/2 justify-center">
    <span className="sr-only">Loading circle</span>
    <svg viewBox="0 0 200 200" className="w-full" aria-hidden>
      <circle cx="100" cy="100" r="70" fill="none" stroke="var(--color-line-2)" strokeDasharray="1 6" strokeLinecap="round" />
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        return (
          <circle
            key={i}
            className="seat-pulse"
            cx={100 + 70 * Math.cos(a)}
            cy={100 + 70 * Math.sin(a)}
            r="11"
            fill="var(--color-ink-3)"
            stroke="var(--color-gold)"
            strokeWidth="1.5"
            strokeOpacity="0.5"
            style={{ animationDelay: `${i * 0.3}s` }}
          />
        );
      })}
      <circle cx="100" cy="100" r="14" fill="var(--color-gold)" opacity=".5" />
    </svg>
    </div>
  );
}
