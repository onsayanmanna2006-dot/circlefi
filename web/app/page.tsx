"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight, ArrowUpRight } from "@/components/icons";
import { numify, PlateHero } from "@/components/plate/hero";
import { fill } from "@/components/plate/sim";
import { useT } from "@/components/providers";
import { LinkButton } from "@/components/ui";
import { contractUrl, GITHUB, NETWORK } from "@/lib/config";
import { fallbackQuote, formatLocal, quote, type Currency } from "@/lib/fx";
import type { Key } from "@/lib/i18n";

export default function Landing() {
  return (
    <>
      <PlateHero />
      <Cultures />
      <HowItWorks />
      <FairCollateral />
      <PayoutModes />
      <WhyStellar />
      <Closing />
    </>
  );
}

/** A full-width band; ink rules between bands do the work cards used to. */
function Band({ children, className = "", label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <section aria-label={label} className={`border-b border-paper ${className}`}>
      <div className="reveal-3d mx-auto max-w-[1240px] px-5 py-20 sm:px-8 lg:py-28">{children}</div>
    </section>
  );
}

const H2 = "display text-[clamp(2.25rem,4.6vw,3.75rem)]";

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

/** Three columns split by hairlines: full width on phones, side by side from md. */
const COLS = "grid divide-y divide-line border-t border-line md:grid-cols-3 md:divide-x md:divide-y-0";
const COL = "flex flex-col py-8 md:px-8 md:first:pl-0 md:last:pr-0";

function Cultures() {
  const { t } = useT();
  return (
    <Band>
      <h2 className={`${H2} max-w-3xl`}>{t("cult.title")}</h2>
      <p className="mt-5 max-w-[70ch] text-paper-2">{t("cult.body")}</p>
      <div className={`mt-12 ${COLS}`}>
        {CULTURES.map((c) => (
          <Culture key={c.name} c={c} />
        ))}
      </div>
    </Band>
  );
}

function Culture({ c }: { c: (typeof CULTURES)[number] }) {
  const { t } = useT();
  const local = useLocal(c.currency, 100);
  const k = (f: string) => t(`c${c.n}.${f}` as Key);
  return (
    <article className={COL}>
      <p className="text-paper-2">{k("where")}</p>
      <h3 className="display mt-2 text-[clamp(2.5rem,4vw,3.25rem)]">{c.name}</h3>
      <p className="mt-1 text-xl italic text-paper-2">{c.alt}</p>
      <dl className="mb-8 mt-7 space-y-4 text-[16px]">
        <div>
          <dt className="text-sm text-paper-3">{t("cult.until")}</dt>
          <dd className="mt-1">{k("before")}</dd>
        </div>
        <div>
          <dt className="text-sm text-gold">{t("cult.with")}</dt>
          <dd className="mt-1 text-gold">{k("after")}</dd>
        </div>
      </dl>
      <p className="mt-auto border-t border-line pt-4 text-sm text-paper-2">
        {numify(t("cult.per"))} ≈ <span className="tnum text-paper">{local}</span>
      </p>
    </article>
  );
}

const STEPS = [1, 2, 3] as const;

function HowItWorks() {
  const { t } = useT();
  return (
    <Band className="bg-ink-2">
      <h2 className={H2}>{t("how.title")}</h2>
      <ol className="mt-14 grid gap-12 md:grid-cols-3 md:gap-0">
        {STEPS.map((n, i) => (
          <li key={n} className="md:pr-10">
            <div className="flex items-center">
              <span className="tnum flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-[1.5px] border-paper bg-ink text-lg">
                {n}
              </span>
              {i < STEPS.length - 1 && <span aria-hidden className="-mr-10 hidden h-px flex-1 bg-paper md:block" />}
            </div>
            <h3 className="display mt-6 text-2xl">{t(`how${n}.t` as Key)}</h3>
            <p className="mt-3 max-w-[70ch] text-paper-2">{numify(t(`how${n}.b` as Key))}</p>
          </li>
        ))}
      </ol>
    </Band>
  );
}

/** The collateral rule, live: drag N and the amount, watch each seat's lock. */
function FairCollateral() {
  const { t } = useT();
  const [n, setN] = useState(6);
  const [amount, setAmount] = useState(100);
  const usd = (v: number) => v.toLocaleString("en-US");
  return (
    <Band>
      <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
        <div>
          <h2 className={H2}>{t("fair.title")}</h2>
          <p className="mt-5 max-w-[70ch] text-paper-2">{numify(t("fair.body"))}</p>
          <p className="tnum mt-8 text-[clamp(1.15rem,2.4vw,1.6rem)]">
            collateral = amount × (<span className="text-coral">N</span> − <span className="text-coral">k</span>)
          </p>
          <div className="mt-8 grid gap-6 sm:grid-cols-2">
            <label className="block">
              <span className="flex items-baseline justify-between gap-3 text-[15px]">
                {t("fair.n")} <output className="tnum">{n}</output>
              </span>
              <input type="range" min={2} max={12} value={n} onChange={(e) => setN(+e.target.value)} className="plate-range mt-2 w-full" />
            </label>
            <label className="block">
              <span className="flex items-baseline justify-between gap-3 text-[15px]">
                {t("fair.amount")} <output className="tnum">{amount} USDC</output>
              </span>
              <input type="range" min={10} max={500} step={10} value={amount} onChange={(e) => setAmount(+e.target.value)} className="plate-range mt-2 w-full" />
            </label>
          </div>
        </div>

        <figure>
          <table className="w-full text-[15px]">
            <thead className="text-sm text-paper-3">
              <tr className="border-b border-paper">
                <th scope="col" className="w-16 pb-2 text-left font-normal">{t("fair.seat")}</th>
                <th scope="col" className="pb-2 text-left font-normal">
                  <span className="sr-only">{t("fair.locks")}</span>
                </th>
                <th scope="col" className="w-28 pb-2 text-right font-normal">{t("fair.locks")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {Array.from({ length: n }, (_, i) => {
                const k = i + 1;
                return (
                  <tr key={k}>
                    <th scope="row" className="tnum py-1.5 text-left font-normal text-paper-2">{k}</th>
                    <td className="py-1.5 pr-4">
                      <span className="block h-2 bg-coral transition-[width] duration-300" style={{ width: `${((n - k) / (n - 1)) * 100}%` }} />
                    </td>
                    <td className="tnum py-1.5 text-right">{usd(amount * (n - k))}</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-paper">
                <th scope="row" colSpan={2} className="pt-3 text-left font-semibold">{t("fair.total")}</th>
                <td className="tnum pt-3 text-right text-coral">{usd((amount * n * (n - 1)) / 2)}</td>
              </tr>
            </tfoot>
          </table>
          <figcaption className="mt-4 max-w-[70ch] text-[15px] italic text-paper-2">
            {fill(t("fig"), { n: 2 })} {t("fair.fig")}
          </figcaption>
        </figure>
      </div>
    </Band>
  );
}

/** Which of five seats takes the pot in each mode: a tiny plate of its own. */
const GLYPH = { 1: 0, 2: 3, 3: 1 } as const;

function PayoutModes() {
  const { t } = useT();
  return (
    <Band>
      <h2 className={H2}>{t("modes.title")}</h2>
      <div className={`mt-12 ${COLS}`}>
        {([1, 2, 3] as const).map((n) => (
          <article key={n} className={COL}>
            <span aria-hidden className="flex gap-2">
              {Array.from({ length: 5 }, (_, i) => (
                <span key={i} className={`h-3.5 w-3.5 rounded-full border-[1.5px] ${i === GLYPH[n] ? "border-gold bg-gold" : "border-paper"}`} />
              ))}
            </span>
            <h3 className="display mt-6 text-[clamp(2rem,3vw,2.5rem)]">{t(`m${n}.t` as Key)}</h3>
            <p className="mt-3 max-w-[70ch] text-paper-2">{t(`m${n}.b` as Key)}</p>
            {n === 3 && <p className="mt-4 italic text-gold">{t("m3.tag")}</p>}
          </article>
        ))}
      </div>
    </Band>
  );
}

const FACTS = [
  { n: 1, big: "<$0.01" },
  { n: 2, big: "~5 s" },
  { n: 3, big: "USDC" },
] as const;

function WhyStellar() {
  const { t } = useT();
  const trust = [
    { label: t("trust.tests"), href: `${GITHUB}/blob/main/contracts/circle/src/test.rs` },
    { label: t("trust.open"), href: GITHUB },
    { label: t("trust.deployed"), href: contractUrl(NETWORK.contractId) },
  ];
  return (
    <Band className="bg-band text-white">
      <h2 className={H2}>{t("why.title")}</h2>
      <div className="mt-12 grid divide-y divide-white/35 border-t border-white md:grid-cols-3 md:divide-x md:divide-y-0">
        {FACTS.map((f) => (
          <div key={f.n} className="py-8 md:px-8 md:first:pl-0 md:last:pr-0">
            <p className="tnum text-[clamp(3rem,6vw,5rem)] leading-none">{f.big}</p>
            <p className="mt-3 font-semibold">{t(`why${f.n}.label` as Key)}</p>
            <p className="mt-2 max-w-[40ch] text-white/85">{numify(t(`why${f.n}.body` as Key))}</p>
          </div>
        ))}
      </div>
      <ul className="mt-4 flex flex-col gap-3 border-t border-white pt-6 sm:flex-row sm:flex-wrap sm:gap-x-10">
        {trust.map((i) => (
          <li key={i.href}>
            <a href={i.href} target="_blank" rel="noreferrer" className="inline-flex min-h-[44px] items-center gap-2 underline decoration-white/50 hover:decoration-white">
              {numify(i.label)}
              <ArrowUpRight width={14} height={14} />
            </a>
          </li>
        ))}
      </ul>
    </Band>
  );
}

function Closing() {
  const { t } = useT();
  return (
    <section>
      <div className="mx-auto max-w-[1240px] px-5 pt-24 text-center sm:px-8 lg:pt-32">
        <h2 className={`${H2} mx-auto max-w-3xl`}>
          {t("end.l1")} <span className="italic text-gold">{t("end.l2")}</span>
        </h2>
        <p className="mx-auto mt-6 max-w-[60ch] text-paper-2">{t("end.body")}</p>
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
