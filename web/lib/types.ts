export type Status = "Open" | "Active" | "Done";

/** One circle, as `get(id)` returns it, normalised for the UI. Amounts stay in i128 base units (7 decimals). */
export interface Circle {
  id: number;
  token: string;
  amount: bigint;
  collateral: bigint;
  size: number;
  /** Seconds per round. */
  period: number;
  status: Status;
  /** 0-based round being played; also the index of this round's receiver in `members`. */
  round: number;
  /** Unix seconds; 0 while Open. */
  deadline: number;
  members: string[];
  /** Collateral still locked per member. */
  locked: Record<string, bigint>;
  /** Members who paid the current round. */
  paid: string[];
  /** Members who ever missed a round (cumulative). */
  defaulted: string[];
}

export interface Payout {
  round: number;
  winner: string;
  amount: bigint;
  /** Missing when the event is older than the RPC's event retention. */
  txHash?: string;
  /** Unix seconds, when known. */
  at?: number;
}

export type TxStatus = "idle" | "signing" | "submitting" | "confirmed" | "failed" | "cancelled";
export type OnStatus = (s: TxStatus) => void;

export interface TxResult<T = void> {
  hash: string;
  value: T;
}

export interface CreateParams {
  amount: bigint;
  collateral: bigint;
  size: number;
  period: number;
}

export interface LeaveResult {
  /**
   * Collateral returned to the member. Live mode sets it only from the token `transfer` event in the
   * confirmed transaction; null means the refund could not be read from that transaction.
   */
  refunded: bigint | null;
}
