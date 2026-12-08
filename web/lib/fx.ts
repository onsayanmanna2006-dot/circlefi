// USD -> INR / TRY / CLP from Reflector's FX oracle on testnet (same lookup as packages/circlefi-fx),
// falling back to a dated static snapshot. 1 USDC is treated as 1 USD.
export type Currency = "INR" | "TRY" | "CLP";
export const CURRENCIES: Currency[] = ["INR", "TRY", "CLP"];

export const CULTURE: Record<Currency, string> = { INR: "India", TRY: "Türkiye", CLP: "Chile" };

/** INDICATIVE local units per USD: a snapshot of Reflector's mainnet FX feed on 2026-12-06, used only when the oracle cannot be read. */
export const INDICATIVE_RATES: Record<Currency, number> = { INR: 92.99, TRY: 50.99, CLP: 1032.0 };

export interface Quote {
  perUsd: number;
  source: "reflector" | "fallback";
}

const ORACLE = "CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W";
const SIM_ACCOUNT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

async function fromOracle(code: Currency): Promise<number | null> {
  const sdk = await import("@stellar/stellar-sdk");
  const { Contract, Account, Networks, TransactionBuilder, BASE_FEE, rpc, scValToNative, xdr } = sdk;
  const server = new rpc.Server("https://soroban-testnet.stellar.org");
  const call = async (method: string, ...args: InstanceType<typeof xdr.ScVal>[]) => {
    const tx = new TransactionBuilder(new Account(SIM_ACCOUNT, "0"), { fee: BASE_FEE, networkPassphrase: Networks.TESTNET })
      .addOperation(new Contract(ORACLE).call(method, ...args))
      .setTimeout(30)
      .build();
    const sim = await server.simulateTransaction(tx);
    if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) throw new Error(method);
    return scValToNative(sim.result.retval);
  };
  const asset = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol(code)]);
  const [last, decimals] = await Promise.all([call("lastprice", asset), call("decimals")]);
  if (!last) return null;
  const usdPerUnit = Number(last.price) / 10 ** Number(decimals);
  return usdPerUnit > 0 ? 1 / usdPerUnit : null;
}

const cache = new Map<Currency, Promise<Quote>>();

export function quote(code: Currency): Promise<Quote> {
  if (!cache.has(code)) {
    cache.set(
      code,
      fromOracle(code)
        .then((perUsd) => (perUsd ? { perUsd, source: "reflector" as const } : { perUsd: INDICATIVE_RATES[code], source: "fallback" as const }))
        .catch(() => ({ perUsd: INDICATIVE_RATES[code], source: "fallback" as const })),
    );
  }
  return cache.get(code)!;
}

export const fallbackQuote = (code: Currency): Quote => ({ perUsd: INDICATIVE_RATES[code], source: "fallback" });

/** "CLP 103,200", "TRY 5,099", "INR 9,299": ISO code, never a bare "$" or "₺", whole units. */
export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat("en", { style: "currency", currency, currencyDisplay: "code", maximumFractionDigits: 0 })
    .format(amount)
    .replace(/\u00a0/g, " ");
}

export const formatLocal = (usd: number, code: Currency, q: Quote) => formatMoney(usd * q.perUsd, code);
