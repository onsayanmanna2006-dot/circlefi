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

// The contract has no name field, so an optional circle name lives in this browser only (set on Create).
const NAMES_KEY = "circlefi:circle-names";
const readNames = (): Record<string, string> => {
  try {
    return JSON.parse(localStorage.getItem(NAMES_KEY) ?? "{}");
  } catch {
    return {};
  }
};

/** The name given at creation on this device, else "Circle #n". */
export const circleName = (id: number): string => (typeof window === "undefined" ? "" : readNames()[id]) || `Circle #${id}`;

export function saveCircleName(id: number, name: string) {
  const n = name.trim().slice(0, 40);
  if (n) localStorage.setItem(NAMES_KEY, JSON.stringify({ ...readNames(), [id]: n }));
}
