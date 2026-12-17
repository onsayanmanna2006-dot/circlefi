"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { circlefi, explainError, isCancellation, onChange } from "./circlefi";
import { MOCK } from "./config";
import { PriceError, reflectorQuote, type PriceQuote } from "./reflector";
import type { Circle, OnStatus, Payout, Reputation, TxStatus } from "./types";

interface Async<T> {
  data: T | undefined;
  error: string | null;
  loading: boolean;
  reload: () => void;
}

/** Fetches on mount, after every confirmed transaction, and (live mode) every 15 s. */
function useLoad<T>(load: () => Promise<T>, deps: unknown[]): Async<T> {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let live = true;
    setLoading(true);
    load()
      .then((d) => live && (setData(d), setError(null)))
      .catch((e) => live && setError(explainError(e)))
      .finally(() => live && setLoading(false));
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  useEffect(() => onChange(reload), [reload]);
  useEffect(() => {
    if (MOCK) return;
    const t = setInterval(reload, 15_000);
    return () => clearInterval(t);
  }, [reload]);

  return { data, error, loading, reload };
}

export const useCircles = () => useLoad(() => circlefi.list(), []);
export const useCircle = (id: number) => useLoad(() => circlefi.get(id), [id]);

export function usePayouts(circle: Circle | undefined) {
  return useLoad<Payout[]>(() => (circle ? circlefi.payouts(circle) : Promise.resolve([])), [circle?.id, circle?.round]);
}

export const useReputation = (address: string | null) =>
  useLoad<Reputation | null>(() => (address ? circlefi.reputation(address) : Promise.resolve(null)), [address]);

/** Current time, re-rendered every `ms`. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** Runs one transaction and exposes its status, hash and error for the UI. */
export function useTx<T>() {
  const [status, setStatus] = useState<TxStatus>("idle");
  const [hash, setHash] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const run = useCallback(async (fn: (on: OnStatus) => Promise<{ hash: string; value: T }>): Promise<{ ok: true; value: T } | { ok: false }> => {
    if (busy.current) return { ok: false };
    busy.current = true;
    setError(null);
    setHash(null);
    try {
      const r = await fn(setStatus);
      setHash(r.hash);
      setStatus("confirmed");
      return { ok: true, value: r.value };
    } catch (e) {
      setError(explainError(e));
      setStatus(isCancellation(e) ? "cancelled" : "failed");
      return { ok: false };
    } finally {
      busy.current = false;
    }
  }, []);

  const reset = useCallback(() => (setStatus("idle"), setError(null), setHash(null)), []);
  return { status, hash, error, run, reset, pending: status === "signing" || status === "submitting" };
}

/** Strict pay-time price: `quote` is set only when Reflector has a fresh price; otherwise `error` says why. Refreshes every minute. */
export function useStrictQuote(code: string | null) {
  const [state, setState] = useState<{ quote?: PriceQuote; error?: string; loading: boolean }>({ loading: !!code });
  useEffect(() => {
    if (!code) return setState({ loading: false });
    let live = true;
    const load = () =>
      reflectorQuote(code)
        .then((quote) => live && setState({ quote, loading: false }))
        .catch((e) => live && setState({ error: e instanceof PriceError ? e.message : "The price could not be read.", loading: false }));
    setState((s) => ({ ...s, loading: true }));
    void load();
    const t = setInterval(load, 60_000);
    return () => (live = false, clearInterval(t));
  }, [code]);
  return state;
}
