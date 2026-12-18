// Strict Reflector price read for pay-time quotes: a read-only simulation of `lastprice`, no signing.
// Unlike the display rates in fx.ts there is NO fallback: a missing or stale price throws PriceError.
// Only currencies on Reflector's testnet FX oracle work here (TRY and INR are mainnet-only today).
import { FEATURES, NETWORK } from "./config";
import { staleReason, stroopsFor, toMilli } from "./price-math";

export type Denom = "USD" | "MXN" | "ARS" | "XAU";
/** XAU = gold, counted in grams (the oracle prices an ounce). Gold is behind the `gold` feature flag. */
export const DENOMS: Denom[] = FEATURES.gold ? ["USD", "MXN", "ARS", "XAU"] : ["USD", "MXN", "ARS"];
export const isGold = (code: string) => code === "XAU";
/** What a quantity is counted in: pesos, or grams of gold. */
export const unitOf = (code: string) => (isGold(code) ? "g of gold" : code);

const ORACLE = "CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W"; // Reflector FX, testnet
const SIM_ACCOUNT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export interface PriceQuote {
  code: string;
  /** Local units per 1 USD (1 USDC is treated as 1 USD). For gold: ounces per USD. */
  perUsd: number;
  /** The oracle's own price (USD per unit, an ounce for gold) as `price / 10^decimals`; strings so it survives JSON. */
  price: string;
  decimals: number;
  /** Unix seconds of the oracle's own price timestamp. */
  at: number;
}

export class PriceError extends Error {}

export async function reflectorQuote(code: string, now = Date.now() / 1000): Promise<PriceQuote> {
  const { Contract, Account, TransactionBuilder, BASE_FEE, rpc, scValToNative, xdr } = await import("@stellar/stellar-sdk");
  const server = new rpc.Server(NETWORK.rpcUrl);
  const call = async (method: string, ...args: InstanceType<typeof xdr.ScVal>[]) => {
    const tx = new TransactionBuilder(new Account(SIM_ACCOUNT, "0"), { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
      .addOperation(new Contract(ORACLE).call(method, ...args))
      .setTimeout(30)
      .build();
    const sim = await server.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) throw new PriceError("The price oracle could not be reached.");
    return scValToNative(sim.result.retval);
  };
  const asset = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol(code)]);
  let last, decimals;
  try {
    [last, decimals] = await Promise.all([call("lastprice", asset), call("decimals")]);
  } catch (e) {
    throw e instanceof PriceError ? e : new PriceError("The price oracle could not be reached.");
  }
  const at = last ? Number(last.timestamp) : undefined;
  const why = staleReason(code, at, now);
  if (why) throw new PriceError(why);
  const usdPerUnit = Number(last.price) / 10 ** Number(decimals);
  if (!(usdPerUnit > 0)) throw new PriceError(`Reflector returned an invalid ${code} price.`);
  return { code, perUsd: 1 / usdPerUnit, price: String(last.price), decimals: Number(decimals), at: at! };
}

/** USDC stroops owed for `amount` pesos (or grams of gold): the one rounding rule, UP to the stroop (see price-math.ts). */
export const usdcStroops = (amount: number, q: PriceQuote) => stroopsFor(toMilli(amount), BigInt(q.price), q.decimals, isGold(q.code));
/** The same in USDC as a number, for display only. */
export const usdcFor = (amount: number, q: PriceQuote) => Number(usdcStroops(amount, q)) / 1e7;
/** How much local value (pesos, or grams) a USDC amount is worth at this price. */
export const localFor = (usdc: number, q: PriceQuote) => (isGold(q.code) ? usdc / usdPerGram(q) : usdc * q.perUsd);
/** Gold only: USDC per gram. */
export const usdPerGram = (q: PriceQuote) => Number(q.price) / 10 ** q.decimals / 31.1035;
export const quoteTime = (q: PriceQuote) => new Date(q.at * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
