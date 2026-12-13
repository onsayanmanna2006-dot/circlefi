"use client";

import { MotionConfig } from "framer-motion";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { explainError } from "@/lib/circlefi";
import { MOCK } from "@/lib/config";
import { CURRENCIES, fallbackQuote, quote, type Currency, type Quote } from "@/lib/fx";
import { dictionaries, LANGS, type Key, type Lang } from "@/lib/i18n";
import { connectWallet, restoreWallet } from "@/lib/wallet";

// ---------- wallet ----------

interface WalletState {
  address: string | null;
  connecting: boolean;
  error: string | null;
  connect: () => Promise<string | null>;
  disconnect: () => void;
}

const WalletCtx = createContext<WalletState | null>(null);
export const useWallet = () => useContext(WalletCtx)!;

function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (MOCK) {
      if (localStorage.getItem("circlefi.demo-wallet") === "1") void connectWallet().then(setAddress);
    } else void restoreWallet().then((a) => a && setAddress(a));
  }, []);

  const connect = useCallback(async () => {
    setConnecting(true);
    setError(null);
    try {
      const a = await connectWallet();
      setAddress(a);
      if (MOCK) localStorage.setItem("circlefi.demo-wallet", "1");
      return a;
    } catch (e) {
      setError(explainError(e));
      return null;
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    setAddress(null);
    localStorage.removeItem("circlefi.demo-wallet");
  }, []);

  return <WalletCtx.Provider value={{ address, connecting, error, connect, disconnect }}>{children}</WalletCtx.Provider>;
}

// ---------- local currency ----------

interface CurrencyState {
  currency: Currency;
  setCurrency: (c: Currency) => void;
  quote: Quote;
}

const CurrencyCtx = createContext<CurrencyState | null>(null);
export const useCurrency = () => useContext(CurrencyCtx)!;

function CurrencyProvider({ children }: { children: ReactNode }) {
  const [currency, setCurrencyState] = useState<Currency>("INR");
  const [q, setQ] = useState<Quote>(fallbackQuote("INR"));

  useEffect(() => {
    const saved = localStorage.getItem("circlefi.currency") as Currency | null;
    if (saved && CURRENCIES.includes(saved)) setCurrencyState(saved);
  }, []);

  useEffect(() => {
    let live = true;
    setQ(fallbackQuote(currency));
    void quote(currency).then((r) => live && setQ(r));
    return () => void (live = false);
  }, [currency]);

  const setCurrency = useCallback((c: Currency) => {
    setCurrencyState(c);
    localStorage.setItem("circlefi.currency", c);
  }, []);

  return <CurrencyCtx.Provider value={{ currency, setCurrency, quote: q }}>{children}</CurrencyCtx.Provider>;
}

// ---------- language (landing page copy) ----------

interface LangState {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: Key) => string;
}

const LangCtx = createContext<LangState | null>(null);
export const useT = () => useContext(LangCtx)!;

function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("en");

  useEffect(() => {
    const saved = localStorage.getItem("circlefi.lang") as Lang | null;
    if (saved && LANGS.includes(saved)) setLangState(saved);
  }, []);
  useEffect(() => void (document.documentElement.lang = lang), [lang]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    localStorage.setItem("circlefi.lang", l);
  }, []);
  const t = useCallback((key: Key) => dictionaries[lang][key], [lang]);

  return <LangCtx.Provider value={{ lang, setLang, t }}>{children}</LangCtx.Provider>;
}

export function Providers({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <LangProvider>
        <WalletProvider>
          <CurrencyProvider>{children}</CurrencyProvider>
        </WalletProvider>
      </LangProvider>
    </MotionConfig>
  );
}
