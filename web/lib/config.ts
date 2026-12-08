// Every value here is public (testnet ids and URLs), so it is safe in the browser bundle.
export const MOCK = process.env.NEXT_PUBLIC_MOCK !== "false";

export const NETWORK = {
  rpcUrl: process.env.NEXT_PUBLIC_RPC_URL || "https://soroban-testnet.stellar.org",
  passphrase: process.env.NEXT_PUBLIC_NETWORK_PASSPHRASE || "Test SDF Network ; September 2015",
  contractId: process.env.NEXT_PUBLIC_CONTRACT_ID || "",
  tokenId: process.env.NEXT_PUBLIC_TOKEN_ID || "",
};

export const EXPLORER = "https://stellar.expert/explorer/testnet";
export const txUrl = (hash: string) => `${EXPLORER}/tx/${hash}`;
export const accountUrl = (address: string) => `${EXPLORER}/account/${address}`;
export const contractUrl = (id: string) => `${EXPLORER}/contract/${id}`;

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://circlefi-lyart.vercel.app";
