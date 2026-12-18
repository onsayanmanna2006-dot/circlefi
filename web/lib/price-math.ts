// The one place where an oracle price becomes a USDC amount. No imports, so it can be unit-tested with plain node.
// Rule (defined once): the payer owes the exact value rounded UP to the next stroop (1e-7 USDC), never down.
export const MAX_AGE_S = 900; // Reflector FX updates every 300 s; three missed updates is stale
const GRAMS_PER_OZ_NUM = 311035n; // 31.1035 g per troy ounce, as a fraction
const GRAMS_PER_OZ_DEN = 10000n;
/** Quantities are carried in thousandths of a unit: milligrams of gold, milli-pesos. */
export const SCALE = 1000n;

const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b;

/**
 * USDC stroops (7 decimals) for `milli` thousandths of a unit whose price is `price / 10^decimals` USD.
 * `gold`: the unit is a gram but the oracle prices an ounce (XAU), so the price is divided by 31.1035.
 */
export function stroopsFor(milli: bigint, price: bigint, decimals: number, gold = false): bigint {
  const num = milli * price * 10_000_000n * (gold ? GRAMS_PER_OZ_DEN : 1n);
  const den = SCALE * 10n ** BigInt(decimals) * (gold ? GRAMS_PER_OZ_NUM : 1n);
  return ceilDiv(num, den);
}

/** "0.1" -> 100n (thousandths). */
export const toMilli = (x: number | string) => BigInt(Math.round(Number(x) * 1000));

/** Why a price must not be used, or null if it is fresh. A missing price has `at` undefined. */
export function staleReason(code: string, at: number | undefined, now: number): string | null {
  if (at === undefined) return `Reflector has no ${code} price.`;
  if (now - at > MAX_AGE_S) return `The ${code} price is stale (updated ${Math.round((now - at) / 60)} min ago), so payment is blocked.`;
  return null;
}
