"use client";

import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { TxProgress } from "@/components/circle-parts";
import { RingStage, type Seat } from "@/components/ring";
import { Minus, Plus, Shield } from "@/components/icons";
import { useCurrency, useWallet } from "@/components/providers";
import { Button, Field, Segmented } from "@/components/ui";
import { circlefi, lockOnJoin, requiredCollateral } from "@/lib/circlefi";
import { DENOMS, isGold, quoteTime, unitOf, usdcStroops, usdPerGram, type Denom } from "@/lib/reflector";
import { MOCK } from "@/lib/config";
import { CULTURE, CURRENCIES, formatLocal, type Currency } from "@/lib/fx";
import { formatUnits, MONTH, spanLabel, toNumber, toUnits, WEEK } from "@/lib/format";
import { useStrictQuote, useTx } from "@/lib/hooks";
import type { PayoutMode } from "@/lib/types";
import { circleName, saveCircleName } from "@/lib/names";

const MODES: { value: PayoutMode; label: string; line: string }[] = [
  { value: "Fixed", label: "Fixed", line: "Seats are paid in the order members join. Everyone knows their turn from day one." },
  { value: "Random", label: "Random", line: "Each round the contract draws the receiver from members who haven’t been paid yet." },
  { value: "Bid", label: "Bid", line: "Chit-fund style: members bid a discount for the pot. The highest discount wins it, and the others share the discount." },
];
const days = (sec: number) => `${+(sec / 86400).toFixed(1)} days`;
const MIN_SIZE = 2;
const MAX_SIZE = 12;

export default function CreatePage() {
  const router = useRouter();
  const { address: me, connect } = useWallet();
  const { currency, setCurrency, quote } = useCurrency();
  const [amountText, setAmountText] = useState("100");
  const [denom, setDenom] = useState<Denom>("USD");
  const [name, setName] = useState("");
  const [size, setSizeValue] = useState(6);
  const [sizeText, setSizeText] = useState("6");
  const [period, setPeriod] = useState<"week" | "month">("week");
  const [mode, setMode] = useState<PayoutMode>("Fixed");
  const [bidShare, setBidShare] = useState<"quarter" | "half">("half");
  const [step, setStep] = useState<"create" | "join" | null>(null);
  const [createdId, setCreatedId] = useState<number | null>(null);
  const tx = useTx<unknown>();

  // Local-currency circle: the member types a local amount, the USDC amount is fixed from Reflector's price now.
  const fx = useStrictQuote(denom === "USD" ? null : denom);
  const localNum = Number(amountText);
  const parsed = denom === "USD" ? toUnits(amountText) : fx.quote && localNum > 0 ? usdcStroops(localNum, fx.quote) : null;
  const amountOk = parsed !== null && parsed > 0n && parsed <= 1_000_000n * 10_000_000n && (denom === "USD" || /^\d+(\.\d{1,3})?$/.test(amountText));
  const amount = amountOk ? parsed : null; // null until the input is valid; the preview shows nothing meanwhile
  // The creator takes seat 1: Fixed locks seat 1's requirement, Random and Bid lock the worst case, which is the same value.
  const collateral = useMemo(() => (amount ? lockOnJoin({ amount, size, mode, members: [] }) : null), [amount, size, mode]);
  const sizeNum = Number(sizeText);
  const sizeOk = /^\d+$/.test(sizeText) && sizeNum >= MIN_SIZE && sizeNum <= MAX_SIZE;
  const valid = amount !== null && collateral !== null && sizeOk;

  const potUnits = amount ? amount * BigInt(size) : 0n;
  const seconds = period === "week" ? WEEK : MONTH;
  const bidWindow = Math.floor(seconds / (bidShare === "half" ? 2 : 4));

  const setSize = (n: number) => (setSizeValue(n), setSizeText(String(n)));
  const onSizeText = (t: string) => {
    setSizeText(t);
    const n = Number(t);
    if (/^\d+$/.test(t) && n >= MIN_SIZE && n <= MAX_SIZE) setSizeValue(n);
  };
  const clampSize = () => setSize(Math.min(MAX_SIZE, Math.max(MIN_SIZE, Math.round(Number(sizeText)) || size)));

  async function submit() {
    if (!valid || !amount || collateral === null) return;
    const who = me ?? (await connect());
    if (!who) return;
    let id = createdId;
    if (id === null) {
      setStep("create");
      const made = await tx.run((on) => circlefi.create(who, { amount, size, period: seconds, mode, bidWindow }, on));
      if (!made.ok) return;
      id = Number(made.value);
      saveCircleName(id, name);
      setCreatedId(id);
      tx.reset();
    }
    // The creator takes seat 1, which also locks their collateral. A retry after a failed join skips creating again.
    setStep("join");
    const joined = await tx.run((on) => circlefi.join(id, who, on));
    if (joined.ok) router.push(`/circle/${id}${denom === "USD" ? "" : `?cur=${denom}&local=${amountText}`}`);
  }

  return (
    <div className="mx-auto max-w-6xl px-5 pt-10 sm:px-8 sm:pt-14">
      <h1 className="display text-[clamp(2.75rem,6vw,4.5rem)]">Start a circle</h1>
      <p className="mt-3 max-w-xl text-lg text-paper-2">
        Set the terms once. The contract holds the pot, keeps the order, and covers missed rounds from collateral.
      </p>

      <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_1fr] lg:gap-14">
        <form
          className="flex flex-col gap-9"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Field label="Circle name" htmlFor="name" hint="Optional, shown on this device">
            <input
              id="name"
              value={name}
              maxLength={40}
              autoComplete="off"
              onChange={(e) => setName(e.target.value)}
              placeholder="Family tanda"
              className="h-12 w-full rounded-2xl border border-line-2 bg-ink-3 px-4 outline-none transition-colors placeholder:text-paper-3 focus:border-gold"
            />
          </Field>

          <Field label="Denominated in" htmlFor="denom" hint="USD is the default. A local currency is converted to USDC once, now.">
            <Segmented size="sm" label="Denominated in" value={denom} onChange={(d) => setDenom(d as Denom)} options={DENOMS.map((d) => ({ value: d, label: d }))} />
          </Field>

          <Field label="Each member pays" htmlFor="amount" hint={denom !== "USD" ? undefined : amountOk ? `≈ ${formatLocal(toNumber(amount!), currency, quote)}` : undefined}>
            <div className={`flex h-16 items-center rounded-2xl border bg-ink-3 px-5 transition-colors focus-within:border-paper ${amountOk || !amountText ? "border-line-2" : "border-coral"}`}>
              <input
                id="amount"
                inputMode="decimal"
                autoComplete="off"
                value={amountText}
                onChange={(e) => setAmountText(e.target.value.replace(",", "."))}
                aria-invalid={!amountOk}
                aria-describedby="amount-err"
                className="display tnum w-full bg-transparent text-4xl outline-none placeholder:text-paper-3"
                placeholder="100"
              />
              <span className="text-paper-2">{denom === "USD" ? "USDC" : isGold(denom) ? "g gold" : denom}</span>
            </div>
            {denom !== "USD" && (
              <p className="text-sm text-paper-2" aria-live="polite">
                {fx.loading ? "Reading the Reflector price…" : fx.error ? <span className="text-coral">{fx.error} You can’t create a local-currency circle without a fresh price.</span> : fx.quote && amount ? (
                  <>
                    = <span className="tnum text-paper">{formatUnits(amount)} USDC</span> at {isGold(denom) ? `1 g = ${usdPerGram(fx.quote).toFixed(2)} USDC` : `1 USDC = ${fx.quote.perUsd.toFixed(2)} ${denom}`} · price from Reflector, updated {quoteTime(fx.quote)}. The USDC amount is fixed on-chain at creation; the contract does not re-price later rounds.
                  </>
                ) : null}
              </p>
            )}
            {!amountOk && amountText && (
              <p id="amount-err" className="text-sm text-coral">Enter an amount above 0, with up to 7 decimals.</p>
            )}
          </Field>

          <Field label="Members" htmlFor="size" hint={`${MIN_SIZE} to ${MAX_SIZE}, including you`}>
            <div className="flex items-center gap-4">
              <StepButton label="Fewer members" onClick={() => setSize(Math.max(MIN_SIZE, size - 1))} disabled={size <= MIN_SIZE}><Minus /></StepButton>
              <input
                id="size"
                inputMode="numeric"
                autoComplete="off"
                value={sizeText}
                onChange={(e) => onSizeText(e.target.value.replace(/\D/g, "").slice(0, 3))}
                onBlur={clampSize}
                aria-invalid={!sizeOk}
                aria-describedby="size-err"
                className={`display tnum w-16 rounded-xl border bg-transparent py-1 text-center text-5xl outline-none focus:border-gold ${sizeOk ? "border-transparent" : "border-coral"}`}
              />
              <StepButton label="More members" onClick={() => setSize(Math.min(MAX_SIZE, size + 1))} disabled={size >= MAX_SIZE}><Plus /></StepButton>
              <input
                type="range"
                min={MIN_SIZE}
                max={MAX_SIZE}
                value={size}
                onChange={(e) => setSize(+e.target.value)}
                aria-label="Members"
                className="ml-2 hidden flex-1 accent-[var(--color-gold)] sm:block"
              />
            </div>
            {!sizeOk && sizeText && <p id="size-err" role="alert" className="text-sm text-coral">{MIN_SIZE} to {MAX_SIZE} members</p>}
          </Field>

          <Field label="A round lasts">
            <Segmented
              label="Round length"
              value={period}
              onChange={setPeriod}
              options={[{ value: "week", label: "One week" }, { value: "month", label: "One month" }]}
            />
          </Field>

          <Field label="Who receives the pot" hint="Chosen once, for the whole circle">
            <Segmented label="Payout mode" value={mode} onChange={setMode} options={MODES.map(({ value, label }) => ({ value, label }))} />
            <p className="text-sm text-paper-2">{MODES.find((m) => m.value === mode)!.line}</p>
          </Field>

          {mode === "Bid" && (
            <Field label="Bidding is open for" hint="From the start of each round">
              <Segmented
                label="Bid window"
                value={bidShare}
                onChange={setBidShare}
                options={[{ value: "quarter", label: `First quarter · ${days(seconds / 4)}` }, { value: "half", label: `First half · ${days(seconds / 2)}` }]}
              />
            </Field>
          )}

          <Field label="Collateral" hint="Falls with each seat; the rest is returned at the end">
            <p className="tnum rounded-2xl bg-ink-3 px-4 py-3 text-sm text-paper-2">
              collateral<sub>k</sub> = amount × (N − k) <span className="text-paper-3">= the payments you still owe after receiving the pot at seat k</span>
            </p>
            <CollateralTable amount={amount} size={size} mode={mode} />
          </Field>

          <div className="border-t border-line pt-8">
            <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={!valid || tx.pending}>
              {tx.pending
                ? step === "create" ? "Creating circle…" : "Taking seat 1…"
                : me ? "Create circle and take seat 1" : MOCK ? "Use demo wallet and create" : "Connect Freighter and create"}
            </Button>
            <p className="mt-3 text-sm text-paper-2">
              Two approvals: one creates the circle, the second takes your seat and locks {collateral !== null ? `${formatUnits(collateral)} USDC` : "your"} collateral{mode === "Fixed" ? " (seat 1 owes the most after being paid)" : " (the worst case, until your turn is known)"}.
            </p>
            <TxProgress status={tx.status} hash={tx.hash} error={tx.error} onRetry={() => (tx.reset(), void submit())} />
            {createdId !== null && (tx.status === "failed" || tx.status === "cancelled") && (
              <p className="mt-3 text-sm text-paper-2">
                {circleName(createdId)} was created; only taking your seat failed. Try again, or{" "}
                <a className="text-paper underline underline-offset-4" href={`/circle/${createdId}`}>open the circle</a> and join from there.
              </p>
            )}
          </div>
        </form>

        <Preview
          size={size}
          potUnits={potUnits}
          amount={amount}
          seconds={seconds}
          mode={mode}
          collateral={collateral}
          currency={currency}
          setCurrency={setCurrency}
        />
      </div>
    </div>
  );
}

function StepButton({ label, children, ...p }: React.ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      {...p}
      className="flex h-11 w-11 items-center justify-center rounded-full border border-line-2 transition-colors hover:bg-ink-2 disabled:opacity-35"
    >
      {children}
    </button>
  );
}

function Preview({ size, potUnits, amount, seconds, mode, collateral, currency, setCurrency }: {
  size: number; potUnits: bigint; amount: bigint | null; seconds: number; mode: PayoutMode; collateral: bigint | null;
  currency: Currency; setCurrency: (c: Currency) => void;
}) {
  const { quote } = useCurrency();
  const pot = toNumber(potUnits);
  const seats: Seat[] = Array.from({ length: size }, (_, i) => ({
    key: String(i),
    name: i === 0 ? "You" : `Seat ${i + 1}`,
    mark: i === 0 ? "You" : String(i + 1),
    hue: [200, 150, 330, 18, 265, 95, 175, 300, 120, 215, 330, 18][i],
    me: i === 0,
    state: i === 0 ? "idle" : "empty",
    receiver: false,
  }));

  return (
    <aside aria-label="Preview" className="lg:sticky lg:top-24 lg:self-start">
      <div className="surface-hi rounded-[28px] p-6 sm:p-8">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-paper-2">Preview</p>
          <Segmented
            size="sm"
            label="Local currency"
            value={currency}
            onChange={setCurrency}
            options={CURRENCIES.map((c) => ({ value: c, label: c }))}
          />
        </div>

        <div className="mx-auto mt-2 max-w-[300px]">
          <RingStage
            seats={seats}
            showNames={false}
            base={14}
            depth={0.6}
            label={`${size} seats; you take seat 1`}
            center={
              <>
                <span className="text-[10px] text-paper-2">pot</span>
                <span className="display tnum text-2xl leading-none text-gold-2">{amount ? formatUnits(potUnits) : "–"}</span>
              </>
            }
          />
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-6 border-t border-line pt-6">
          <div className="col-span-2">
            <dt className="text-sm text-paper-2">Each pot</dt>
            <dd className="mt-1 flex flex-wrap items-baseline gap-x-3">
              <motion.span key={pot} initial={{ opacity: 0.4 }} animate={{ opacity: 1 }} className="display tnum text-6xl text-gold-2">
                {amount ? formatUnits(potUnits) : "–"}
              </motion.span>
              <span className="text-paper-2">USDC</span>
            </dd>
            <dd className="mt-1 text-paper-2">
              {amount ? (
                <>
                  ≈ <span className="tnum text-paper">{formatLocal(pot, currency, quote)}</span>
                  <span className="text-paper-3"> in {CULTURE[currency]}</span>
                  {quote.source === "fallback" && <span className="text-xs text-paper-3"> (indicative rate)</span>}
                </>
              ) : (
                "–"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-paper-2">Rounds</dt>
            <dd className="display tnum mt-1 text-4xl">{size}</dd>
            <dd className="text-sm text-paper-3">{spanLabel(size, seconds)} in total</dd>
          </div>
          <div>
            <dt className="text-sm text-paper-2">You pay per round</dt>
            <dd className="display tnum mt-1 text-4xl">{amount ? formatUnits(amount) : "–"}</dd>
            <dd className="text-sm text-paper-3">≈ {amount ? formatLocal(toNumber(amount), currency, quote) : "–"}</dd>
          </div>
        </dl>

        {collateral !== null && (
          <div className="mt-6 flex gap-3 rounded-2xl bg-ink-3 p-4 text-sm">
            <Shield className="mt-0.5 shrink-0 text-gold" />
            <p className="text-paper-2">
              {collateral === 0n ? (
                <>With two members, seat 1 owes nothing after being paid, so no collateral is needed.</>
              ) : (
                <>
                  You lock <span className="tnum text-paper">{formatUnits(collateral)} USDC</span> on joining
                  {mode === "Fixed" ? ", the most of any seat. Later seats lock less, and the last seat locks nothing." : ", the worst case. Once your turn is known, the extra is released."}{" "}
                  A missed payment is taken from it, so the pot stays full.
                </>
              )}
            </p>
          </div>
        )}
      </div>
    </aside>
  );
}

/** Seat-by-seat collateral for the chosen terms. */
function CollateralTable({ amount, size, mode }: { amount: bigint | null; size: number; mode: PayoutMode }) {
  if (!amount) return <p className="text-sm text-paper-3">Enter an amount to see each seat’s collateral.</p>;
  return (
    <div className="max-h-64 overflow-y-auto rounded-2xl border border-line">
      <table className="tnum w-full text-sm">
        <caption className="sr-only">Collateral by seat</caption>
        <thead className="sticky top-0 bg-ink-2 text-xs text-paper-3">
          <tr>
            <th scope="col" className="px-4 py-2 text-left font-medium">Seat</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">Locked on joining</th>
            <th scope="col" className="px-4 py-2 text-right font-medium">Owed after payout</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {Array.from({ length: size }, (_, i) => {
            const need = requiredCollateral(amount, size, i + 1);
            return (
              <tr key={i}>
                <th scope="row" className="px-4 py-2 text-left font-normal text-paper-2">{i + 1}</th>
                <td className="px-4 py-2 text-right">{formatUnits(mode === "Fixed" ? need : requiredCollateral(amount, size, 1))}</td>
                <td className="px-4 py-2 text-right text-paper-2">{formatUnits(need)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
