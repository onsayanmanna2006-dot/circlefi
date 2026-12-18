// Run with: node --test lib/price-math.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_AGE_S, staleReason, stroopsFor, toMilli } from "./price-math.ts";

const D = 14;
const ONE = 10n ** BigInt(D);

test("gold: an ounce priced exactly 31.1035 USD makes 1 gram cost exactly 1 USDC", () => {
  const price = (311035n * ONE) / 10000n;
  assert.equal(stroopsFor(toMilli(1), price, D, true), 10_000_000n);
  assert.equal(stroopsFor(toMilli(0.1), price, D, true), 1_000_000n); // 0.1 g
});

test("gold: the real testnet price gives about 118 USDC per gram", () => {
  const price = 367068443952966081n; // 3670.68 USD per ounce, as read from Reflector
  const s = stroopsFor(toMilli(1), price, D, true);
  assert.ok(s > 1_180_000_000n && s < 1_181_000_000n, String(s));
});

test("rounding is always UP to the stroop, never down", () => {
  const price = (311035n * ONE) / 10000n + 1n; // a hair above 1 USD per gram
  assert.equal(stroopsFor(toMilli(1), price, D, true), 10_000_001n);
  const exact = (311035n * ONE) / 10000n;
  assert.equal(stroopsFor(toMilli(1), exact, D, true), 10_000_000n); // exact values are not bumped
  // fiat: 200 MXN at 0.05030418159521 USD per peso = 10.060836319042 USDC -> 100608364 stroops
  assert.equal(stroopsFor(toMilli(200), 5030418159521n, D), 100_608_364n);
});

test("stale or missing prices are blocked", () => {
  const now = 1_000_000;
  assert.equal(staleReason("XAU", now - 60, now), null);
  assert.equal(staleReason("XAU", now - MAX_AGE_S, now), null); // exactly at the limit is still fresh
  assert.match(staleReason("XAU", now - MAX_AGE_S - 1, now)!, /stale/);
  assert.match(staleReason("XAU", undefined, now)!, /no XAU price/);
});
