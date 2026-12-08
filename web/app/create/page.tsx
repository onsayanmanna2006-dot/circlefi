"use client";

import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { TxProgress } from "@/components/circle-parts";
import { RingStage, type Seat } from "@/components/ring";
import { Minus, Plus, Shield } from "@/components/icons";
import { useCurrency, useWallet } from "@/components/providers";
import { Button, Field, Segmented } from "@/components/ui";
import { circlefi, fullCover } from "@/lib/circlefi";
import { MOCK } from "@/lib/config";
import { CURRENCIES, CURRENCY_META, formatLocal, type Currency } from "@/lib/fx";
import { formatUnits, MONTH, spanLabel, toNumber, toUnits, WEEK } from "@/lib/format";
import { useTx } from "@/lib/hooks";

type Cover = "full" | "half" | "custom";

export default function CreatePage() {
  const router = useRouter();
  const { address: me, connect } = useWallet();
  const { currency, setCurrency, quote } = useCurrency();
  const [amountText, setAmountText] = useState("100");
  const [size, setSize] = useState(6);
  const [period, setPeriod] = useState<"week" | "month">("week");
  const [cover, setCover] = useState<Cover>("full");
  const [customText, setCustomText] = useState("300");
  const [step, setStep] = useState<"create" | "join" | null>(null);
  const [createdId, setCreatedId] = useState<number | null>(null);
  const tx = useTx<unknown>();

  const amount = toUnits(amountText);
  const amountOk = amount !== null && amount > 0n && amount <= 1_000_000n * 10_000_000n;
  const collateral = useMemo(() => {
    if (!amount) return null;
    if (cover === "full") return fullCover(amount, size);
    if (cover === "half") return fullCover(amount, size) / 2n;
    return toUnits(customText);
  }, [amount, cover, size, customText]);
  const collateralOk = collateral !== null && collateral >= 0n;
  const valid = amountOk && collateralOk;

  const potUnits = amount ? amount * BigInt(size) : 0n;
  const coveredRounds = amount && collateral !== null && amount > 0n ? Number(collateral / amount) : 0;
  const seconds = period === "week" ? WEEK : MONTH;

  async function submit() {
    if (!valid || !amount || collateral === null) return;
    const who = me ?? (await connect());
    if (!who) return;
    let id = createdId;
    if (id === null) {
      setStep("create");
      const made = await tx.run((on) => circlefi.create(who, { amount, collateral, size, period: seconds }, on));
      if (!made.ok) return;
      id = Number(made.value);
      setCreatedId(id);
      tx.reset();
    }
    // The creator takes seat 1, which also locks their collateral. A retry after a failed join skips creating again.
    setStep("join");
    const joined = await tx.run((on) => circlefi.join(id, who, on));
    if (joined.ok) router.push(`/circle/${id}`);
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
          <Field label="Each member pays" htmlFor="amount" hint={amountOk ? `≈ ${formatLocal(toNumber(amount!), currency, quote)}` : undefined}>
            <div className={`flex h-16 items-center rounded-2xl border bg-ink-3 px-5 shadow-[inset_0_2px_6px_rgb(0_0_0/0.45)] transition-colors focus-within:border-gold focus-within:shadow-[inset_0_2px_6px_rgb(0_0_0/0.45),0_0_0_4px_rgb(233_180_76/0.12)] ${amountOk || !amountText ? "border-line-2" : "border-coral"}`}>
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
              <span className="text-paper-2">USDC</span>
            </div>
            {!amountOk && amountText && (
              <p id="amount-err" className="text-sm text-coral">Enter an amount above 0, with up to 7 decimals.</p>
            )}
          </Field>

          <Field label="Members" hint="2 to 12, including you">
            <div className="flex items-center gap-4">
              <StepButton label="Fewer members" onClick={() => setSize((s) => Math.max(2, s - 1))} disabled={size <= 2}><Minus /></StepButton>
              <output className="display tnum w-14 text-center text-5xl" aria-live="polite">{size}</output>
              <StepButton label="More members" onClick={() => setSize((s) => Math.min(12, s + 1))} disabled={size >= 12}><Plus /></StepButton>
              <input
                type="range"
                min={2}
                max={12}
                value={size}
                onChange={(e) => setSize(+e.target.value)}
                aria-label="Members"
                className="ml-2 hidden flex-1 accent-[var(--color-gold)] sm:block"
              />
            </div>
          </Field>

          <Field label="A round lasts">
            <Segmented
              label="Round length"
              value={period}
              onChange={setPeriod}
              options={[{ value: "week", label: "One week" }, { value: "month", label: "One month" }]}
            />
          </Field>

          <Field label="Collateral each member locks" hint="Returned at the end, minus missed rounds">
            <Segmented
              label="Collateral"
              value={cover}
              onChange={setCover}
              options={[
                { value: "full", label: "Full cover" },
                { value: "half", label: "Half" },
                { value: "custom", label: "Custom" },
              ]}
            />
            {cover === "custom" ? (
              <div className="flex h-12 items-center rounded-2xl border border-line-2 bg-ink-3 px-4 focus-within:border-gold">
                <input
                  inputMode="decimal"
                  aria-label="Custom collateral in USDC"
                  value={customText}
                  onChange={(e) => setCustomText(e.target.value.replace(",", "."))}
                  className="tnum w-full bg-transparent text-lg outline-none"
                />
                <span className="text-sm text-paper-2">USDC</span>
              </div>
            ) : (
              <p className="tnum text-sm text-paper-2">
                {collateral !== null ? `${formatUnits(collateral)} USDC` : "–"}
                {cover === "full" ? " = amount × members, so every missed round is covered." : " covers about half the rounds a member could miss."}
              </p>
            )}
          </Field>

          <div className="border-t border-line pt-8">
            <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={!valid || tx.pending}>
              {tx.pending
                ? step === "create" ? "Creating circle…" : "Taking seat 1…"
                : me ? "Create circle and take seat 1" : MOCK ? "Use demo wallet and create" : "Connect Freighter and create"}
            </Button>
            <p className="mt-3 text-sm text-paper-2">
              Two approvals: one creates the circle, the second takes your seat and locks your {collateral !== null ? formatUnits(collateral) : ""} USDC collateral.
            </p>
            <TxProgress status={tx.status} hash={tx.hash} error={tx.error} onRetry={() => (tx.reset(), void submit())} />
            {createdId !== null && (tx.status === "failed" || tx.status === "cancelled") && (
              <p className="mt-3 text-sm text-paper-2">
                Circle #{createdId} was created; only taking your seat failed. Try again, or{" "}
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
          coveredRounds={coveredRounds}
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

function Preview({ size, potUnits, amount, seconds, coveredRounds, currency, setCurrency }: {
  size: number; potUnits: bigint; amount: bigint | null; seconds: number; coveredRounds: number;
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
  const covered = Math.min(coveredRounds, size);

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
              ≈ <span className="tnum text-paper">{formatLocal(pot, currency, quote)}</span>
              <span className="text-paper-3"> in {CURRENCY_META[currency].culture}</span>
              {quote.source === "fallback" && <span className="text-xs text-paper-3"> (indicative rate)</span>}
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

        <div className="mt-6 flex gap-3 rounded-2xl bg-ink-3 p-4 text-sm shadow-[inset_0_1px_3px_rgb(0_0_0/0.45)]">
          <Shield className="mt-0.5 shrink-0 text-gold" />
          <p className="text-paper-2">
            {covered >= size ? (
              <>Collateral covers <span className="text-paper">every</span> round a member could miss, so each pot is paid in full.</>
            ) : covered > 0 ? (
              <>Collateral covers <span className="text-paper">{covered} missed {covered === 1 ? "round" : "rounds"}</span> per member. Past that, a pot can come up short.</>
            ) : (
              <>No collateral: a member who skips makes that round’s pot smaller.</>
            )}
          </p>
        </div>
      </div>
    </aside>
  );
}
