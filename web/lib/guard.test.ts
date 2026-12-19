import test from "node:test";
import assert from "node:assert/strict";
import { Guard, parseStep, redact, sameOrigin, clientIp, limitMessage, isRunEnd, DEFAULT_LIMITS } from "./guard.ts";

const CID = "C" + "A".repeat(55);
const SECRET_KEY = "S" + "A".repeat(55); // shaped like a Stellar secret key, not a real one

test("parseStep accepts valid steps and keeps only known fields", () => {
  assert.deepEqual(parseStep({ step: "join", id: 3, who: 2, em: true, evil: "x", payee: "G..." }), { em: true, step: "join", id: 3, who: 2 });
  assert.deepEqual(parseStep({ step: "es_fund", contractId: CID }), { step: "es_fund", contractId: CID });
  assert.deepEqual(parseStep({ step: "es_deploy", amount: 1e9 }), { step: "es_deploy" }); // an amount from the client is dropped
  assert.deepEqual(parseStep({ step: "bid", id: 1, who: 1, discount: 5 }), { step: "bid", id: 1, who: 1, discount: 5 });
});

test("parseStep rejects bad input", () => {
  for (const bad of [null, [], "x", 5, {}, { step: "nope" }, { step: "join" }, { step: "join", id: -1, who: 0 }, { step: "join", id: 1.5, who: 0 },
    { step: "join", id: 1, who: 4 }, { step: "em_vote", id: 1, who: 0, yes: true }, { step: "em_vote", id: 1, who: 1, yes: "yes" },
    { step: "bid", id: 1, who: 1, discount: -1 }, { step: "bid", id: 1, who: 1, discount: 1e6 }, { step: "es_fund", contractId: "nope" },
    { step: "es_fund", contractId: CID + "A" }, { step: "create", mode: "evil" }, { step: "create", local: { code: "EUR", amount: 5 } },
    { step: "create", local: { code: "MXN", amount: 1e9 } }, { step: "create", local: { code: "MXN", amount: -1 } },
    { step: "create", local: { code: "MXN", amount: Infinity } }, { step: "pay", id: 1, who: 0, quote: "BTC" }])
    assert.equal(parseStep(bad), null, JSON.stringify(bad));
});

test("redact removes secret keys, known secret values and auth headers", () => {
  const apiKey = "abcDEF0123456789abcDEF0123456789";
  const out = redact(`failed with ${SECRET_KEY} and ${apiKey} {"x-api-key":"${apiKey}"} Authorization: Bearer tok.en-123456`, [apiKey]);
  assert.ok(!out.includes(SECRET_KEY) && !out.includes(apiKey) && !out.includes("tok.en"));
  assert.match(out, /\[redacted\]/);
  assert.equal(redact("Error(Contract, #4)", [apiKey]), "Error(Contract, #4)");
  assert.equal(redact("short ab", ["ab"]), "short ab"); // very short values are ignored, never a blanket replace
});

test("sameOrigin needs an Origin that names this host or the site", () => {
  assert.equal(sameOrigin("https://circlefi-app.vercel.app", "circlefi-app.vercel.app", "https://x.example"), true);
  assert.equal(sameOrigin("http://localhost:3123", "localhost:3123", "https://x.example"), true);
  assert.equal(sameOrigin("https://x.example", "other.host", "https://x.example"), true);
  assert.equal(sameOrigin("https://evil.example", "circlefi-app.vercel.app", "https://circlefi-app.vercel.app"), false);
  assert.equal(sameOrigin(null, "h", "https://h"), false);
  assert.equal(sameOrigin("not a url", "h", "https://h"), false);
});

test("guard: runs are limited per IP, then rate-limited with a retry time", () => {
  let t = 0;
  const g = new Guard(DEFAULT_LIMITS, () => t);
  for (let i = 0; i < 3; i++) { assert.deepEqual(g.check("1.1.1.1", true), { ok: true }); g.finish("1.1.1.1"); t += 1000; }
  const v = g.check("1.1.1.1", true);
  assert.equal(v.ok, false);
  if (!v.ok) { assert.equal(v.reason, "rate"); assert.ok(v.retryAfterSec > 0); }
  t += DEFAULT_LIMITS.windowMs; // the window passes
  assert.deepEqual(g.check("1.1.1.1", true), { ok: true });
});

test("guard: one run at a time across IPs, freed on finish or after the lock expires", () => {
  let t = 0;
  const g = new Guard(DEFAULT_LIMITS, () => t);
  assert.deepEqual(g.check("a", true), { ok: true });
  const busy = g.check("b", true);
  assert.equal(!busy.ok && busy.reason, "busy");
  assert.deepEqual(g.check("a", false), { ok: true }); // the owner's later steps still pass
  g.finish("a");
  assert.deepEqual(g.check("b", true), { ok: true });
  t += DEFAULT_LIMITS.lockMs + 1; // b never finished: the lock expires on its own
  assert.deepEqual(g.check("c", true), { ok: true });
});

test("guard: five quick run starts get limited", () => {
  const g = new Guard();
  const results = [1, 2, 3, 4, 5].map(() => g.check("9.9.9.9", true).ok);
  assert.deepEqual(results, [true, true, true, false, false]);
});

test("guard: daily cap across IPs, and a per-IP cap on any steps", () => {
  let t = 0;
  const g = new Guard({ ...DEFAULT_LIMITS, runsPerDay: 2, stepsPerWindow: 5 }, () => t);
  assert.ok(g.check("a", true).ok); g.finish("a");
  assert.ok(g.check("b", true).ok); g.finish("b");
  const d = g.check("c", true);
  assert.equal(!d.ok && d.reason, "daily");
  for (let i = 0; i < 5; i++) assert.ok(g.check("z", false).ok);
  const r = g.check("z", false);
  assert.equal(!r.ok && r.reason, "rate");
  t += 24 * 3600_000; // next UTC day
  assert.ok(g.check("c", true).ok);
});

const hdr = (o: Record<string, string>) => ({ get: (n: string) => o[n] ?? null });

test("clientIp: first x-vercel-forwarded-for, then x-forwarded-for, then x-real-ip; no shared fallback", () => {
  assert.equal(clientIp(hdr({ "x-vercel-forwarded-for": "1.2.3.4, 9.9.9.9", "x-forwarded-for": "5.5.5.5" })), "1.2.3.4");
  assert.equal(clientIp(hdr({ "x-forwarded-for": " 5.5.5.5 , 6.6.6.6" })), "5.5.5.5");
  assert.equal(clientIp(hdr({ "x-real-ip": "7.7.7.7" })), "7.7.7.7");
  assert.notEqual(clientIp(hdr({ "user-agent": "A" })), clientIp(hdr({ "user-agent": "B" }))); // headerless visitors do not share one bucket
  assert.notEqual(clientIp(hdr({})), "unknown");
});

test("guard: one visitor at the limit does not block another visitor", () => {
  const g = new Guard(DEFAULT_LIMITS, () => 0);
  for (let i = 0; i < 3; i++) { assert.ok(g.check("a", true).ok); g.finish("a"); }
  assert.equal(g.check("a", true).ok, false);
  assert.ok(g.check("b", true).ok);
});

test("guard: the lock is a hard 5 minute limit, not extended by the owner's later steps", () => {
  assert.equal(DEFAULT_LIMITS.lockMs, 5 * 60_000);
  let t = 0;
  const g = new Guard(DEFAULT_LIMITS, () => t);
  assert.ok(g.check("a", true).ok);
  t = 4 * 60_000; assert.ok(g.check("a", false).ok); // owner is still stepping
  assert.equal(g.check("b", true).ok, false);
  t = 5 * 60_000 + 1; // 5 minutes after the START, however many steps came in between
  assert.ok(g.check("b", true).ok);
});

test("guard: a failed run start is refunded, so it uses neither the visitor's quota nor the daily cap", () => {
  const g = new Guard({ ...DEFAULT_LIMITS, runsPerDay: 1 }, () => 0);
  for (let i = 0; i < 6; i++) { assert.ok(g.check("a", true).ok); g.finish("a"); g.refund("a"); }
  assert.ok(g.check("b", true).ok); // the daily cap of 1 is still free for a real run
});

test("guard: the payout, summary and escrow release end a run", () => {
  assert.ok(isRunEnd({ step: "payout", id: 1 }) && isRunEnd({ step: "summary", id: 1 }));
  assert.ok(!isRunEnd({ step: "pay", id: 1, who: 0 }));
});

test("error text says which case it is", () => {
  const busy = new Guard(DEFAULT_LIMITS, () => 0);
  busy.check("a", true);
  const b = busy.check("b", true);
  assert.ok(!b.ok && /^Another demo is running, try again in \d+ seconds?\.$/.test(limitMessage(b)));
  const rate = new Guard(DEFAULT_LIMITS, () => 0);
  for (let i = 0; i < 3; i++) { rate.check("a", true); rate.finish("a"); }
  const r = rate.check("a", true);
  assert.ok(!r.ok && limitMessage(r) === "You reached the limit, try again in 10 minutes.");
});
