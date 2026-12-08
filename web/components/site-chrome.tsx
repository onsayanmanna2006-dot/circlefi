"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { MOCK, NETWORK, contractUrl } from "@/lib/config";
import { shortAddr } from "@/lib/format";
import { Avatar, Wordmark } from "./brand";
import { Wallet } from "./icons";
import { useWallet } from "./providers";
import { Button } from "./ui";

const NAV = [
  { href: "/circles", label: "Explore" },
  { href: "/me", label: "My circles" },
  { href: "/create", label: "Create" },
];

export function Header() {
  const path = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ink/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5 sm:px-8">
        <Link href="/" aria-label="CircleFi home" className="rounded-md">
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {NAV.map((n) => {
            const on = path === n.href || (n.href === "/circles" && path.startsWith("/circle/"));
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={`rounded-full px-3.5 py-2 text-sm transition-colors ${on ? "text-paper" : "text-paper-2 hover:text-paper"}`}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto">
          <WalletButton />
        </div>
      </div>
      <nav aria-label="Main" className="flex border-t border-line md:hidden">
        {NAV.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            aria-current={path === n.href ? "page" : undefined}
            className={`flex-1 py-2.5 text-center text-[13px] ${path === n.href ? "text-paper" : "text-paper-2"}`}
          >
            {n.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

function WalletButton() {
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
        <Button variant="secondary" onClick={() => void connect()} disabled={connecting}>
          <Wallet />
          {connecting ? "Connecting…" : MOCK ? "Use demo wallet" : "Connect Freighter"}
        </Button>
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
        className="flex h-10 items-center gap-2.5 rounded-full border border-line-2 pl-1.5 pr-4 text-sm transition-colors hover:bg-ink-2"
      >
        <Avatar address={address} me={null} size={28} />
        <span className="tnum font-medium">{shortAddr(address)}</span>
      </button>
      {open && (
        <div className="absolute right-0 top-12 w-64 rounded-2xl border border-line-2 bg-ink-2 p-2 shadow-[0_24px_48px_-16px_rgb(0_0_0/0.7)]">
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
          {MOCK ? (
            <span>Demo data, no real funds</span>
          ) : (
            <a className="underline hover:text-paper" href={contractUrl(NETWORK.contractId)} target="_blank" rel="noreferrer">
              Contract {shortAddr(NETWORK.contractId)}
            </a>
          )}
          <a className="underline hover:text-paper" href="https://github.com/onsayanmanna2006-dot/circlefi" target="_blank" rel="noreferrer">
            Source
          </a>
        </p>
      </div>
    </footer>
  );
}

/** Thin banner on app pages so nobody mistakes the demo for real money. */
export function DemoBanner() {
  if (!MOCK) return null;
  return (
    <div className="border-b border-line bg-ink-2 text-center text-xs text-paper-2">
      <p className="mx-auto max-w-6xl px-5 py-2">
        Demo mode: circles, people and transactions are simulated. Nothing is sent to Stellar.
      </p>
    </div>
  );
}
