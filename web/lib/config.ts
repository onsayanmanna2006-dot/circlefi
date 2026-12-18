// Every value here is public (testnet ids and URLs), so it is safe in the browser bundle.
export const MOCK = process.env.NEXT_PUBLIC_MOCK !== "false";

export const NETWORK = {
  rpcUrl: process.env.NEXT_PUBLIC_RPC_URL || "https://soroban-testnet.stellar.org",
  passphrase: process.env.NEXT_PUBLIC_NETWORK_PASSPHRASE || "Test SDF Network ; September 2015",
  contractId: process.env.NEXT_PUBLIC_CONTRACT_ID || "CCWVLPJ2MI7RHZI5TNY66SPNU5QKUONZ3TWGMCFOKS2VZA6WVUKUEOLJ",
  tokenId: process.env.NEXT_PUBLIC_TOKEN_ID || "CBJO6X65CIVHPBM4SQ3FZXD7ZOXJUKUG6HSOHS7UB3MPFSC376AXJ3QK",
};

/** The original deployment (bidding demo, 11 transactions). Kept as history source for the current contract. */
export const ORIGINAL_CONTRACT_ID = "CCXOA6ZWFAW4TF4FN7DENDLCYO7CIXGOEYMGHIFT4PISIIUA5S4D2LBR";

export const EXPLORER = "https://stellar.expert/explorer/testnet";
export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`;
export const accountUrl = (address: string) => `${EXPLORER}/account/${address}`;
export const contractUrl = (id: string) => `${EXPLORER}/contract/${id}`;

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://circlefi-app.vercel.app";
export const GITHUB = "https://github.com/onsayanmanna2006-dot/circlefi";

/** Feature flags, OFF unless named in NEXT_PUBLIC_FEATURES (comma separated): "gold", "emergency", "escrow" (escrow also needs the server-side Trustless Work key). */
const ON = (process.env.NEXT_PUBLIC_FEATURES ?? "").split(",").map((x) => x.trim());
export const FEATURES = { gold: ON.includes("gold"), emergency: ON.includes("emergency"), escrow: ON.includes("escrow") };

/**
 * Emergency payout by vote lives in a separate contract (circle_v3) so the live demo contract is never touched.
 * Only used when the "emergency" feature is on. The payee is a public testnet account with a tUSDC trustline.
 */
export const EMERGENCY = {
  contractId: process.env.NEXT_PUBLIC_EMERGENCY_CONTRACT_ID || "CA3IGTFSFZ3MIJYPEFVGUVUARTKFQCURBZV4J3RZURNI4ZC625PACRVJ",
  payee: "GDHGXRUEEYPTS5FRUBR4NF245Y2GW2SGB6JIREVR66UVSG4CYRNDDKSU",
  payeeName: "the clinic",
};
