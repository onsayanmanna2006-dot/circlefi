"use client";

import { useEffect, useState } from "react";
import { Tilt } from "@/components/depth";
import { HeroRing } from "@/components/hero-ring";
import { ArrowRight } from "@/components/icons";
import { LinkButton } from "@/components/ui";
import { fallbackQuote, formatLocal, quote, type Currency } from "@/lib/fx";

export default function Landing() {
  return (
    <>
      <Hero />
      <Cultures />
      <HowItWorks />
      <WhyStellar />
      <Closing />
    </>
  );
}

function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -right-40 top-10 h-[720px] w-[720px] rounded-full opacity-60 blur-3xl"
        style={{ background: "radial-gradient(closest-side, rgb(233 180 76 / 0.16), transparent)" }}
      />
      <div className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-20 pt-12 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:gap-4 lg:pb-28 lg:pt-20">
        <div className="relative z-10">
          <h1 className="hero-rise display text-[clamp(3rem,7.4vw,5.4rem)] lg:text-[clamp(3rem,5.6vw,5.4rem)]">
            One savings habit.
            <br />
            Three cultures.
            <br />
            <span className="italic text-gold">One contract.</span>
          </h1>
          <p className="hero-rise mt-7 [animation-delay:80ms] max-w-[34rem] text-lg leading-relaxed text-paper-2">
            CircleFi is a rotating savings circle on Stellar. Everyone puts in the same amount each round, one member takes
            the whole pot, and the collateral everyone locks up front pays for anyone who skips.
          </p>
          <div className="hero-rise mt-9 [animation-delay:160ms] flex flex-wrap items-center gap-3">
            <LinkButton href="/create" size="lg">
              Start a circle <ArrowRight />
            </LinkButton>
            <LinkButton href="/circles" size="lg" variant="secondary">
              Explore open circles
            </LinkButton>
          </div>
        </div>
        <figure
          className="hero-settle relative -mx-2 sm:mx-0"
        >
          <HeroRing />
          <figcaption className="mt-2 text-center text-xs text-paper-3">
            Illustration: six members, 100 USDC a week. Diego skips round 3 and his collateral pays.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

function useLocal(code: Currency, usd: number) {
  const [text, setText] = useState(() => formatLocal(usd, code, fallbackQuote(code)));
  useEffect(() => void quote(code).then((q) => setText(formatLocal(usd, code, q))), [code, usd]);
  return text;
}

const CULTURES: {
  name: string; alt: string; where: string; currency: Currency; scene: string; before: string; after: string;
}[] = [
  {
    name: "Tanda",
    alt: "pandero · cundina",
    where: "Latin America",
    currency: "CLP",
    scene: "Ten friends, ten months. Each month one of them takes home everything the group put in.",
    before: "One organiser holds the cash, and everyone hopes they don’t disappear with it.",
    after: "The contract holds the pot. There is no organiser to disappear.",
  },
  {
    name: "Altın günü",
    alt: "gold day",
    where: "Türkiye",
    currency: "TRY",
    scene: "Friends meet once a month; each brings gold for the host, and the host changes every time.",
    before: "Whoever hosts early can quietly stop bringing gold, and the group has no recourse.",
    after: "Collateral is locked before round one, so a skipped round is still paid.",
  },
  {
    name: "Chit fund",
    alt: "committee",
    where: "India",
    currency: "INR",
    scene: "Office committees and neighbourhood chits: a fixed amount every month, one member draws the pot.",
    before: "Informal chits have no enforcement; registered ones charge heavy fees.",
    after: "Rules run on-chain and each payment costs less than a cent.",
  },
];

function Cultures() {
  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-24 sm:px-8 lg:py-32">
        <div className="max-w-2xl">
          <h2 className="display text-[clamp(2.4rem,5vw,4rem)]">You already know how this works.</h2>
          <p className="mt-5 text-lg text-paper-2">
            Hundreds of millions of people save this way without a bank. The habit has a different name in every
            country. The mechanism is identical, so one contract can serve all of them.
          </p>
        </div>
        <div className="mt-14 grid gap-4 md:grid-cols-3">
          {CULTURES.map((c) => (
            <CultureCard key={c.name} c={c} />
          ))}
        </div>
      </div>
    </section>
  );
}

function CultureCard({ c }: { c: (typeof CULTURES)[number] }) {
  const local = useLocal(c.currency, 100);
  return (
    <Tilt max={5} className="h-full" innerClassName="surface flex flex-col rounded-3xl p-7">
      <article className="flex h-full flex-col">
      <p className="text-sm text-paper-3">{c.where}</p>
      <div style={{ transform: "translateZ(28px)" }}>
        <h3 className="display mt-3 text-5xl">{c.name}</h3>
        <p className="mt-1 font-display text-xl italic text-paper-2">{c.alt}</p>
      </div>
      <p className="mt-6 leading-relaxed text-paper-2">{c.scene}</p>
      <dl className="mt-7 space-y-4 border-t border-line pt-6 text-[15px] leading-relaxed">
        <div>
          <dt className="text-xs font-medium text-paper-3">Until now</dt>
          <dd className="mt-1 text-paper-2">{c.before}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-gold">With CircleFi</dt>
          <dd className="mt-1 text-paper">{c.after}</dd>
        </div>
      </dl>
      <p className="mt-auto pt-8 text-sm text-paper-3">
        100 USDC a round <span className="text-paper-2">≈ <span className="tnum">{local}</span></span>
      </p>
      </article>
    </Tilt>
  );
}

const STEPS = [
  {
    title: "Set the terms, fill the seats",
    body: "Choose the amount, 2 to 12 members and weekly or monthly rounds. Each member locks collateral when they join; the last seat starts round one.",
  },
  {
    title: "Pay in, one member takes the pot",
    body: "Everyone pays before the round’s deadline. Then anyone can trigger the payout, and the whole pot goes to that round’s member, in join order.",
  },
  {
    title: "Collateral keeps it fair",
    body: "If someone skips, their collateral covers the payment and the pot is still paid. When the last round is done, everyone withdraws what is left of theirs.",
  },
];

function HowItWorks() {
  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-24 sm:px-8 lg:py-32">
        <h2 className="display max-w-xl text-[clamp(2.4rem,5vw,4rem)]">How a circle runs</h2>
        <ol className="mt-14 grid gap-12 md:grid-cols-3 md:gap-8">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative">
              <div className="flex items-center gap-4">
                <Coin n={i + 1} />
                {i < STEPS.length - 1 && <span aria-hidden className="hidden h-px flex-1 bg-gradient-to-r from-gold/40 to-transparent md:block" />}
              </div>
              <h3 className="mt-6 text-xl font-medium">{s.title}</h3>
              <p className="mt-3 max-w-sm leading-relaxed text-paper-2">{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const FACTS = [
  { big: "< $0.01", label: "per payment", body: "Network fees stay below a cent, so a 20 USDC circle still makes sense." },
  { big: "~5 s", label: "to final", body: "Payments and payouts settle in about five seconds. No waiting for confirmations." },
  { big: "USDC", label: "not a volatile coin", body: "Members save in digital dollars, and the pot is worth what everyone put in." },
];

function WhyStellar() {
  return (
    <section className="border-y border-line bg-[linear-gradient(180deg,rgb(255_240_210/0.03),transparent_60%),var(--color-ink-2)] shadow-[inset_0_1px_0_rgb(255_240_210/0.04),inset_0_-30px_60px_-40px_rgb(0_0_0/0.8)]">
      <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
        <h2 className="text-sm font-medium text-paper-2">Why it runs on Stellar</h2>
        <div className="mt-8 grid divide-y divide-line md:grid-cols-3 md:divide-x md:divide-y-0">
          {FACTS.map((f) => (
            <div key={f.big} className="py-6 first:pt-0 last:pb-0 md:px-8 md:py-0 md:first:pl-0 md:last:pr-0">
              <p className="flex items-baseline gap-3">
                <span className="display text-5xl text-gold-2">{f.big}</span>
                <span className="text-sm text-paper-2">{f.label}</span>
              </p>
              <p className="mt-3 max-w-xs leading-relaxed text-paper-2">{f.body}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Closing() {
  return (
    <section className="relative overflow-hidden">
      <Orbit />
      <div className="relative mx-auto max-w-6xl px-5 pt-28 text-center sm:px-8 lg:pt-36">
        <h2 className="display mx-auto max-w-3xl text-[clamp(2.6rem,6vw,4.75rem)]">
          Bring your circle. <span className="italic text-gold">The contract keeps the turns.</span>
        </h2>
        <p className="mx-auto mt-6 max-w-xl text-lg text-paper-2">
          Pick an amount, share one link with your people, and every payment, payout and missed round is on the ledger
          for everyone to check.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <LinkButton href="/create" size="lg">
            Start a circle <ArrowRight />
          </LinkButton>
          <LinkButton href="/circles" size="lg" variant="secondary">
            Join one
          </LinkButton>
        </div>
      </div>
    </section>
  );
}

/** Step number struck like a gold coin: the pot's own material. */
function Coin({ n }: { n: number }) {
  return (
    <span
      className="display relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-3xl text-ink"
      style={{
        background: "radial-gradient(circle at 35% 30%, #fff1cc, var(--color-gold-2) 30%, var(--color-gold) 62%, var(--color-gold-deep))",
        boxShadow: "inset 0 -3px 6px rgb(138 100 32 / 0.6), inset 0 2px 2px rgb(255 250 235 / 0.6), 0 10px 20px -8px rgb(0 0 0 / 0.8), 0 0 24px -8px rgb(233 180 76 / 0.5)",
      }}
    >
      <span className="absolute inset-[5px] rounded-full border border-gold-deep/40" aria-hidden />
      {n}
    </span>
  );
}

/** A table seen from the side: an elliptical orbit with the pot travelling round it. */
function Orbit() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-[58%] flex -translate-y-1/2 justify-center" style={{ perspective: 2400 }}>
      <div className="relative aspect-square w-[min(960px,130vw)]" style={{ transform: "rotateX(72deg)", transformStyle: "preserve-3d" }}>
        <div className="absolute inset-0 rounded-full border border-gold/25" />
        <div className="absolute inset-[12%] rounded-full border border-line-2" />
        <div className="orbit absolute inset-0">
          <span
            className="absolute left-1/2 top-0 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ background: "radial-gradient(circle at 35% 30%, #fff3d1, var(--color-gold) 50%, var(--color-gold-deep))", boxShadow: "0 0 30px 6px rgb(233 180 76 / 0.45)" }}
          />
        </div>
      </div>
    </div>
  );
}
