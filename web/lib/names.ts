import { MOCK } from "./config";
import { shortAddr } from "./format";
import { MOCK_NAMES } from "./mock-people";

/** "You" for the connected wallet, a demo name in MOCK mode, otherwise a short address. */
export function displayName(address: string, me?: string | null): string {
  if (me && address === me) return "You";
  if (MOCK && MOCK_NAMES[address]) return MOCK_NAMES[address];
  return shortAddr(address);
}

/** Two letters for an avatar. */
export function initials(address: string, me?: string | null): string {
  const name = displayName(address, me);
  if (name === "You") return "You";
  if (name.includes("…")) return address.slice(1, 3);
  return name.slice(0, 2);
}

/** A stable hue for an address, kept away from the gold and coral used for state. */
export function hueFor(address: string): number {
  let h = 0;
  for (let i = 0; i < address.length; i++) h = (h * 31 + address.charCodeAt(i)) >>> 0;
  const hues = [18, 150, 175, 200, 215, 265, 300, 330, 95, 120];
  return hues[h % hues.length];
}
