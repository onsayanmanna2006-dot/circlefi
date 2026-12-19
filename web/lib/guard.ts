// Pure helpers for the demo routes: input validation, error redaction, origin check and abuse limits.
// No imports from the app and no secrets here, so it is unit-tested directly (lib/guard.test.ts).

export type Step = { em?: boolean } & (
  | { step: "es_deploy" }
  | { step: "es_fund" | "es_done" | "es_approve" | "es_release"; contractId: string }
  | { step: "em_open"; id: number }
  | { step: "em_vote"; id: number; who: number; yes: boolean }
  | { step: "create"; mode?: "fixed" | "random" | "bidding"; local?: { code: "MXN" | "ARS" | "XAU"; amount: number } }
  | { step: "join" | "pay" | "bid"; id: number; who: number; discount?: number; quote?: "MXN" | "ARS" | "XAU" }
  | { step: "payout" | "summary"; id: number }
);

/** Steps that begin a new run (they create a circle or an escrow). Only these count against the run limits. */
export const isRunStart = (s: Step) => s.step === "create" || s.step === "es_deploy";
/** Steps that finish a run, which frees the "one run at a time" lock early. The payout is the last write of every circle sample (the MXN and gold samples never send a summary). */
export const isRunEnd = (s: Step) => s.step === "payout" || s.step === "summary" || s.step === "es_release";

/**
 * The visitor's IP: first value of x-vercel-forwarded-for (set by Vercel itself), else x-forwarded-for, else x-real-ip.
 * With none of them, visitors are told apart by user agent instead of all sharing one "unknown" bucket.
 */
export function clientIp(h: { get(name: string): string | null }): string {
  for (const name of ["x-vercel-forwarded-for", "x-forwarded-for", "x-real-ip"]) {
    const first = h.get(name)?.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }
  return `ua:${(h.get("user-agent") ?? "none").slice(0, 60)}`;
}

const int = (v: unknown, min: number, max: number): number | null =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : null;
const oneOf = <T extends string>(v: unknown, list: readonly T[]): T | null => (typeof v === "string" && (list as readonly string[]).includes(v) ? (v as T) : null);
const CURRENCIES = ["MXN", "ARS", "XAU"] as const;
const MODES = ["fixed", "random", "bidding"] as const;
const CONTRACT_ID = /^C[A-Z2-7]{55}$/;

/**
 * Validate a request body. Returns a clean Step holding only known fields, or null.
 * Nothing the browser sends is trusted: amounts, payees and wallets are fixed on the server, and the browser only picks a step and a seat 0 to 3.
 */
export function parseStep(raw: unknown): Step | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const b = raw as Record<string, unknown>;
  const em = b.em === true ? { em: true } : {};
  const step = typeof b.step === "string" ? b.step : "";
  const id = int(b.id, 0, 4_294_967_295);
  switch (step) {
    case "es_deploy": return { ...em, step };
    case "es_fund": case "es_done": case "es_approve": case "es_release":
      return typeof b.contractId === "string" && CONTRACT_ID.test(b.contractId) ? { ...em, step, contractId: b.contractId } : null;
    case "em_open": return id === null ? null : { ...em, step, id };
    case "em_vote": {
      const who = int(b.who, 1, 3);
      return id === null || who === null || typeof b.yes !== "boolean" ? null : { ...em, step, id, who, yes: b.yes };
    }
    case "create": {
      const mode = b.mode === undefined ? undefined : oneOf(b.mode, MODES);
      if (mode === null) return null;
      let local: { code: (typeof CURRENCIES)[number]; amount: number } | undefined;
      if (b.local !== undefined) {
        const l = b.local as Record<string, unknown> | null;
        const code = l && typeof l === "object" ? oneOf(l.code, CURRENCIES) : null;
        const amount = l && typeof l === "object" ? l.amount : null;
        if (!code || typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0 || amount > 100_000) return null;
        local = { code, amount };
      }
      return { ...em, step, ...(mode ? { mode } : {}), ...(local ? { local } : {}) };
    }
    case "join": case "pay": case "bid": {
      const who = int(b.who, 0, 3);
      if (id === null || who === null) return null;
      const quote = b.quote === undefined ? undefined : oneOf(b.quote, CURRENCIES);
      if (quote === null) return null;
      if (step === "bid") {
        const discount = int(b.discount, 0, 1000);
        return discount === null ? null : { ...em, step, id, who, discount };
      }
      return { ...em, step, id, who, ...(quote ? { quote } : {}) };
    }
    case "payout": case "summary": return id === null ? null : { ...em, step, id };
    default: return null;
  }
}

/**
 * Make an error message safe to show or log: removes any Stellar secret key, any known secret value, and auth headers.
 * `secrets` are the live secret values from the environment; values shorter than 8 characters are ignored.
 */
export function redact(text: string, secrets: readonly string[] = []): string {
  let out = text;
  for (const s of secrets) if (s.length >= 8) out = out.split(s).join("[redacted]");
  return out
    .replace(/\bS[A-Z2-7]{55}\b/g, "[redacted]")
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/g, "Bearer [redacted]") // first, so the header rule below cannot leave the token behind
    .replace(/(x-api-key|authorization|api[_-]?key)["']?\s*[:=]\s*["']?(?!Bearer \[redacted\])[^\s"',}]+/gi, "$1: [redacted]");
}

/** A request is accepted only from our own pages: the Origin header must name this host or the configured site. */
export function sameOrigin(origin: string | null, host: string | null, siteUrl: string): boolean {
  if (!origin) return false;
  let o: URL;
  try { o = new URL(origin); } catch { return false; }
  let site = "";
  try { site = new URL(siteUrl).host; } catch { /* ignore */ }
  return o.host === host || o.host === site;
}

export interface Limits {
  /** Requests of any step per IP per window. */
  stepsPerWindow: number;
  /** New runs per IP per window. */
  runsPerWindow: number;
  windowMs: number;
  /** New runs in total per UTC day. */
  runsPerDay: number;
  /** The longest one run may hold the "one at a time" lock. A hard limit from the run start: it is never extended. */
  lockMs: number;
}
export const DEFAULT_LIMITS: Limits = { stepsPerWindow: 150, runsPerWindow: 3, windowMs: 10 * 60_000, runsPerDay: 60, lockMs: 5 * 60_000 };

export type Verdict = { ok: true } | { ok: false; reason: "rate" | "busy" | "daily"; retryAfterSec: number };

/**
 * In-memory abuse limits. Per server instance: on a serverless host each warm instance keeps its own counters, so this is a
 * best-effort brake, not a hard global quota (a shared store would be needed for that).
 */
export class Guard {
  private steps = new Map<string, number[]>();
  private runs = new Map<string, number[]>();
  private lock: { ip: string; until: number } | null = null;
  private day = { key: "", count: 0 };
  private limits: Limits;
  private now: () => number;
  constructor(limits: Limits = DEFAULT_LIMITS, now: () => number = Date.now) {
    this.limits = limits;
    this.now = now;
  }

  private recent(map: Map<string, number[]>, ip: string, t: number): number[] {
    const fresh = (map.get(ip) ?? []).filter((x) => t - x < this.limits.windowMs);
    if (fresh.length) map.set(ip, fresh); else map.delete(ip);
    return fresh;
  }

  check(ip: string, start: boolean): Verdict {
    const t = this.now();
    const secs = (ms: number) => Math.max(1, Math.ceil(ms / 1000));
    const steps = this.recent(this.steps, ip, t);
    if (steps.length >= this.limits.stepsPerWindow) return { ok: false, reason: "rate", retryAfterSec: secs(this.limits.windowMs - (t - steps[0])) };
    if (start) {
      const runs = this.recent(this.runs, ip, t);
      if (runs.length >= this.limits.runsPerWindow) return { ok: false, reason: "rate", retryAfterSec: secs(this.limits.windowMs - (t - runs[0])) };
      if (this.lock && this.lock.until > t && this.lock.ip !== ip) return { ok: false, reason: "busy", retryAfterSec: secs(this.lock.until - t) };
      const key = new Date(t).toISOString().slice(0, 10);
      if (this.day.key !== key) this.day = { key, count: 0 };
      if (this.day.count >= this.limits.runsPerDay) return { ok: false, reason: "daily", retryAfterSec: 3600 };
      this.day.count++;
      this.runs.set(ip, [...runs, t]);
      this.lock = { ip, until: t + this.limits.lockMs };
    }
    this.steps.set(ip, [...steps, t]);
    if (this.steps.size > 2000) for (const k of [...this.steps.keys()].slice(0, 1000)) this.steps.delete(k);
    if (this.runs.size > 2000) for (const k of [...this.runs.keys()].slice(0, 1000)) this.runs.delete(k);
    return { ok: true };
  }

  /** A run finished (or failed): let the next one start. */
  finish(ip: string) {
    if (this.lock?.ip === ip) this.lock = null;
  }

  /** A run start that failed before doing anything useful does not use up the visitor's quota or the daily cap. */
  refund(ip: string) {
    const r = this.runs.get(ip);
    if (r?.length) { r.pop(); if (!r.length) this.runs.delete(ip); }
    if (this.day.count > 0) this.day.count--;
  }
}

/** An error whose message is written by us and is safe to show in the browser as is. Any other error is replaced by a generic one. */
export class UserError extends Error {}

/** The text for a refused request: it says which case it is and when to retry. */
export function limitMessage(v: Extract<Verdict, { ok: false }>): string {
  const mins = Math.max(1, Math.ceil(v.retryAfterSec / 60));
  const m = `${mins} minute${mins === 1 ? "" : "s"}`;
  if (v.reason === "busy") return `Another demo is running, try again in ${v.retryAfterSec} second${v.retryAfterSec === 1 ? "" : "s"}.`;
  if (v.reason === "daily") return `The demo reached its daily limit, try again in ${m}.`;
  return `You reached the limit, try again in ${m}.`;
}
