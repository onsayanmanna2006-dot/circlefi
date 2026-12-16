"use client";

import Link from "next/link";
import { useTheme } from "@/components/providers";
import { GITHUB } from "@/lib/config";
import { useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Moon, Sun } from "lucide-react";

const HERO_VIDEO = "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260423_161253_c72b1869-400f-45ed-ac0c-52f68c2ed5bd.mp4";
const MODES_VIDEO = "https://d8j0ntlcm91z4.cloudfront.net/user_38xzZboKViGWJOttwIXH07lWA1P/hf_20260423_183428_ab5e672a-f608-4dcb-b319-f3e040f02e2d.mp4";
type Theme = "dark" | "light";
const THEMES: Record<Theme, Record<string, string>> = {
  light: { "--bg": "#F2F4F1", "--fg": "#1C1D20", "--pill": "#1C1D20", "--pillfg": "#F2F4F1", "--circle": "#FFC928", "--circlefg": "#1C1D20", "--card2": "#1C1D20" },
  dark: { "--bg": "#1C1D20", "--fg": "#F2F4F1", "--pill": "#FFC928", "--pillfg": "#1C1D20", "--circle": "#1C1D20", "--circlefg": "#FFC928", "--card2": "#2A2B30" },
};

const TIGHT = (v: string) => ({ letterSpacing: v });
const INK = "#1C1D20"; // deep graphite
const CLOUD = "#F2F4F1"; // soft cloud white
const SUN = "#FFC928"; // sunshine yellow

/** The reference videos are purple: strip the colour, then dye it sunshine so coins read as gold. */
const MONO = { filter: "grayscale(1) contrast(1.05)" } as const;

type Brand = { name: string; style: React.CSSProperties };
const HERO_BRANDS: Brand[] = [
  { name: "Tanda", style: { fontFamily: "Georgia, serif", fontWeight: 700, letterSpacing: "-0.02em", fontSize: 15 } },
  { name: "Altın günü", style: { fontFamily: "Arial, sans-serif", fontWeight: 900, letterSpacing: "0.08em", fontSize: 13, textTransform: "uppercase" } },
  { name: "Chit fund", style: { fontFamily: "'Trebuchet MS', sans-serif", fontWeight: 600, letterSpacing: "0.01em", fontSize: 15, fontStyle: "italic" } },
  { name: "Pandero", style: { fontFamily: "'Courier New', monospace", fontWeight: 700, letterSpacing: "0.12em", fontSize: 13, textTransform: "uppercase" } },
  { name: "Cundina", style: { fontFamily: "Palatino, 'Book Antiqua', serif", fontWeight: 400, letterSpacing: "-0.01em", fontSize: 16 } },
  { name: "Susu", style: { fontFamily: "Impact, 'Arial Narrow', sans-serif", fontWeight: 400, letterSpacing: "0.04em", fontSize: 14 } },
  { name: "Hui", style: { fontFamily: "Verdana, sans-serif", fontWeight: 700, letterSpacing: "-0.03em", fontSize: 13 } },
];
const TOOLS: Brand[] = [
  { name: "Stellar", style: { fontFamily: "'Times New Roman', serif", fontWeight: 400, letterSpacing: "0.02em", fontSize: 14 } },
  { name: "SOROBAN", style: { fontFamily: "'Arial Black', sans-serif", fontWeight: 900, letterSpacing: "0.08em", fontSize: 16 } },
  { name: "USDC", style: { fontFamily: "Impact, sans-serif", fontWeight: 700, letterSpacing: "0.05em", fontSize: 18 } },
  { name: "Freighter", style: { fontFamily: "Georgia, serif", fontWeight: 600, letterSpacing: "-0.02em", fontSize: 17 } },
  { name: "Rust", style: { fontFamily: "Helvetica, sans-serif", fontWeight: 700, letterSpacing: "-0.01em", fontSize: 15 } },
  { name: "Next.js", style: { fontFamily: "Verdana, sans-serif", fontWeight: 700, letterSpacing: "0.06em", fontSize: 14, textTransform: "uppercase" } },
  { name: "OPEN SOURCE", style: { fontFamily: "'Courier New', monospace", fontWeight: 700, letterSpacing: "0.18em", fontSize: 14 } },
  { name: "Testnet", style: { fontFamily: "Palatino, serif", fontWeight: 500, letterSpacing: "0.03em", fontSize: 15 } },
];

function LogoIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 256 256" fill="currentColor" className={className} aria-hidden>
      <path d="M 128.005 191.173 C 128.448 156.208 156.93 128 192 128 L 192 64 L 128 64 C 128 99.346 99.346 128 64 128 L 64 192 L 128 192 Z M 192 256 L 64 256 C 28.654 256 0 227.346 0 192 L 0 64 L 64 64 L 64 0 L 192 0 C 227.346 0 256 28.654 256 64 L 256 192 L 192 192 Z" />
    </svg>
  );
}

/** `onSun` pins the colours for use on the yellow hero video, where theme colours would vanish. */
function PillButton({ href, children, size = "lg", onSun = false }: { href: string; children: React.ReactNode; size?: "base" | "lg"; onSun?: boolean }) {
  return (
    <Link
      href={href}
      className={`group inline-flex items-center gap-3 rounded-full py-2 pl-8 pr-2 font-medium transition-opacity duration-200 hover:opacity-90 ${onSun ? "bg-[#1C1D20] text-[#F2F4F1]" : "bg-[var(--pill)] text-[var(--pillfg)]"} ${size === "lg" ? "text-base md:text-lg" : "text-base"}`}
    >
      {children}
      <span className={`rounded-full p-2 transition-transform duration-200 group-hover:translate-x-0.5 ${onSun ? "bg-[#FFC928]" : "bg-[var(--circle)]"}`}>
        <ArrowRight className={`h-5 w-5 ${onSun ? "text-[#1C1D20]" : "text-[var(--circlefg)]"}`} />
      </span>
    </Link>
  );
}

export function HaloNav({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const links = [
    { href: "/circles", label: "Explore" },
    { href: "/demo", label: "Demo" },
    { href: "/create", label: "Create" },
    { href: "/me", label: "My circles" },
  ];
  return (
    <nav className="absolute left-0 right-0 top-0 z-20 px-6 py-5 text-[var(--fg)]">
      <div className="flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2" aria-label="CircleFi home">
          <LogoIcon className="h-7 w-7" />
          <span className="text-xl font-medium tracking-tight sm:text-2xl">CircleFi</span>
        </Link>
        <div className="hidden items-center gap-8 md:flex">
          {links.map((l) => (
            <Link key={l.href} href={l.href} className="text-base font-medium text-[var(--fg)]/70 transition-colors duration-200 hover:text-[var(--fg)]">
              {l.label}
            </Link>
          ))}
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onToggle}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--fg)]/20 transition-colors duration-200 hover:bg-[var(--fg)]/10"
          >
            {theme === "dark" ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
          <Link href="/create" className="whitespace-nowrap rounded-full bg-[var(--pill)] px-4 py-2.5 text-sm font-medium text-[var(--pillfg)] transition-opacity duration-200 hover:opacity-90 sm:px-7 sm:text-base">
            Start a circle
          </Link>
        </div>
      </div>
    </nav>
  );
}

function Marquee({ items, track, className, gap, label }: { items: Brand[]; track: string; className: string; gap: string; label?: string }) {
  return (
    <div className={className} title={label}>
      {label && <p className="sr-only">{label}</p>}
      <div className="overflow-hidden [mask-image:linear-gradient(to_right,transparent,#000_10%,#000_90%,transparent)]">
        <div className={track}>
          {[...items, ...items].map((b, i) => (
            <span key={i} aria-hidden={i >= items.length || undefined} className={`${gap} shrink-0 whitespace-nowrap ${i >= items.length ? "marquee-dup" : ""}`} style={b.style}>
              {b.name}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

function Hero({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  return (
    <div className="flex h-screen flex-col overflow-hidden">
      <HaloNav theme={theme} onToggle={onToggle} />
      <section className="flex flex-1 items-end px-6 pb-6 pt-20">
        <div className="relative w-full overflow-hidden rounded-2xl" style={{ height: "calc(100vh - 96px)" }}>
          <video autoPlay muted loop playsInline src={HERO_VIDEO} style={MONO} className="absolute inset-0 h-full w-full object-cover" />
          <div aria-hidden className="absolute inset-0 bg-[#FFC928] mix-blend-multiply" />
          <div className="relative z-10 flex h-full flex-col items-start justify-start p-6 pt-28 sm:p-12 sm:pt-36">
            <h1 className="mb-4 max-w-xl text-5xl font-medium leading-tight text-[#1C1D20] md:text-6xl" style={TIGHT("-0.04em")}>
              Your Savings
              <br />
              Take Turns
            </h1>
            <p className="mb-8 max-w-md text-base leading-relaxed text-[#1C1D20]/75 md:text-lg">
              A rotating savings circle on Stellar: everyone pays in, one member takes the pot, and locked collateral covers anyone who skips.
            </p>
            <PillButton href="/circles" onSun>Join a circle</PillButton>
            <Marquee
              items={HERO_BRANDS}
              track="marquee-track"
              className="mt-16 w-full max-w-md rounded-full bg-[#F2F4F1]/90 px-4 py-3 text-[#1C1D20] backdrop-blur-sm sm:mt-24"
              gap="mx-7"
              label="Local names for rotating savings circles around the world: tanda, altın günü, chit fund, pandero, cundina, susu and hui."
            />
          </div>
        </div>
      </section>
    </div>
  );
}

/** A savings tree: coins for leaves, a few falling, roots on the card's lower edge. */
function CoinTree() {
  // Leaves on a fixed lattice, so server and client render identically.
  const coins = Array.from({ length: 34 }, (_, i) => {
    const a = i * 2.399963; // golden angle
    const r = 14 + 128 * Math.sqrt((i + 0.5) / 34);
    return { x: Math.round(210 + Math.cos(a) * r * 1.05), y: Math.round(128 + Math.sin(a) * r * 0.78), s: 12 + ((i * 7) % 9) };
  });
  return (
    <svg viewBox="0 0 420 340" className="pointer-events-none absolute bottom-0 right-0 z-0 h-auto w-[44%] max-w-[260px]" aria-hidden>
      {/* trunk and branches */}
      <path d="M205 340 C206 290 200 250 204 214 C206 190 198 176 178 150 M204 214 C210 190 224 176 246 146 M204 250 C196 238 186 232 170 226 M206 240 C216 228 230 222 248 220" fill="none" stroke="#1C1D20" strokeWidth="9" strokeLinecap="round" />
      <path d="M150 340 C175 334 195 338 205 340 C215 338 238 334 262 340" fill="none" stroke="#1C1D20" strokeWidth="5" strokeLinecap="round" />
      {/* coin leaves */}
      {coins.map((c, i) => (
        <g key={i}>
          <circle cx={c.x} cy={c.y} r={c.s} fill={i % 5 === 0 ? "#F2F4F1" : "#1C1D20"} />
          <circle cx={c.x} cy={c.y} r={c.s * 0.58} fill="none" stroke={i % 5 === 0 ? "#1C1D20" : "#FFC928"} strokeWidth="1.5" />
        </g>
      ))}
      {/* falling coins */}
      {[[92, 262, 9], [318, 280, 11], [276, 316, 8]].map(([x, y, r], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r={r} fill="#1C1D20" />
          <circle cx={x} cy={y} r={r * 0.58} fill="none" stroke="#FFC928" strokeWidth="1.5" />
        </g>
      ))}
    </svg>
  );
}

function Info() {
  const card = "flex min-h-80 flex-col justify-between rounded-2xl p-7";
  return (
    <section className="bg-[var(--bg)] px-6 py-24 text-[var(--fg)]">
      <div className="mx-auto max-w-[88rem]">
        <div className="mb-16 grid grid-cols-1 items-start gap-12 md:grid-cols-2">
          <div>
            <h2 className="mb-8 text-4xl font-medium leading-tight md:text-5xl" style={TIGHT("-0.03em")}>Meet CircleFi.</h2>
            <PillButton href="/demo" size="base">Discover it</PillButton>
          </div>
          <p className="text-2xl leading-relaxed text-[var(--fg)]/70 md:text-3xl">
            CircleFi is a savings circle with the trust built in: one habit three cultures already know, kept honest by a contract instead of a person.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className={`${card} relative overflow-hidden lg:col-span-2`} style={{ background: SUN }}>
            <CoinTree />
            <h3 className="relative z-10 max-w-[54%] text-2xl font-medium leading-snug text-[#1C1D20]" style={TIGHT("-0.02em")}>Savings that bloom</h3>
            <p className="relative z-10 max-w-[54%] text-base text-[#1C1D20]/85">Every round the whole circle pays in and one member takes the pot, so a goal that took months arrives at once.</p>
          </div>
          <div className={card} style={{ background: "var(--card2)" }}>
            <h3 className="text-2xl font-medium text-[#F2F4F1]" style={TIGHT("-0.02em")}>Always covered,<br />always fair.</h3>
            <p className="text-base text-[#F2F4F1]/60">Collateral locked up front pays the pot if someone skips, so nobody is left short.</p>
          </div>
          <div className={card} style={{ background: SUN }}>
            <h3 className="text-2xl font-medium text-[#1C1D20]" style={TIGHT("-0.02em")}>Fully<br />automated</h3>
            <p className="text-base text-[#1C1D20]/70">No organiser holds the money. The contract collects, pays out and keeps the record.</p>
          </div>
        </div>
      </div>
    </section>
  );
}

function BuiltWith() {
  return (
    <section className="bg-[var(--bg)] px-6 text-[var(--fg)]">
      <div className="mx-auto grid max-w-[88rem] grid-cols-1 items-center gap-8 md:grid-cols-4">
        <p className="text-base leading-relaxed text-[var(--fg)]/70">
          Built on open rails
          <br />
          and proven tooling.
        </p>
        <Marquee items={TOOLS} track="backers-track" className="md:col-span-3" gap="mx-10" />
      </div>
    </section>
  );
}

function HaloFooter() {
  return (
    <footer className="bg-[var(--bg)] px-6 pb-10 pt-16 text-[var(--fg)]">
      <div className="mx-auto flex max-w-[88rem] flex-col gap-6 border-t border-[var(--fg)]/15 pt-8 text-sm text-[var(--fg)]/60 sm:flex-row sm:items-center sm:justify-between">
        <p className="flex items-center gap-3">
          <LogoIcon className="h-5 w-5 text-[var(--fg)]" />
          <span className="font-medium text-[var(--fg)]">CircleFi</span>
          One savings habit. Three cultures. One contract.
        </p>
        <p className="flex flex-wrap gap-x-5 gap-y-2">
          <span>Stellar testnet</span>
          <a className="underline transition-colors hover:text-[var(--fg)]" href={GITHUB} target="_blank" rel="noreferrer">Source</a>
        </p>
      </div>
    </footer>
  );
}

const MODES = [
  { key: "fixed", label: "Tanda", title: "Fixed order", body: "Everyone pays the same each round and the pot goes round the table in a fixed order. Familiar to millions, now enforced on-chain." },
  { key: "random", label: "Altın günü", title: "Random draw", body: "Each round the contract draws the receiver at random, so nobody argues about who goes first. Fair by construction, and checkable on-chain." },
  { key: "bidding", label: "Chit fund", title: "Bidding", body: "Members bid a discount to take the pot early, and the discount is shared with everyone else. The whole auction runs on-chain." },
] as const;

function Modes() {
  const scroller = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const go = (to: number) => {
    const el = scroller.current;
    if (!el) return;
    const i = Math.max(0, Math.min(MODES.length - 1, to));
    el.scrollTo({ left: i * el.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setIndex(i);
  };
  const ctrl = "flex h-10 w-10 items-center justify-center rounded-full bg-[#1C1D20] text-[#FFC928] transition-opacity duration-200 hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-35";
  return (
    <section className="bg-[var(--bg)] px-6 py-24 text-[var(--fg)]">
      <div className="mx-auto grid max-w-[88rem] grid-cols-1 items-start gap-8 md:grid-cols-2">
        <div className="md:pr-12 md:pt-2">
          <p className="mb-2 text-sm text-[var(--fg)]/60">CircleFi in Practice</p>
          <h2 className="mb-6 text-5xl font-medium leading-none md:text-6xl" style={TIGHT("-0.04em")}>Payout modes</h2>
          <p className="max-w-sm text-base leading-relaxed text-[var(--fg)]/60">
            Fixed order, random draw or bidding: pick the way your family, friends or co-workers already save, and let the contract run it.
          </p>
        </div>
        <div role="region" aria-roledescription="carousel" aria-label="Payout modes" className="relative min-h-[720px] overflow-hidden rounded-3xl text-[#1C1D20]">
          <video autoPlay muted loop playsInline src={MODES_VIDEO} style={MONO} className="absolute inset-0 h-full w-full object-cover" />
          <div aria-hidden className="absolute inset-0 bg-[#FFC928] mix-blend-multiply" />
          <div
            ref={scroller}
            tabIndex={0}
            aria-label="Payout mode cards"
            onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight") (e.preventDefault(), go(index + 1));
              if (e.key === "ArrowLeft") (e.preventDefault(), go(index - 1));
            }}
            className="relative z-10 flex snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {MODES.map((m, i) => (
              <article key={m.key} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${MODES.length}: ${m.title}`} className="w-full shrink-0 snap-center p-10 md:p-12">
                <p className="mb-3 text-sm font-medium uppercase tracking-widest text-[#1C1D20]/70">{m.label}</p>
                <h3 className="mb-5 text-4xl font-medium leading-tight md:text-5xl" style={TIGHT("-0.03em")}>{m.title}</h3>
                <p className="mb-8 max-w-md text-base text-[#1C1D20]/80">{m.body}</p>
                <Link href={`/demo?mode=${m.key}`} className="group inline-flex items-center gap-3 font-medium">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1C1D20] transition-opacity group-hover:opacity-85">
                    <ArrowRight className="h-4 w-4 text-[#FFC928]" />
                  </span>
                  Know more<span className="sr-only"> about {m.title}</span>
                </Link>
              </article>
            ))}
          </div>
          <div className="absolute bottom-6 left-10 z-20 flex items-center gap-3 md:left-12">
            <button type="button" aria-label="Previous payout mode" onClick={() => go(index - 1)} disabled={index === 0} className={ctrl}>
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button type="button" aria-label="Next payout mode" onClick={() => go(index + 1)} disabled={index === MODES.length - 1} className={ctrl}>
              <ChevronRight className="h-5 w-5" />
            </button>
            <span aria-live="polite" className="rounded-full bg-[#F2F4F1]/90 px-3 py-1 text-sm font-medium">
              {index + 1} / {MODES.length}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

export function HaloLanding() {
  const { theme, toggle } = useTheme();
  return (
    <div
      className="flex flex-col bg-[var(--bg)] transition-colors duration-300"
      style={{ ...THEMES[theme], fontFamily: "var(--font-inter), ui-sans-serif, system-ui, sans-serif" } as React.CSSProperties}
    >
      <Hero theme={theme} onToggle={toggle} />
      <Info />
      <BuiltWith />
      <Modes />
      <HaloFooter />
    </div>
  );
}
