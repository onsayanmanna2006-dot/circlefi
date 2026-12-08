export const DECIMALS = 7;
const UNIT = 10n ** BigInt(DECIMALS);

/** "100.5" -> 1005000000n. Returns null for anything that is not a positive-or-zero decimal. */
export function toUnits(input: string): bigint | null {
  const s = input.trim();
  if (!/^\d+(\.\d{0,7})?$/.test(s)) return null;
  const [whole, frac = ""] = s.split(".");
  return BigInt(whole) * UNIT + BigInt(frac.padEnd(DECIMALS, "0"));
}

export const toNumber = (units: bigint) => Number(units) / Number(UNIT);

/** 1005000000n -> "100.50" (2 decimals unless more are needed). */
export function formatUnits(units: bigint, opts: { decimals?: number } = {}): string {
  const n = toNumber(units);
  const decimals = opts.decimals ?? (Number.isInteger(n) ? 0 : 2);
  return n.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

export const usdc = (units: bigint) => `${formatUnits(units)} USDC`;

export const shortAddr = (a: string) => (a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a);

export const WEEK = 7 * 24 * 3600;
export const MONTH = 30 * 24 * 3600;

export function periodLabel(seconds: number): string {
  if (seconds === WEEK) return "weekly";
  if (seconds === MONTH) return "monthly";
  if (seconds % 86400 === 0) return `every ${seconds / 86400} days`;
  if (seconds % 3600 === 0) return `every ${seconds / 3600} h`;
  return `every ${Math.round(seconds / 60)} min`;
}

export function periodNoun(seconds: number): string {
  if (seconds === WEEK) return "week";
  if (seconds === MONTH) return "month";
  return "round";
}

/** Human duration for the whole circle, e.g. "6 weeks", "10 months". */
export function spanLabel(rounds: number, period: number): string {
  if (period === WEEK) return `${rounds} week${rounds === 1 ? "" : "s"}`;
  if (period === MONTH) return `${rounds} month${rounds === 1 ? "" : "s"}`;
  const days = Math.round((rounds * period) / 86400);
  return `${days} day${days === 1 ? "" : "s"}`;
}

/** Remaining time split into parts for the countdown. */
export function splitDuration(ms: number) {
  const t = Math.max(0, Math.floor(ms / 1000));
  return { days: Math.floor(t / 86400), hours: Math.floor((t % 86400) / 3600), minutes: Math.floor((t % 3600) / 60), seconds: t % 60 };
}

export function relativeDate(unixSeconds: number): string {
  const diff = unixSeconds * 1000 - Date.now();
  const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  const abs = Math.abs(diff);
  if (abs < 3600_000) return rtf.format(Math.round(diff / 60_000), "minute");
  if (abs < 86400_000) return rtf.format(Math.round(diff / 3600_000), "hour");
  return rtf.format(Math.round(diff / 86400_000), "day");
}

export const shortDate = (unixSeconds: number) =>
  new Date(unixSeconds * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
