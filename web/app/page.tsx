"use client";

import { useEffect, useState } from "react";
import { Tilt } from "@/components/depth";
import { HeroRing } from "@/components/hero-ring";
import { ArrowRight, ArrowUpRight } from "@/components/icons";
import { useT } from "@/components/providers";
import { LinkButton } from "@/components/ui";
import { contractUrl, GITHUB, NETWORK } from "@/lib/config";
import { fallbackQuote, formatLocal, quote, type Currency } from "@/lib/fx";
import type { Key } from "@/lib/i18n";

export default function Landing() {
  return (
    <>
      <Hero />
      <Cultures />
      <HowItWorks />
      <FairCollateral />
      <PayoutModes />
      <WhyStellar />
      <TrustStrip />
      <Closing />
    </>
  );
}

function Hero() {
  const { t } = useT();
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
            {t("hero.l1")}
            <br />
            {t("hero.l2")}
            <br />
            <span className="italic text-gold">{t("hero.l3")}</span>
          </h1>
          <p className="hero-rise mt-7 [animation-delay:80ms] max-w-[34rem] text-lg leading-relaxed text-paper-2">
            {t("hero.body")}
          </p>
          <div className="hero-rise mt-9 [animation-delay:160ms] flex flex-wrap items-center gap-3">
            <LinkButton href="/create" size="lg">
              {t("hero.cta")} <ArrowRight />
            </LinkButton>
            <LinkButton href="/demo" size="lg" variant="secondary">
              {t("hero.demo")}
            </LinkButton>
            <LinkButton href="/circles" size="lg" variant="ghost">
              {t("hero.explore")}
            </LinkButton>
          </div>
        </div>
        <figure
          className="hero-settle relative -mx-2 sm:mx-0"
        >
          <HeroRing />
          <figcaption className="mt-2 text-center text-xs text-paper-3">
            {t("hero.caption")}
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

const CULTURES: { name: string; alt: string; n: 1 | 2 | 3; currency: Currency }[] = [
  { name: "Tanda", alt: "pandero · cundina", n: 1, currency: "CLP" },
  { name: "Altın günü", alt: "gold day", n: 2, currency: "TRY" },
  { name: "Chit fund", alt: "committee", n: 3, currency: "INR" },
];

function Cultures() {
  const { t } = useT();
  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-24 sm:px-8 lg:py-32">
        <div className="max-w-2xl">
          <h2 className="display text-[clamp(2.4rem,5vw,4rem)]">{t("cult.title")}</h2>
          <p className="mt-5 text-lg text-paper-2">{t("cult.body")}</p>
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
  const { t } = useT();
  const local = useLocal(c.currency, 100);
  const k = (f: string) => t(`c${c.n}.${f}` as Key);
  return (
    <Tilt max={5} className="h-full" innerClassName="surface flex flex-col rounded-3xl p-7">
      <article className="flex h-full flex-col">
      <p className="text-sm text-paper-3">{k("where")}</p>
      <div style={{ transform: "translateZ(28px)" }}>
        <h3 className="display mt-3 text-5xl">{c.name}</h3>
        <p className="mt-1 font-display text-xl italic text-paper-2">{c.alt}</p>
      </div>
      <p className="mt-6 leading-relaxed text-paper-2">{k("scene")}</p>
      <dl className="mt-7 space-y-4 border-t border-line pt-6 text-[15px] leading-relaxed">
        <div>
          <dt className="text-xs font-medium text-paper-3">{t("cult.until")}</dt>
          <dd className="mt-1 text-paper-2">{k("before")}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-gold">{t("cult.with")}</dt>
          <dd className="mt-1 text-paper">{k("after")}</dd>
        </div>
      </dl>
      <p className="mt-auto pt-8 text-sm text-paper-3">
        {t("cult.per")} <span className="text-paper-2">≈ <span className="tnum">{local}</span></span>
      </p>
      </article>
    </Tilt>
  );
}

const STEPS = [1, 2, 3] as const;

function HowItWorks() {
  const { t } = useT();
  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-24 sm:px-8 lg:py-32">
        <h2 className="display max-w-xl text-[clamp(2.4rem,5vw,4rem)]">{t("how.title")}</h2>
        <ol className="mt-14 grid gap-12 md:grid-cols-3 md:gap-8">
          {STEPS.map((n, i) => (
            <li key={n} className="relative">
              <div className="flex items-center gap-4">
                <Coin n={i + 1} />
                {i < STEPS.length - 1 && <span aria-hidden className="hidden h-px flex-1 bg-gradient-to-r from-gold/40 to-transparent md:block" />}
              </div>
              <h3 className="mt-6 text-xl font-medium">{t(`how${n}.t` as Key)}</h3>
              <p className="mt-3 max-w-sm leading-relaxed text-paper-2">{t(`how${n}.b` as Key)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const FACTS = [
  { n: 1, big: "< $0.01" },
  { n: 2, big: "~5 s" },
  { n: 3, big: "USDC" },
] as const;

function WhyStellar() {
  const { t } = useT();
  return (
    <section className="border-y border-line bg-[linear-gradient(180deg,rgb(255_240_210/0.03),transparent_60%),var(--color-ink-2)] shadow-[inset_0_1px_0_rgb(255_240_210/0.04),inset_0_-30px_60px_-40px_rgb(0_0_0/0.8)]">
      <div className="mx-auto max-w-6xl px-5 py-16 sm:px-8">
        <h2 className="text-sm font-medium text-paper-2">{t("why.title")}</h2>
        <div className="mt-8 grid divide-y divide-line md:grid-cols-3 md:divide-x md:divide-y-0">
          {FACTS.map((f) => (
            <div key={f.n} className="py-6 first:pt-0 last:pb-0 md:px-8 md:py-0 md:first:pl-0 md:last:pr-0">
              <p className="flex items-baseline gap-3">
                <span className="display text-5xl text-gold-2">{f.big}</span>
                <span className="text-sm text-paper-2">{t(`why${f.n}.label` as Key)}</span>
              </p>
              <p className="mt-3 max-w-xs leading-relaxed text-paper-2">{t(`why${f.n}.body` as Key)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Closing() {
  const { t } = useT();
  return (
    <section className="relative overflow-hidden">
      <Orbit />
      <div className="relative mx-auto max-w-6xl px-5 pt-28 text-center sm:px-8 lg:pt-36">
        <h2 className="display mx-auto max-w-3xl text-[clamp(2.6rem,6vw,4.75rem)]">
          {t("end.l1")} <span className="italic text-gold">{t("end.l2")}</span>
        </h2>
        <p className="mx-auto mt-6 max-w-xl text-lg text-paper-2">
          {t("end.body")}
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <LinkButton href="/create" size="lg">
            {t("end.cta")} <ArrowRight />
          </LinkButton>
          <LinkButton href="/circles" size="lg" variant="secondary">
            {t("end.join")}
          </LinkButton>
        </div>
      </div>
    </section>
  );
}

/** The collateral formula with a worked table, so the rule is visible rather than asserted. */
function FairCollateral() {
  const { t } = useT();
  const N = 6;
  return (
    <section className="border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-24 sm:px-8 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:gap-16 lg:py-32">
        <div>
          <h2 className="display text-[clamp(2.4rem,5vw,4rem)]">{t("fair.title")}</h2>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-paper-2">{t("fair.body")}</p>
          <p className="display tnum mt-8 text-[clamp(1.6rem,4.2vw,2.5rem)] text-gold-2">
            collateral<sub className="text-[0.55em]">k</sub> = amount × (N − k)
          </p>
        </div>
        <div className="surface rounded-3xl p-6 sm:p-7">
          <p className="text-sm text-paper-2">{t("fair.example")}</p>
          <table className="tnum mt-4 w-full text-sm">
            <thead className="text-xs text-paper-3">
              <tr>
                <th scope="col" className="pb-2 text-left font-medium">{t("fair.seat")}</th>
                <th scope="col" className="pb-2 text-right font-medium">100 × (6 − k)</th>
                <th scope="col" className="pb-2 text-right font-medium">{t("fair.locks")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {Array.from({ length: N }, (_, i) => (
                <tr key={i}>
                  <th scope="row" className="py-2.5 text-left font-normal text-paper-2">{i + 1}</th>
                  <td className="py-2.5 text-right text-paper-3">100 × {N - i - 1}</td>
                  <td className="py-2.5 text-right text-lg text-gold-2">{(N - i - 1) * 100}<span className="ml-1 text-xs text-paper-3">USDC</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

function PayoutModes() {
  const { t } = useT();
  return (
    <section className="border-t border-line">
      <div className="mx-auto max-w-6xl px-5 py-24 sm:px-8 lg:py-32">
        <h2 className="display max-w-xl text-[clamp(2.4rem,5vw,4rem)]">{t("modes.title")}</h2>
        <div className="mt-12 grid gap-4 md:grid-cols-3">
          {([1, 2, 3] as const).map((n) => (
            <article key={n} className={`surface flex flex-col rounded-3xl p-7 ${n === 3 ? "border-gold/40" : ""}`}>
              <h3 className="display text-4xl">{t(`m${n}.t` as Key)}</h3>
              <p className="mt-4 leading-relaxed text-paper-2">{t(`m${n}.b` as Key)}</p>
              {n === 3 && <p className="mt-auto pt-6 text-sm font-medium italic text-gold">{t("m3.tag")}</p>}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Evidence, each item a link to the thing it claims. */
function TrustStrip() {
  const { t } = useT();
  const items = [
    { label: t("trust.tests"), href: `${GITHUB}/blob/main/contracts/circle/src/test.rs` },
    { label: t("trust.open"), href: GITHUB },
    { label: t("trust.deployed"), href: contractUrl(NETWORK.contractId) },
  ];
  return (
    <section aria-label="Trust" className="border-b border-line">
      <ul className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-8">
        {items.map((i) => (
          <li key={i.href}>
            <a href={i.href} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-paper-2 transition-colors hover:text-paper">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-verdigris" />
              {i.label}
              <ArrowUpRight width={14} height={14} />
            </a>
          </li>
        ))}
      </ul>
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
