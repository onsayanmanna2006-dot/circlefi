export type Status = "Open" | "Active" | "Done";
export type PayoutMode = "Fixed" | "Random" | "Bid";

/** One circle, as `get(id)` returns it, normalised for the UI. Amounts stay in i128 base units (7 decimals). */
export interface Circle {
  id: number;
  token: string;
  amount: bigint;
  size: number;
  /** Seconds per round. */
  period: number;
  mode: PayoutMode;
  /** Bid mode: bids are accepted this many seconds into each round. 0 otherwise. */
  bidWindow: number;
  status: Status;
  /** 0-based round being played. The winner of round r holds seat r + 1. */
  round: number;
  /** Unix seconds; 0 while Open. */
  deadline: number;
  /** Join order. */
  members: string[];
  /** Members who already received the pot, in payout order. */
  winners: string[];
  /** Collateral still locked per member. */
  locked: Record<string, bigint>;
  /** Members who paid the current round. */
  paid: string[];
  /** Members who ever missed a round (cumulative). */
  defaulted: string[];
  /** Bid mode: best bid of the running round. */
  bidWho: string | null;
  bidAmt: bigint;
}

/** A finished round. */
export interface Payout {
  round: number;
  winner: string;
  /** Gross pot: contributions plus collateral used. */
  amount: bigint;
  /** Bid mode: given up by the winner and split among the others. */
  discount: bigint;
  /** Members who missed this round. */
  defaulted: string[];
  /** Collateral taken to cover the missed payments. */
  covered: bigint;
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
  size: number;
  period: number;
  mode: PayoutMode;
  /** Seconds; only used in Bid mode. */
  bidWindow: number;
}

/** Savings credit history, as `reputation(address)` returns it. */
export interface Reputation {
  circlesCompleted: number;
  roundsPaidOnTime: number;
  defaults: number;
}

export interface LeaveResult {
  /**
   * Collateral returned to the member. Live mode sets it only from the token `transfer` event in the
   * confirmed transaction; null means the refund could not be read from that transaction.
   */
  refunded: bigint | null;
}
