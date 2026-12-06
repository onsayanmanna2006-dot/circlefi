// Reads USD -> local-currency rates from Reflector's FX oracle (SEP-40) so the UI can show
// "100 USDC ≈ ₹9,299". Lookup order per currency: testnet FX oracle -> mainnet FX oracle -> static fallback.
import { Contract, Account, Networks, TransactionBuilder, BASE_FEE, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";

type Feed = { name: "reflector-testnet" | "reflector-mainnet"; contract: string; rpcUrl: string; passphrase: string };

export const FEEDS: Feed[] = [
  { name: "reflector-testnet", contract: "CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W",
    rpcUrl: "https://soroban-testnet.stellar.org", passphrase: Networks.TESTNET },
  { name: "reflector-mainnet", contract: "CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC",
    rpcUrl: "https://soroban-rpc.mainnet.stellar.gateway.fm", passphrase: Networks.PUBLIC },
];

/** Indicative snapshot of the mainnet FX oracle (2026-12-06). Used only if every oracle call fails. */
export const FALLBACK_PER_USD: Record<string, number> = { INR: 92.99, TRY: 50.99, CLP: 1032.0 };

export const SYMBOLS: Record<string, { symbol: string; locale: string }> = {
  INR: { symbol: "₹", locale: "en-IN" }, TRY: { symbol: "₺", locale: "tr-TR" }, CLP: { symbol: "CLP$", locale: "es-CL" },
};

export type FxQuote = {
  currency: string;
  perUsd: number;                                   // units of `currency` per 1 USD (≈ 1 USDC)
  source: Feed["name"] | "fallback";
  asOf?: Date;                                      // oracle timestamp; undefined for fallback
};

// Read-only simulation never needs a real account; this is the all-zero public key.
const SIM_ACCOUNT = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

async function call(feed: Feed, method: string, ...args: xdr.ScVal[]): Promise<unknown> {
  const server = new rpc.Server(feed.rpcUrl);
  const tx = new TransactionBuilder(new Account(SIM_ACCOUNT, "0"), { fee: BASE_FEE, networkPassphrase: feed.passphrase })
    .addOperation(new Contract(feed.contract).call(method, ...args)).setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) throw new Error(`${feed.name}.${method} failed`);
  return scValToNative(sim.result.retval);
}

const asset = (code: string) => xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol(code)]);

/** Which currency codes this oracle can price (its `assets()` list). */
export async function supportedPairs(feed: Feed): Promise<string[]> {
  const list = (await call(feed, "assets")) as unknown[];
  return list.map((a) => (Array.isArray(a) ? String(a[1]) : String(a)));
}

async function fromFeed(feed: Feed, currency: string): Promise<FxQuote | null> {
  const [last, decimals] = await Promise.all([
    call(feed, "lastprice", asset(currency)) as Promise<{ price: bigint; timestamp: bigint } | null | undefined>,
    call(feed, "decimals") as Promise<number>,
  ]);
  if (!last) return null;                                       // pair not supported by this oracle
  const usdPerUnit = Number(last.price) / 10 ** decimals;       // oracle quotes USD per 1 unit of currency
  return { currency, perUsd: 1 / usdPerUnit, source: feed.name, asOf: new Date(Number(last.timestamp) * 1000) };
}

export async function usdTo(currency: string): Promise<FxQuote> {
  const code = currency.toUpperCase();
  for (const feed of FEEDS) {
    try {
      const q = await fromFeed(feed, code);
      if (q) return q;
    } catch { /* feed down: try the next one */ }
  }
  const perUsd = FALLBACK_PER_USD[code];
  if (!perUsd) throw new Error(`No Reflector or fallback rate for USD->${code}`);
  return { currency: code, perUsd, source: "fallback" };
}

export const usdToAll = (codes = ["INR", "TRY", "CLP"]) => Promise.all(codes.map(usdTo));

/** "100 USDC ≈ ₹9,299" (adds "(indicative)" when the rate is the static fallback). */
export function formatApprox(usdc: number, q: FxQuote): string {
  const meta = SYMBOLS[q.currency] ?? { symbol: q.currency + " ", locale: "en-US" };
  const value = Math.round(usdc * q.perUsd).toLocaleString(meta.locale);
  return `${usdc} USDC ≈ ${meta.symbol}${value}${q.source === "fallback" ? " (indicative)" : ""}`;
}
