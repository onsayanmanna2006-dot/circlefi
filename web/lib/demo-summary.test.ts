// Run with: node --test lib/demo-summary.test.ts   (Node 22.6+ strips the types itself)
import assert from "node:assert/strict";
import { test } from "node:test";
import { describeSummary } from "./demo-summary.ts";

test("random draw with missing optional fields does not throw", () => {
  const r = describeSummary({ mode: "Random", winner: 1, pot: "400000000" }); // no missed, locked, reps, discount, retained
  assert.match(r.lines[0], /drew Mehmet/);
  assert.match(r.lines[0], /received 40 USDC/);
  assert.equal(r.members.length, 4);
  assert.deepEqual(r.members[0], { name: "Valentina", paid: 0, missed: 0 });
});

test("empty or null input never throws", () => {
  for (const mode of [undefined, "Random", "Fixed", "Bid"]) assert.doesNotThrow(() => describeSummary({ mode }));
  assert.doesNotThrow(() => describeSummary(null));
  assert.doesNotThrow(() => describeSummary({ mode: "Bid", pot: "not a number", missed: undefined }));
});

test("bidding keeps its numbers: pot 40, discount 12, 15 held back", () => {
  const r = describeSummary({ mode: "Bid", winner: 2, pot: "400000000", discount: "120000000", covered: "100000000", missed: [3], retained: 15, locked: ["0", "0", "0", "200000000"] });
  assert.match(r.lines[1], /Priya won with a 12 USDC discount and received 13 USDC; the other three got 4 USDC each/);
  assert.match(r.lines[2], /Diego’s collateral is now 20 USDC/);
  assert.match(r.lines[3], /15 USDC of Priya’s prize was held back/);
});

import { describeEmergency } from "./demo-summary.ts";

test("emergency summary: paid, with the held-back remainder", () => {
  const lines = describeEmergency(
    { requester: 0, status: "Paid", ask: "250000000", paid: "250000000", reason: "Clinic bill", yes: [1, 2], no: [3], payee: "the clinic" },
    ["300000000", "0", "0", "0"],
    "400000000",
  ).join(" ");
  assert.match(lines, /Valentina asked/);
  assert.match(lines, /Voted yes: Mehmet, Priya\. Voted no: Diego/);
  assert.match(lines, /The clinic received 25 USDC/);
  assert.match(lines, /The other 15 USDC was not paid out/);
  assert.match(lines, /30 USDC locked/);
});

test("emergency summary never throws on missing fields", () => {
  assert.doesNotThrow(() => describeEmergency(undefined));
  assert.doesNotThrow(() => describeEmergency({}));
  assert.match(describeEmergency({ status: "Rejected" }).join(" "), /No money moved/);
});
