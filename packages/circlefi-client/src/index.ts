import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}


export const networks = {
  testnet: {
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: "CCXOA6ZWFAW4TF4FN7DENDLCYO7CIXGOEYMGHIFT4PISIIUA5S4D2LBR",
  }
} as const

export const Errors = {
  1: {message:"NotFound"},
  2: {message:"BadParams"},
  3: {message:"NotOpen"},
  4: {message:"AlreadyJoined"},
  5: {message:"NotActive"},
  6: {message:"NotMember"},
  7: {message:"AlreadyPaid"},
  8: {message:"TooLate"},
  9: {message:"TooEarly"},
  10: {message:"NotDone"},
  11: {message:"NothingToWithdraw"},
  /**
   * Fixed order: only the last joiner may leave, otherwise later members' positions would shift.
   */
  12: {message:"NotLast"},
  13: {message:"NotBidMode"},
  14: {message:"BidTooLow"},
  15: {message:"AlreadyWon"},
  16: {message:"BidClosed"}
}


export interface Circle {
  amount: i128;
  bid_amt: i128;
  /**
 * Current best bid of this round (Bid mode).
 */
bid_who: Option<string>;
  /**
 * Bid mode: bids are accepted during the first `bid_window` seconds of each round.
 */
bid_window: u64;
  deadline: u64;
  /**
 * Everyone who missed at least one round.
 */
defaulted: Array<string>;
  locked: Map<string, i128>;
  /**
 * Join order.
 */
members: Array<string>;
  mode: PayoutMode;
  paid: Array<string>;
  period: u64;
  /**
 * 0-based index of the round being played. The winner of round r holds position r + 1.
 */
round: u32;
  size: u32;
  status: Status;
  token: string;
  /**
 * Members who already received the pot, in payout order.
 */
winners: Array<string>;
}

export type Status = {tag: "Open", values: void} | {tag: "Active", values: void} | {tag: "Done", values: void};

/**
 * How the pot winner is chosen each round.
 */
export type PayoutMode = {tag: "Fixed", values: void} | {tag: "Random", values: void} | {tag: "Bid", values: void};


/**
 * On-chain savings credit history.
 */
export interface Reputation {
  circles_completed: u32;
  defaults: u32;
  rounds_paid_on_time: u32;
}


/**
 * What happened in a finished round.
 */
export interface RoundRecord {
  /**
 * Total collateral taken to cover missed payments.
 */
covered: i128;
  defaulted: Array<string>;
  discount: i128;
  /**
 * Gross pot (paid contributions + collateral used).
 */
pot: i128;
  winner: string;
}

export interface Client {
  /**
   * Construct and simulate a bid transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Bid mode: offer a discount (0 < discount <= full pot) for winning this round's pot.
   * Only members who have not received the pot yet; must beat the current bid, so ties go
   * to the earliest bid.
   */
  bid: ({id, member, discount}: {id: u32, member: string, discount: i128}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a get transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get: ({id}: {id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Circle>>

  /**
   * Construct and simulate a join transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Fixed order locks the collateral of the member's seat. Random and Bid do not know the
   * position yet, so they lock the worst case (position 1); the extra comes back on winning.
   */
  join: ({id, member}: {id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a list transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Up to `limit` (max 50) circles with id >= `start`, oldest first. Ids begin at 1.
   * The UI filters by `status` (e.g. Open) and pages by passing last id + 1.
   */
  list: ({start, limit}: {start: u32, limit: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Array<readonly [u32, Circle]>>>

  /**
   * Construct and simulate a leave transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * While the circle is still Open, a member can leave and get their collateral back.
   * In Fixed order only the last joiner can, so nobody's seat (and collateral) shifts.
   */
  leave: ({id, member}: {id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a create transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * `bid_window` only matters in Bid mode (1..=period seconds); it is ignored otherwise.
   */
  create: ({creator, token, amount, size, period, mode, bid_window}: {creator: string, token: string, amount: i128, size: u32, period: u64, mode: PayoutMode, bid_window: u64}, options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a payout transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Anyone can call once everyone has paid or the round deadline has passed (and, in Bid
   * mode, the bid window is closed). A missed contribution is taken from the defaulter's
   * collateral, so the pot is full as long as that collateral lasts.
   */
  payout: ({id}: {id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<string>>

  /**
   * Construct and simulate a withdraw transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * After the circle is Done, returns whatever collateral was not used.
   */
  withdraw: ({id, member}: {id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<i128>>

  /**
   * Construct and simulate a contribute transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  contribute: ({id, member}: {id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a reputation transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Savings credit history of an address; all zeros if it has never taken part.
   */
  reputation: ({who}: {who: string}, options?: MethodOptions) => Promise<AssembledTransaction<Reputation>>

  /**
   * Construct and simulate a round_info transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Result of a finished round (0-based). Panics with NotFound while it is still running.
   */
  round_info: ({id, round}: {id: u32, round: u32}, options?: MethodOptions) => Promise<AssembledTransaction<RoundRecord>>

  /**
   * Construct and simulate a required_collateral transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Collateral for the member who receives the pot at `position` (1-based): the payments
   * they still owe afterwards, `amount * (size - position)`. The last receiver locks 0.
   */
  required_collateral: ({id, position}: {id: u32, position: u32}, options?: MethodOptions) => Promise<AssembledTransaction<i128>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(null, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAAEAAAAAAAAAAITm90Rm91bmQAAAABAAAAAAAAAAlCYWRQYXJhbXMAAAAAAAACAAAAAAAAAAdOb3RPcGVuAAAAAAMAAAAAAAAADUFscmVhZHlKb2luZWQAAAAAAAAEAAAAAAAAAAlOb3RBY3RpdmUAAAAAAAAFAAAAAAAAAAlOb3RNZW1iZXIAAAAAAAAGAAAAAAAAAAtBbHJlYWR5UGFpZAAAAAAHAAAAAAAAAAdUb29MYXRlAAAAAAgAAAAAAAAACFRvb0Vhcmx5AAAACQAAAAAAAAAHTm90RG9uZQAAAAAKAAAAAAAAABFOb3RoaW5nVG9XaXRoZHJhdwAAAAAAAAsAAABcRml4ZWQgb3JkZXI6IG9ubHkgdGhlIGxhc3Qgam9pbmVyIG1heSBsZWF2ZSwgb3RoZXJ3aXNlIGxhdGVyIG1lbWJlcnMnIHBvc2l0aW9ucyB3b3VsZCBzaGlmdC4AAAAHTm90TGFzdAAAAAAMAAAAAAAAAApOb3RCaWRNb2RlAAAAAAANAAAAAAAAAAlCaWRUb29Mb3cAAAAAAAAOAAAAAAAAAApBbHJlYWR5V29uAAAAAAAPAAAAAAAAAAlCaWRDbG9zZWQAAAAAAAAQ",
        "AAAAAQAAAAAAAAAAAAAABkNpcmNsZQAAAAAAEAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAAdiaWRfYW10AAAAAAsAAAAqQ3VycmVudCBiZXN0IGJpZCBvZiB0aGlzIHJvdW5kIChCaWQgbW9kZSkuAAAAAAAHYmlkX3dobwAAAAPoAAAAEwAAAFBCaWQgbW9kZTogYmlkcyBhcmUgYWNjZXB0ZWQgZHVyaW5nIHRoZSBmaXJzdCBgYmlkX3dpbmRvd2Agc2Vjb25kcyBvZiBlYWNoIHJvdW5kLgAAAApiaWRfd2luZG93AAAAAAAGAAAAAAAAAAhkZWFkbGluZQAAAAYAAAAnRXZlcnlvbmUgd2hvIG1pc3NlZCBhdCBsZWFzdCBvbmUgcm91bmQuAAAAAAlkZWZhdWx0ZWQAAAAAAAPqAAAAEwAAAAAAAAAGbG9ja2VkAAAAAAPsAAAAEwAAAAsAAAALSm9pbiBvcmRlci4AAAAAB21lbWJlcnMAAAAD6gAAABMAAAAAAAAABG1vZGUAAAfQAAAAClBheW91dE1vZGUAAAAAAAAAAAAEcGFpZAAAA+oAAAATAAAAAAAAAAZwZXJpb2QAAAAAAAYAAABUMC1iYXNlZCBpbmRleCBvZiB0aGUgcm91bmQgYmVpbmcgcGxheWVkLiBUaGUgd2lubmVyIG9mIHJvdW5kIHIgaG9sZHMgcG9zaXRpb24gciArIDEuAAAABXJvdW5kAAAAAAAABAAAAAAAAAAEc2l6ZQAAAAQAAAAAAAAABnN0YXR1cwAAAAAH0AAAAAZTdGF0dXMAAAAAAAAAAAAFdG9rZW4AAAAAAAATAAAANk1lbWJlcnMgd2hvIGFscmVhZHkgcmVjZWl2ZWQgdGhlIHBvdCwgaW4gcGF5b3V0IG9yZGVyLgAAAAAAB3dpbm5lcnMAAAAD6gAAABM=",
        "AAAAAgAAAAAAAAAAAAAABlN0YXR1cwAAAAAAAwAAAAAAAAAAAAAABE9wZW4AAAAAAAAAAAAAAAZBY3RpdmUAAAAAAAAAAAAAAAAABERvbmU=",
        "AAAAAgAAAChIb3cgdGhlIHBvdCB3aW5uZXIgaXMgY2hvc2VuIGVhY2ggcm91bmQuAAAAAAAAAApQYXlvdXRNb2RlAAAAAAADAAAAAAAAAAtKb2luIG9yZGVyLgAAAAAFRml4ZWQAAAAAAAAAAAAAKFNvcm9iYW4gUFJORyBhbW9uZyBtZW1iZXJzIG5vdCB5ZXQgcGFpZC4AAAAGUmFuZG9tAAAAAAAAAAAAf0NoaXQtZnVuZCBhdWN0aW9uOiB0aGUgaGlnaGVzdCBkaXNjb3VudCB3aW5zIHRoZSBwb3QgbWludXMgdGhlIGRpc2NvdW50LAp0aGUgZGlzY291bnQgaXMgc3BsaXQgZXF1YWxseSBhbW9uZyBhbGwgb3RoZXIgbWVtYmVycy4AAAAAA0JpZAA=",
        "AAAAAQAAACBPbi1jaGFpbiBzYXZpbmdzIGNyZWRpdCBoaXN0b3J5LgAAAAAAAAAKUmVwdXRhdGlvbgAAAAAAAwAAAAAAAAARY2lyY2xlc19jb21wbGV0ZWQAAAAAAAAEAAAAAAAAAAhkZWZhdWx0cwAAAAQAAAAAAAAAE3JvdW5kc19wYWlkX29uX3RpbWUAAAAABA==",
        "AAAAAQAAACJXaGF0IGhhcHBlbmVkIGluIGEgZmluaXNoZWQgcm91bmQuAAAAAAAAAAAAC1JvdW5kUmVjb3JkAAAAAAUAAAAwVG90YWwgY29sbGF0ZXJhbCB0YWtlbiB0byBjb3ZlciBtaXNzZWQgcGF5bWVudHMuAAAAB2NvdmVyZWQAAAAACwAAAAAAAAAJZGVmYXVsdGVkAAAAAAAD6gAAABMAAAAAAAAACGRpc2NvdW50AAAACwAAADFHcm9zcyBwb3QgKHBhaWQgY29udHJpYnV0aW9ucyArIGNvbGxhdGVyYWwgdXNlZCkuAAAAAAAAA3BvdAAAAAALAAAAAAAAAAZ3aW5uZXIAAAAAABM=",
        "AAAAAAAAAL5CaWQgbW9kZTogb2ZmZXIgYSBkaXNjb3VudCAoMCA8IGRpc2NvdW50IDw9IGZ1bGwgcG90KSBmb3Igd2lubmluZyB0aGlzIHJvdW5kJ3MgcG90LgpPbmx5IG1lbWJlcnMgd2hvIGhhdmUgbm90IHJlY2VpdmVkIHRoZSBwb3QgeWV0OyBtdXN0IGJlYXQgdGhlIGN1cnJlbnQgYmlkLCBzbyB0aWVzIGdvCnRvIHRoZSBlYXJsaWVzdCBiaWQuAAAAAAADYmlkAAAAAAMAAAAAAAAAAmlkAAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAAAAAACGRpc2NvdW50AAAACwAAAAA=",
        "AAAAAAAAAAAAAAADZ2V0AAAAAAEAAAAAAAAAAmlkAAAAAAAEAAAAAQAAB9AAAAAGQ2lyY2xlAAA=",
        "AAAAAAAAAK5GaXhlZCBvcmRlciBsb2NrcyB0aGUgY29sbGF0ZXJhbCBvZiB0aGUgbWVtYmVyJ3Mgc2VhdC4gUmFuZG9tIGFuZCBCaWQgZG8gbm90IGtub3cgdGhlCnBvc2l0aW9uIHlldCwgc28gdGhleSBsb2NrIHRoZSB3b3JzdCBjYXNlIChwb3NpdGlvbiAxKTsgdGhlIGV4dHJhIGNvbWVzIGJhY2sgb24gd2lubmluZy4AAAAAAARqb2luAAAAAgAAAAAAAAACaWQAAAAAAAQAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAA=",
        "AAAAAAAAAJlVcCB0byBgbGltaXRgIChtYXggNTApIGNpcmNsZXMgd2l0aCBpZCA+PSBgc3RhcnRgLCBvbGRlc3QgZmlyc3QuIElkcyBiZWdpbiBhdCAxLgpUaGUgVUkgZmlsdGVycyBieSBgc3RhdHVzYCAoZS5nLiBPcGVuKSBhbmQgcGFnZXMgYnkgcGFzc2luZyBsYXN0IGlkICsgMS4AAAAAAAAEbGlzdAAAAAIAAAAAAAAABXN0YXJ0AAAAAAAABAAAAAAAAAAFbGltaXQAAAAAAAAEAAAAAQAAA+oAAAPtAAAAAgAAAAQAAAfQAAAABkNpcmNsZQAA",
        "AAAAAAAAAKRXaGlsZSB0aGUgY2lyY2xlIGlzIHN0aWxsIE9wZW4sIGEgbWVtYmVyIGNhbiBsZWF2ZSBhbmQgZ2V0IHRoZWlyIGNvbGxhdGVyYWwgYmFjay4KSW4gRml4ZWQgb3JkZXIgb25seSB0aGUgbGFzdCBqb2luZXIgY2FuLCBzbyBub2JvZHkncyBzZWF0IChhbmQgY29sbGF0ZXJhbCkgc2hpZnRzLgAAAAVsZWF2ZQAAAAAAAAIAAAAAAAAAAmlkAAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAA",
        "AAAAAAAAAFRgYmlkX3dpbmRvd2Agb25seSBtYXR0ZXJzIGluIEJpZCBtb2RlICgxLi49cGVyaW9kIHNlY29uZHMpOyBpdCBpcyBpZ25vcmVkIG90aGVyd2lzZS4AAAAGY3JlYXRlAAAAAAAHAAAAAAAAAAdjcmVhdG9yAAAAABMAAAAAAAAABXRva2VuAAAAAAAAEwAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAARzaXplAAAABAAAAAAAAAAGcGVyaW9kAAAAAAAGAAAAAAAAAARtb2RlAAAH0AAAAApQYXlvdXRNb2RlAAAAAAAAAAAACmJpZF93aW5kb3cAAAAAAAYAAAABAAAABA==",
        "AAAAAAAAAOpBbnlvbmUgY2FuIGNhbGwgb25jZSBldmVyeW9uZSBoYXMgcGFpZCBvciB0aGUgcm91bmQgZGVhZGxpbmUgaGFzIHBhc3NlZCAoYW5kLCBpbiBCaWQKbW9kZSwgdGhlIGJpZCB3aW5kb3cgaXMgY2xvc2VkKS4gQSBtaXNzZWQgY29udHJpYnV0aW9uIGlzIHRha2VuIGZyb20gdGhlIGRlZmF1bHRlcidzCmNvbGxhdGVyYWwsIHNvIHRoZSBwb3QgaXMgZnVsbCBhcyBsb25nIGFzIHRoYXQgY29sbGF0ZXJhbCBsYXN0cy4AAAAAAAZwYXlvdXQAAAAAAAEAAAAAAAAAAmlkAAAAAAAEAAAAAQAAABM=",
        "AAAAAAAAAENBZnRlciB0aGUgY2lyY2xlIGlzIERvbmUsIHJldHVybnMgd2hhdGV2ZXIgY29sbGF0ZXJhbCB3YXMgbm90IHVzZWQuAAAAAAh3aXRoZHJhdwAAAAIAAAAAAAAAAmlkAAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAABAAAACw==",
        "AAAAAAAAAAAAAAAKY29udHJpYnV0ZQAAAAAAAgAAAAAAAAACaWQAAAAAAAQAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAA=",
        "AAAAAAAAAEtTYXZpbmdzIGNyZWRpdCBoaXN0b3J5IG9mIGFuIGFkZHJlc3M7IGFsbCB6ZXJvcyBpZiBpdCBoYXMgbmV2ZXIgdGFrZW4gcGFydC4AAAAACnJlcHV0YXRpb24AAAAAAAEAAAAAAAAAA3dobwAAAAATAAAAAQAAB9AAAAAKUmVwdXRhdGlvbgAA",
        "AAAAAAAAAFVSZXN1bHQgb2YgYSBmaW5pc2hlZCByb3VuZCAoMC1iYXNlZCkuIFBhbmljcyB3aXRoIE5vdEZvdW5kIHdoaWxlIGl0IGlzIHN0aWxsIHJ1bm5pbmcuAAAAAAAACnJvdW5kX2luZm8AAAAAAAIAAAAAAAAAAmlkAAAAAAAEAAAAAAAAAAVyb3VuZAAAAAAAAAQAAAABAAAH0AAAAAtSb3VuZFJlY29yZAA=",
        "AAAAAAAAAKhDb2xsYXRlcmFsIGZvciB0aGUgbWVtYmVyIHdobyByZWNlaXZlcyB0aGUgcG90IGF0IGBwb3NpdGlvbmAgKDEtYmFzZWQpOiB0aGUgcGF5bWVudHMKdGhleSBzdGlsbCBvd2UgYWZ0ZXJ3YXJkcywgYGFtb3VudCAqIChzaXplIC0gcG9zaXRpb24pYC4gVGhlIGxhc3QgcmVjZWl2ZXIgbG9ja3MgMC4AAAATcmVxdWlyZWRfY29sbGF0ZXJhbAAAAAACAAAAAAAAAAJpZAAAAAAABAAAAAAAAAAIcG9zaXRpb24AAAAEAAAAAQAAAAs=" ]),
      options
    )
  }
  public readonly fromJSON = {
    bid: this.txFromJSON<null>,
        get: this.txFromJSON<Circle>,
        join: this.txFromJSON<null>,
        list: this.txFromJSON<Array<readonly [u32, Circle]>>,
        leave: this.txFromJSON<null>,
        create: this.txFromJSON<u32>,
        payout: this.txFromJSON<string>,
        withdraw: this.txFromJSON<i128>,
        contribute: this.txFromJSON<null>,
        reputation: this.txFromJSON<Reputation>,
        round_info: this.txFromJSON<RoundRecord>,
        required_collateral: this.txFromJSON<i128>
  }
}