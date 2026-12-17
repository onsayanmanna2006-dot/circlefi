"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { GITHUB, MOCK, NETWORK, contractUrl } from "@/lib/config";
import { shortAddr } from "@/lib/format";
import { Avatar, Wordmark } from "./brand";
import { Wallet } from "./icons";
import { Moon, Sun } from "lucide-react";
import { useTheme, useWallet } from "./providers";
import { Button } from "./ui";

const NAV = [
  { href: "/circles", label: "Explore" },
  { href: "/me", label: "My circles" },
  { href: "/create", label: "Create" },
];

export function Header() {
  const path = usePathname();
  if (path === "/") return null; // the landing draws its own nav
  // One <nav> for every breakpoint: inline beside the logo from md up, a full-width second row below.
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center px-5 sm:px-8 md:gap-6">
        <Link href="/" aria-label="CircleFi home" className="flex h-16 items-center rounded-md">
          <Wordmark />
        </Link>
        <nav
          aria-label="Main"
          className="order-last -mx-5 flex w-[calc(100%+2.5rem)] border-t border-line sm:-mx-8 sm:w-[calc(100%+4rem)] md:order-none md:mx-0 md:w-auto md:items-center md:gap-1 md:border-0"
        >
          {NAV.map((n) => {
            const on = path === n.href || (n.href === "/circles" && path.startsWith("/circle/"));
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={`flex-1 py-2.5 text-center text-[13px] transition-colors md:flex-none md:rounded-full md:px-3.5 md:py-2 md:text-sm ${on ? "text-paper" : "text-paper-2 hover:text-paper"}`}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <ThemeToggle />
          <WalletButton />
        </div>
      </div>
    </header>
  );
}

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className="flex h-10 w-10 items-center justify-center rounded-full border border-line-2 text-paper-2 transition-colors duration-200 hover:bg-ink-2 hover:text-paper"
    >
      {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}

function WalletButton({ glass = false }: { glass?: boolean }) {
  const { address, connecting, connect, disconnect, error } = useWallet();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => (document.removeEventListener("mousedown", close), document.removeEventListener("keydown", esc));
  }, [open]);

  if (!address)
    return (
      <div className="relative">
        {glass ? (
          <button
            onClick={() => void connect()}
            disabled={connecting}
            className="inline-flex items-center gap-2 rounded-md border border-white/20 bg-white/15 px-4 py-2 text-xs backdrop-blur-md transition-colors duration-300 hover:bg-white/25 sm:px-5 sm:text-sm"
          >
            <Wallet />
            {connecting ? "Connecting…" : MOCK ? "Demo wallet" : "Connect"}
          </button>
        ) : (
          <Button variant="secondary" onClick={() => void connect()} disabled={connecting}>
            <Wallet />
            {connecting ? "Connecting…" : MOCK ? "Demo wallet" : "Connect"}
          </Button>
        )}
        {error && (
          <p role="alert" className="absolute right-0 top-12 w-72 rounded-xl border border-coral/30 bg-ink-2 p-3 text-sm text-paper-2">
            {error}
          </p>
        )}
      </div>
    );

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="true"
        className={`flex h-10 items-center gap-2.5 rounded-full border pl-1.5 pr-4 text-sm transition-colors ${glass ? "border-white/20 bg-white/15 text-white backdrop-blur-md hover:bg-white/25" : "border-line-2 hover:bg-ink-2"}`}
      >
        <Avatar address={address} me={null} size={28} />
        <span className="tnum font-medium">{shortAddr(address)}</span>
      </button>
      {open && (
        <div className="absolute right-0 top-12 w-64 rounded-2xl border border-line-2 bg-ink-2 p-2">
          <p className="px-3 pb-2 pt-1.5 text-xs text-paper-3">
            {MOCK ? "Demo wallet (no real funds)" : "Freighter · Testnet"}
          </p>
          <p className="break-all px-3 pb-3 text-xs text-paper-2 tnum">{address}</p>
          <Link href="/me" onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2 text-sm hover:bg-ink-3">My circles</Link>
          <button onClick={() => (disconnect(), setOpen(false))} className="block w-full rounded-xl px-3 py-2 text-left text-sm text-paper-2 hover:bg-ink-3">
            Disconnect
          </button>
        </div>
      )}
    </div>
  );
}

export function Footer() {
  const path = usePathname();
  if (path === "/") return null; // the landing draws its own footer
  return (
    <footer className="mt-32 border-t border-line">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 text-sm text-paper-3 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <p>
          <span className="display text-xl text-paper-2">CircleFi</span>
          <span className="mx-3 text-line-2">/</span>
          One savings habit. Three cultures. One contract.
        </p>
        <p className="flex flex-wrap gap-x-5 gap-y-2">
          <span>Stellar testnet</span>
          {path === "/demo" ? <span>Testnet only, no real funds</span> : MOCK && <span>Demo data, no real funds</span>}
          <a className="underline hover:text-paper" href={contractUrl(NETWORK.contractId)} target="_blank" rel="noreferrer">
            Contract {shortAddr(NETWORK.contractId)}
          </a>
          <a className="underline hover:text-paper" href={GITHUB} target="_blank" rel="noreferrer">
            Source
          </a>
        </p>
      </div>
    </footer>
  );
}

/** Thin banner on app pages so nobody mistakes the demo for real money. */
export function DemoBanner() {
  const path = usePathname();
  if (path === "/") return null;
  // /demo runs real testnet transactions even when the rest of the app shows demo data.
  if (path === "/demo")
    return (
      <div className="border-b border-line bg-ink-2 text-center text-xs text-paper-2">
        <p className="mx-auto max-w-6xl px-5 py-2">Stellar testnet: real transactions with test money. Nothing here uses real funds.</p>
      </div>
    );
  if (!MOCK) return null;
  return (
    <div className="border-b border-line bg-ink-2 text-center text-xs text-paper-2">
      <p className="mx-auto max-w-6xl px-5 py-2">
        Demo mode: circles, people and transactions are simulated. Nothing is sent to Stellar.
      </p>
    </div>
  );
}
