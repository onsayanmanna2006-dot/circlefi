"use client";

import { useRef, useState } from "react";
import { circlefi, isMember } from "@/lib/circlefi";
import { formatUnits } from "@/lib/format";
import { useTx } from "@/lib/hooks";
import type { Circle, LeaveResult } from "@/lib/types";
import { TxLink, TxProgress } from "./circle-parts";
import { Check } from "./icons";
import { Button } from "./ui";

interface Snapshot {
  id: number;
  seat: number;
  movingUp: number;
  locked: bigint;
}

/**
 * "Leave this circle" for members of an Open circle, with a confirmation dialog.
 * Stays mounted after a successful leave (when the viewer is no longer a member) so the
 * result can still be read; the trigger itself only shows while leaving is allowed.
 */
export function LeaveCircle({ c, me }: { c: Circle; me: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const tx = useTx<LeaveResult>();
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [result, setResult] = useState<LeaveResult | null>(null);
  const eligible = c.status === "Open" && isMember(c, me);

  const open = () => {
    const seat = c.members.indexOf(me) + 1;
    setSnap({ id: c.id, seat, movingUp: c.members.length - seat, locked: c.locked[me] ?? 0n });
    setResult(null);
    tx.reset();
    dialog.current?.showModal();
  };
  const close = () => {
    if (tx.pending) return; // a signed transaction can't be called back; keep the dialog until it settles
    dialog.current?.close();
  };
  const confirm = async () => {
    const r = await tx.run((on) => circlefi.leave(c.id, me, on));
    if (r.ok) setResult(r.value);
  };

  const done = tx.status === "confirmed" && result !== null;

  return (
    <>
      {eligible && (
        <button onClick={open} className="mt-4 text-sm text-paper-2 underline decoration-line-2 underline-offset-4 transition-colors hover:text-coral hover:decoration-coral">
          Leave this circle
        </button>
      )}

      <dialog
        ref={dialog}
        aria-labelledby="leave-title"
        onCancel={(e) => tx.pending && e.preventDefault()}
        onClick={(e) => e.target === dialog.current && close()}
        className="m-auto w-[min(92vw,30rem)] rounded-[28px] border border-line-2 bg-ink-2 p-0 text-paper shadow-[0_32px_80px_-24px_rgb(0_0_0/0.8)] backdrop:bg-ink/75 backdrop:backdrop-blur-sm"
      >
        {snap && (
          <div className="p-6 sm:p-8">
            {done ? (
              <>
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-verdigris text-ink">
                  <Check />
                </span>
                <h2 id="leave-title" className="display mt-5 text-4xl">You left Circle #{snap.id}</h2>
                <p className="mt-3 leading-relaxed text-paper-2">
                  {result.refunded === null ? (
                    <>The transaction is confirmed on Stellar, but the refund amount couldn’t be read from it. Open the transaction to see the collateral transfer.</>
                  ) : result.refunded > 0n ? (
                    <>
                      <span className="tnum text-paper">{formatUnits(result.refunded)} USDC</span> collateral was returned to your wallet in this transaction.
                    </>
                  ) : (
                    <>You had no collateral locked, so nothing needed to be returned.</>
                  )}
                </p>
                <p className="mt-3 text-sm text-paper-2">
                  Transaction <TxLink hash={tx.hash ?? undefined} />
                </p>
                <Button autoFocus className="mt-7 w-full" onClick={close}>Done</Button>
              </>
            ) : (
              <>
                <h2 id="leave-title" className="display text-4xl">Leave Circle #{snap.id}?</h2>
                <ul className="mt-5 space-y-3 text-[15px] leading-relaxed text-paper-2">
                  <li>
                    You give up seat {snap.seat}.{" "}
                    {snap.movingUp > 0
                      ? `The ${snap.movingUp === 1 ? "member" : `${snap.movingUp} members`} after you move up one seat and receive their pot a round earlier.`
                      : "Nobody else’s turn changes."}
                  </li>
                  <li>
                    {snap.locked > 0n ? (
                      <>
                        The contract returns your <span className="tnum text-paper">{formatUnits(snap.locked)} USDC</span> collateral to this wallet in
                        the same transaction. Only the network fee is spent.
                      </>
                    ) : (
                      "You have no collateral locked in this circle, so nothing is returned."
                    )}
                  </li>
                  <li>You can join again while a seat is open, but you would take the last free seat.</li>
                </ul>

                <TxProgress status={tx.status} hash={tx.hash} error={tx.error} />

                <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row">
                  <Button variant="secondary" autoFocus className="flex-1" onClick={close} disabled={tx.pending}>
                    Stay in the circle
                  </Button>
                  <Button
                    variant="secondary"
                    className="flex-1 border-coral/50 text-coral hover:border-coral hover:bg-coral/10"
                    onClick={() => void confirm()}
                    disabled={tx.pending}
                  >
                    {tx.pending
                      ? tx.status === "signing" ? "Waiting for approval…" : "Submitting…"
                      : tx.status === "failed" || tx.status === "cancelled"
                        ? "Try again"
                        : snap.locked > 0n ? `Leave and get ${formatUnits(snap.locked)} USDC back` : "Leave circle"}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </dialog>
    </>
  );
}
