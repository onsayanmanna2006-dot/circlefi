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
