// Pure logic behind the /demo "What the contract did" panel. Every field is optional on purpose:
// a missing field must never crash the page (see demo-summary.test.ts).
export const NAMES = ["Valentina", "Mehmet", "Priya", "Diego"];
const U = 10_000_000n; // tUSDC has 7 decimals

export interface Summary {
  mode?: string; // "Fixed" | "Random" | "Bid"
  winner?: number;
  pot?: string;
  discount?: string;
  covered?: string;
  missed?: number[];
  locked?: string[];
  reps?: { paid: number; defaults: number }[];
  /** USDC withheld from the winner's prize and added to their collateral (reduced-collateral members). */
  retained?: number;
}

export const usdc = (units: string | bigint | undefined) =>
  (Number(units ?? 0) / 1e7).toLocaleString("en-US", { maximumFractionDigits: 2 });

const big = (v: string | undefined) => {
  try {
    return BigInt(v ?? "0");
  } catch {
    return 0n;
  }
};

export function describeSummary(s: Summary | null | undefined) {
  const winner = NAMES[s?.winner ?? -1] ?? "A member";
  const pot = big(s?.pot);
  const discount = big(s?.discount);
  const retained = BigInt(Math.max(0, Math.round(s?.retained ?? 0))) * U;
  const prize = pot - discount - retained;
  const missed = (s?.missed ?? []).map((m) => NAMES[m]).filter(Boolean);
  const lines: string[] = [];

  if (s?.mode === "Bid") {
    lines.push(
      `The pot was full: ${usdc(pot)} USDC` + (missed.length ? `, including ${usdc(s.covered)} USDC taken from ${missed.join(", ")}’s collateral.` : "."),
      `${winner} won with a ${usdc(discount)} USDC discount and received ${usdc(prize)} USDC; the other three got ${usdc(discount / 3n)} USDC each.`,
    );
    const diegoLocked = s.locked?.[3];
    if (diegoLocked !== undefined) lines.push(`Diego’s collateral is now ${usdc(diegoLocked)} USDC of the 30 he locked.`);
  } else if (s?.mode === "Random") {
    lines.push(`The contract drew ${winner} as this round’s receiver. ${winner} received ${usdc(prize)} USDC of the ${usdc(pot)} USDC pot.`);
  } else {
    lines.push(`${winner} held the next seat and received ${usdc(prize)} USDC of the ${usdc(pot)} USDC pot.`);
  }
  if (retained > 0n)
    lines.push(
      `${s?.retained} USDC of ${winner}’s prize was held back and added to the collateral, because ${winner} locked less upfront. It is returned at the end, and it means the circle stays covered even if ${winner} stops paying.`,
    );

  const members = NAMES.map((name, i) => ({ name, paid: s?.reps?.[i]?.paid ?? 0, missed: s?.reps?.[i]?.defaults ?? 0 }));
  return { lines, members };
}

/** The emergency request as the demo server reports it. Every field optional: a missing one must not throw. */
export interface EmergencySummary {
  requester?: number;
  status?: string; // "Open" | "Approved" | "Rejected" | "Expired" | "Paid"
  ask?: string;
  paid?: string;
  reason?: string;
  yes?: number[];
  no?: number[];
  payee?: string;
}

/** Plain-language account of an emergency payout: who asked, who voted how, who received what, what protects the circle. */
export function describeEmergency(e: EmergencySummary | null | undefined, locked?: string[], pot?: string) {
  const who = NAMES[e?.requester ?? -1] ?? "A member";
  const names = (l?: number[]) => (l ?? []).map((i) => NAMES[i]).filter(Boolean).join(", ") || "nobody";
  const payee = e?.payee ?? "the named payee";
  const lines = [`${who} asked the circle to send up to ${usdc(e?.ask)} USDC to ${payee}: “${e?.reason ?? "an emergency"}”.`];
  lines.push(`Voted yes: ${names(e?.yes)}. Voted no: ${names(e?.no)}. ${who} cannot vote on their own request; it needs more than half of the other members.`);
  if (e?.status === "Paid") {
    const kept = big(pot) - big(e.paid); // what the pot held beyond what the payee got
    lines.push(
      `${payee[0].toUpperCase()}${payee.slice(1)} received ${usdc(e.paid)} USDC, paid by the contract straight to the payee. ${who} received nothing and their turn is used up.` +
        (kept > 0n ? ` The other ${usdc(kept)} USDC was not paid out: it is locked as ${who}’s collateral and returned at the end.` : ""),
    );
    const lockedNow = locked?.[e.requester ?? -1];
    if (lockedNow !== undefined)
      lines.push(`Protection: ${who} now has ${usdc(lockedNow)} USDC locked, which covers every payment they still owe, so the circle stays whole even if ${who} stops paying.`);
  } else {
    lines.push(`The request ended as “${e?.status ?? "unknown"}”. No money moved to the payee.`);
  }
  return lines;
}
