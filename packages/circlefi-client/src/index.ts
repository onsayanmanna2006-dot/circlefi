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
    contractId: "CCV2IDRT7Z3OOD6RMFAQ7YF5ULKL3YRY3KLJOD5O4SGBSAM45HZBYV6M",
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
  11: {message:"NothingToWithdraw"}
}


export interface Circle {
  amount: i128;
  collateral: i128;
  deadline: u64;
  defaulted: Array<string>;
  locked: Map<string, i128>;
  members: Array<string>;
  paid: Array<string>;
  period: u64;
  /**
 * 0-based index of the round being played; also the index of the winning member.
 */
round: u32;
  size: u32;
  status: Status;
  token: string;
}

export type Status = {tag: "Open", values: void} | {tag: "Active", values: void} | {tag: "Done", values: void};

export interface Client {
  /**
   * Construct and simulate a get transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  get: ({id}: {id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Circle>>

  /**
   * Construct and simulate a join transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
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
   * Join order of the remaining members is preserved.
   */
  leave: ({id, member}: {id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

  /**
   * Construct and simulate a create transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  create: ({creator, token, amount, collateral, size, period}: {creator: string, token: string, amount: i128, collateral: i128, size: u32, period: u64}, options?: MethodOptions) => Promise<AssembledTransaction<u32>>

  /**
   * Construct and simulate a payout transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Anyone can call once everyone has paid or the round deadline has passed.
   * Missing contributions are covered from the defaulter's collateral (as far as it goes).
   */
  payout: ({id}: {id: u32}, options?: MethodOptions) => Promise<AssembledTransaction<string>>

  /**
   * Construct and simulate a withdraw transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * After the circle is Done, returns whatever collateral was not slashed.
   */
  withdraw: ({id, member}: {id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<i128>>

  /**
   * Construct and simulate a contribute transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   */
  contribute: ({id, member}: {id: u32, member: string}, options?: MethodOptions) => Promise<AssembledTransaction<null>>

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
      new ContractSpec([ "AAAABAAAAAAAAAAAAAAABUVycm9yAAAAAAAACwAAAAAAAAAITm90Rm91bmQAAAABAAAAAAAAAAlCYWRQYXJhbXMAAAAAAAACAAAAAAAAAAdOb3RPcGVuAAAAAAMAAAAAAAAADUFscmVhZHlKb2luZWQAAAAAAAAEAAAAAAAAAAlOb3RBY3RpdmUAAAAAAAAFAAAAAAAAAAlOb3RNZW1iZXIAAAAAAAAGAAAAAAAAAAtBbHJlYWR5UGFpZAAAAAAHAAAAAAAAAAdUb29MYXRlAAAAAAgAAAAAAAAACFRvb0Vhcmx5AAAACQAAAAAAAAAHTm90RG9uZQAAAAAKAAAAAAAAABFOb3RoaW5nVG9XaXRoZHJhdwAAAAAAAAs=",
        "AAAAAQAAAAAAAAAAAAAABkNpcmNsZQAAAAAADAAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAApjb2xsYXRlcmFsAAAAAAALAAAAAAAAAAhkZWFkbGluZQAAAAYAAAAAAAAACWRlZmF1bHRlZAAAAAAAA+oAAAATAAAAAAAAAAZsb2NrZWQAAAAAA+wAAAATAAAACwAAAAAAAAAHbWVtYmVycwAAAAPqAAAAEwAAAAAAAAAEcGFpZAAAA+oAAAATAAAAAAAAAAZwZXJpb2QAAAAAAAYAAABOMC1iYXNlZCBpbmRleCBvZiB0aGUgcm91bmQgYmVpbmcgcGxheWVkOyBhbHNvIHRoZSBpbmRleCBvZiB0aGUgd2lubmluZyBtZW1iZXIuAAAAAAAFcm91bmQAAAAAAAAEAAAAAAAAAARzaXplAAAABAAAAAAAAAAGc3RhdHVzAAAAAAfQAAAABlN0YXR1cwAAAAAAAAAAAAV0b2tlbgAAAAAAABM=",
        "AAAAAgAAAAAAAAAAAAAABlN0YXR1cwAAAAAAAwAAAAAAAAAAAAAABE9wZW4AAAAAAAAAAAAAAAZBY3RpdmUAAAAAAAAAAAAAAAAABERvbmU=",
        "AAAAAAAAAAAAAAADZ2V0AAAAAAEAAAAAAAAAAmlkAAAAAAAEAAAAAQAAB9AAAAAGQ2lyY2xlAAA=",
        "AAAAAAAAAAAAAAAEam9pbgAAAAIAAAAAAAAAAmlkAAAAAAAEAAAAAAAAAAZtZW1iZXIAAAAAABMAAAAA",
        "AAAAAAAAAJlVcCB0byBgbGltaXRgIChtYXggNTApIGNpcmNsZXMgd2l0aCBpZCA+PSBgc3RhcnRgLCBvbGRlc3QgZmlyc3QuIElkcyBiZWdpbiBhdCAxLgpUaGUgVUkgZmlsdGVycyBieSBgc3RhdHVzYCAoZS5nLiBPcGVuKSBhbmQgcGFnZXMgYnkgcGFzc2luZyBsYXN0IGlkICsgMS4AAAAAAAAEbGlzdAAAAAIAAAAAAAAABXN0YXJ0AAAAAAAABAAAAAAAAAAFbGltaXQAAAAAAAAEAAAAAQAAA+oAAAPtAAAAAgAAAAQAAAfQAAAABkNpcmNsZQAA",
        "AAAAAAAAAINXaGlsZSB0aGUgY2lyY2xlIGlzIHN0aWxsIE9wZW4sIGEgbWVtYmVyIGNhbiBsZWF2ZSBhbmQgZ2V0IHRoZWlyIGNvbGxhdGVyYWwgYmFjay4KSm9pbiBvcmRlciBvZiB0aGUgcmVtYWluaW5nIG1lbWJlcnMgaXMgcHJlc2VydmVkLgAAAAAFbGVhdmUAAAAAAAACAAAAAAAAAAJpZAAAAAAABAAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAA==",
        "AAAAAAAAAAAAAAAGY3JlYXRlAAAAAAAGAAAAAAAAAAdjcmVhdG9yAAAAABMAAAAAAAAABXRva2VuAAAAAAAAEwAAAAAAAAAGYW1vdW50AAAAAAALAAAAAAAAAApjb2xsYXRlcmFsAAAAAAALAAAAAAAAAARzaXplAAAABAAAAAAAAAAGcGVyaW9kAAAAAAAGAAAAAQAAAAQ=",
        "AAAAAAAAAJ9BbnlvbmUgY2FuIGNhbGwgb25jZSBldmVyeW9uZSBoYXMgcGFpZCBvciB0aGUgcm91bmQgZGVhZGxpbmUgaGFzIHBhc3NlZC4KTWlzc2luZyBjb250cmlidXRpb25zIGFyZSBjb3ZlcmVkIGZyb20gdGhlIGRlZmF1bHRlcidzIGNvbGxhdGVyYWwgKGFzIGZhciBhcyBpdCBnb2VzKS4AAAAABnBheW91dAAAAAAAAQAAAAAAAAACaWQAAAAAAAQAAAABAAAAEw==",
        "AAAAAAAAAEZBZnRlciB0aGUgY2lyY2xlIGlzIERvbmUsIHJldHVybnMgd2hhdGV2ZXIgY29sbGF0ZXJhbCB3YXMgbm90IHNsYXNoZWQuAAAAAAAId2l0aGRyYXcAAAACAAAAAAAAAAJpZAAAAAAABAAAAAAAAAAGbWVtYmVyAAAAAAATAAAAAQAAAAs=",
        "AAAAAAAAAAAAAAAKY29udHJpYnV0ZQAAAAAAAgAAAAAAAAACaWQAAAAAAAQAAAAAAAAABm1lbWJlcgAAAAAAEwAAAAA=" ]),
      options
    )
  }
  public readonly fromJSON = {
    get: this.txFromJSON<Circle>,
        join: this.txFromJSON<null>,
        list: this.txFromJSON<Array<readonly [u32, Circle]>>,
        leave: this.txFromJSON<null>,
        create: this.txFromJSON<u32>,
        payout: this.txFromJSON<string>,
        withdraw: this.txFromJSON<i128>,
        contribute: this.txFromJSON<null>
  }
}