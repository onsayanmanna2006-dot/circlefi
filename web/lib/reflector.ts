// Strict Reflector price read for pay-time quotes: a read-only simulation of `lastprice`, no signing.
// Unlike the display rates in fx.ts there is NO fallback: a missing or stale price throws PriceError.
// Only currencies on Reflector's testnet FX oracle work here (TRY and INR are mainnet-only today).
import { NETWORK } from "./config";

export type Denom = "USD" | "MXN" | "ARS";
export const DENOMS: Denom[] = ["USD", "MXN", "ARS"];

const ORACLE = "CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W"; // Reflector FX, testnet
const MAX_AGE_S = 900; // the feed updates every 300 s; three missed updates is stale
const SIM_ACCOUNT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

export interface PriceQuote {
  code: string;
  /** Local units per 1 USD (1 USDC is treated as 1 USD). */
  perUsd: number;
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
  if (!last) throw new PriceError(`Reflector has no ${code} price.`);
  const at = Number(last.timestamp);
  if (now - at > MAX_AGE_S) throw new PriceError(`The ${code} price is stale (updated ${Math.round((now - at) / 60)} min ago), so payment is blocked.`);
  const usdPerUnit = Number(last.price) / 10 ** Number(decimals);
  if (!(usdPerUnit > 0)) throw new PriceError(`Reflector returned an invalid ${code} price.`);
  return { code, perUsd: 1 / usdPerUnit, at };
}

/** USDC (2 decimals, rounded up so the circle is never under-funded) for a local amount. */
export const usdcFor = (local: number, q: PriceQuote) => Math.ceil((local / q.perUsd) * 100) / 100;
export const localFor = (usdc: number, q: PriceQuote) => usdc * q.perUsd;
export const quoteTime = (q: PriceQuote) => new Date(q.at * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
