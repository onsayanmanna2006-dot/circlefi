// Freighter wallet access. In MOCK mode the app uses a demo address and never opens Freighter.
import { getAddress, getNetworkDetails, isConnected, requestAccess, signTransaction } from "@stellar/freighter-api";
import { CircleFiError, TxCancelled } from "./circlefi";
import { MOCK, NETWORK } from "./config";
import { DEMO_ADDRESS } from "./mock-people";

export async function freighterInstalled(): Promise<boolean> {
  if (MOCK) return true;
  try {
    return (await isConnected()).isConnected;
  } catch {
    return false;
  }
}

/** Asks the wallet for access (shows Freighter's prompt the first time). */
export async function connectWallet(): Promise<string> {
  if (MOCK) return DEMO_ADDRESS;
  if (!(await freighterInstalled()))
    throw new CircleFiError("Freighter is not installed. Add it from freighter.app, then reload this page.");
  const res = await requestAccess();
  if (res.error || !res.address) throw new CircleFiError(res.error?.message || "Wallet access was not granted.");
  return res.address;
}

/** The address Freighter already shared with this site, without prompting. */
export async function restoreWallet(): Promise<string | null> {
  if (MOCK) return null;
  try {
    const res = await getAddress();
    return res.address || null;
  } catch {
    return null;
  }
}

export async function signWithFreighter(xdr: string, opts?: { networkPassphrase?: string; address?: string }) {
  const net = await getNetworkDetails();
  if (!net.error && net.networkPassphrase !== NETWORK.passphrase)
    throw new CircleFiError("Freighter is on another network. Switch it to Testnet and try again.");
  const res = await signTransaction(xdr, { networkPassphrase: NETWORK.passphrase, address: opts?.address });
  if (res.error) {
    if (/declin|reject|denied|cancel/i.test(res.error.message ?? "")) throw new TxCancelled();
    throw new CircleFiError(res.error.message ?? "Signing failed.");
  }
  return { signedTxXdr: res.signedTxXdr, signerAddress: res.signerAddress };
}
