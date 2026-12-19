"use client";

import { motion } from "framer-motion";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { Check, Spinner } from "@/components/icons";
import { Button, ErrorState, Segmented } from "@/components/ui";
import { Boundary } from "@/components/boundary";
import { contractUrl, FEATURES, NETWORK, txUrl } from "@/lib/config";
import { describeEmergency, describeSummary, NAMES, usdc, type EmergencySummary, type Summary } from "@/lib/demo-summary";

type DemoMode = "fixed" | "random" | "bidding";
const MODES: { value: DemoMode; label: string; blurb: string }[] = [
  { value: "fixed", label: "Fixed order", blurb: "The pot goes round the table in seat order, the way a tanda works." },
  { value: "random", label: "Random draw", blurb: "The contract draws the receiver each round, so nobody argues about who goes first." },
  { value: "bidding", label: "Bidding", blurb: "Members bid a discount to take the pot early, and the discount is shared with the rest of the circle." },
];

const ROUND_MS = 140_000; // matches the demo circle's 140 s round

type Call = { step: string; contractId?: string; id?: number; who?: number; discount?: number; mode?: DemoMode; em?: boolean; yes?: boolean };
interface Row { label: string; note?: boolean; call?: (id: number) => Call; hash?: string; state: "todo" | "run" | "done" }
interface Hist { percent: number; paid: number; missed: number }

/** The script for one run. Fixed and Random need no wait: everyone pays, so the payout is allowed at once. Bidding adds bids and Diego's skip. */
const lockFor = (base: number, pct = 100) => Math.ceil((base * pct) / 100);
function rowsFor(mode: DemoMode, hist?: Hist[]): Omit<Row, "state">[] {
  const seatBase = [30, 20, 10, 0]; // Fixed order locks the seat's own collateral
  const base = (i: number) => (mode === "fixed" ? seatBase[i] : 30);
  const reduced = hist ? NAMES.map((_, i) => hist[i].percent < 100 && base(i) > 0) : [];
  const note: Omit<Row, "state">[] = reduced.some(Boolean)
    ? NAMES.flatMap((n, i) =>
        reduced[i]
          ? [{ label: `${n} has a clean history (${hist![i].paid} paid on time, ${hist![i].missed} missed), so ${n} locks ${lockFor(base(i), hist![i].percent)} USDC instead of ${base(i)}.`, note: true }]
          : [],
      )
    : [];
  const joins = NAMES.map((n, i) => ({
    label: `${n} joins and locks ${lockFor(base(i), hist?.[i].percent)} USDC collateral`,
    call: (id: number): Call => ({ step: "join", id, who: i }),
  }));
  const pay = (i: number) => ({ label: `${NAMES[i]} pays 10 USDC`, call: (id: number): Call => ({ step: "pay", id, who: i }) });
  const payout = { label: "Anyone triggers the payout", call: (id: number): Call => ({ step: "payout", id }) };
  const create = { label: `Create a circle: 4 members, 10 USDC a round, ${MODES.find((m) => m.value === mode)!.label.toLowerCase()} payouts` };
  if (mode !== "bidding") return [create, ...note, ...joins, ...[0, 1, 2, 3].map(pay), payout];
  return [
    create, ...note, ...joins,
    { label: "Mehmet bids a 5 USDC discount", call: (id) => ({ step: "bid", id, who: 1, discount: 5 }) },
    { label: "Priya outbids with a 12 USDC discount", call: (id) => ({ step: "bid", id, who: 2, discount: 12 }) },
    ...[0, 1, 2].map(pay),
    { label: "Diego skips. Wait for the round to end…" },
    payout,
  ];
}


// Contract errors that, on a retry, mean the first attempt actually went through: AlreadyJoined, NotActive, AlreadyPaid, TooEarly (round moved on), BidTooLow.
const DONE_ON_RETRY = /Error\(Contract, #(4|5|7|9|14)\)/;

/** One demo step. A call that hangs or drops (a flaky connection) is retried up to twice, so a lost response never stops the run. */
async function post(body: Call): Promise<{ hash?: string; id?: number } & Record<string, unknown>> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch("/api/demo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000) });
      const json = await res.json();
      if (!res.ok) throw Object.assign(new Error(json.error ?? "The demo step failed."), { fromServer: true });
      return json;
    } catch (e) {
      const fromServer = (e as { fromServer?: boolean }).fromServer;
      if (fromServer) {
        if (attempt > 0 && DONE_ON_RETRY.test((e as Error).message)) return {}; // the lost first attempt had already succeeded
        throw e;
      }
      if (attempt >= 2) throw new Error("The connection to the demo server dropped. Press the button to run it again.");
    }
  }
}

export default function DemoPage() {
  return (
    <Suspense fallback={null}>
      <Demo />
      {SAMPLES.filter((x) => x.code !== "XAU" || FEATURES.gold).map((x) => (
        <LocalSample key={x.code} sample={x} />
      ))}
      {FEATURES.emergency && (
        <Boundary label="emergency payout">
          <EmergencyDemo />
        </Boundary>
      )}
      {FEATURES.emergency && FEATURES.escrow && (
        <Boundary label="escrow">
          <EscrowDemo />
        </Boundary>
      )}
    </Suspense>
  );
}

interface Quote { code: string; perUsd: number; at: number; price: string; decimals: number }
type Sample = { code: "MXN" | "XAU"; amount: number; title: string; blurb: string; button: string; unit: string };
const SAMPLES: Sample[] = [
  { code: "MXN", amount: 200, title: "Local-currency circle (MXN)", unit: "MXN", button: "Run the MXN sample",
    blurb: "A tanda sized in pesos. Reflector’s oracle gives the peso price, the contract holds USDC. TRY and INR are on Reflector’s mainnet feed only, so the testnet demo uses MXN." },
  { code: "XAU", amount: 0.1, title: "Gold-day circle (grams of gold)", unit: "g of gold", button: "Run the gold-day sample",
    blurb: "The Turkish altın günü: every round is worth 0.1 g of gold, paid in USDC at Reflector’s gold price. Reflector prices an ounce, so the gram price is that divided by 31.1035. The USDC amount is fixed on-chain when the circle is created." },
];

/** A circle sized in pesos or grams of gold: price read from Reflector, USDC amount derived, one member pays with the quote shown. */
function LocalSample({ sample }: { sample: Sample }) {
  const [steps, setSteps] = useState<{ label: string; hash?: string }[]>([]);
  const [out, setOut] = useState<{ quote: Quote; usdc: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const gold = sample.code === "XAU";
  const rate = (q: Quote) => (gold ? `1 g = ${(Number(q.price) / 10 ** q.decimals / 31.1035).toFixed(2)} USDC (1 oz = ${(Number(q.price) / 10 ** q.decimals).toFixed(2)})` : `1 USDC = ${q.perUsd.toFixed(2)} MXN`);
  async function go() {
    setBusy(true); setErr(null); setOut(null); setSteps([]);
    const add = (label: string, hash?: string) => setSteps((s) => [...s, { label, hash }]);
    try {
      const made = await post({ step: "create", mode: "fixed", local: { code: sample.code, amount: sample.amount } } as Call & { local: unknown });
      const m = made as unknown as { quote: Quote; usdc: number };
      add(`Create a circle of ${sample.amount} ${sample.unit} a round. Reflector price: ${rate(m.quote)}, so ${m.usdc} USDC`, made.hash);
      for (let i = 0; i < 4; i++) add(`${NAMES[i]} joins`, (await post({ step: "join", id: made.id, who: i })).hash);
      const paid = (await post({ step: "pay", id: made.id, who: 0, quote: sample.code } as Call & { quote: string })) as unknown as { hash: string; quote: Quote; usdc: number };
      add("Valentina pays; the price is re-read first and a stale one would block this", paid.hash);
      setOut({ quote: paid.quote, usdc: paid.usdc });
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto max-w-3xl px-5 pb-16 pt-12 sm:px-8">
      <h2 className="display text-3xl">{sample.title}</h2>
      <p className="mt-3 max-w-xl text-paper-2">{sample.blurb}</p>
      <div className="mt-5"><Button onClick={() => void go()} disabled={busy}>{busy ? "Running on testnet…" : sample.button}</Button></div>
      {err && <div className="mt-4"><ErrorState message={err} onRetry={() => void go()} /></div>}
      <ol className="mt-6 space-y-2 text-sm">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3"><span className="flex-1">{s.label}</span>
            {s.hash && <a className="shrink-0 text-xs text-verdigris hover:underline" href={txUrl(s.hash)} target="_blank" rel="noreferrer">View on Stellar Expert (testnet)</a>}
          </li>
        ))}
      </ol>
      {out && (
        <p className="surface-hi mt-6 rounded-2xl p-5 text-sm text-paper-2">
          Paid <span className="tnum text-paper">{out.usdc} USDC</span> ≈ <span className="tnum text-paper">{gold ? `${(out.usdc / (Number(out.quote.price) / 10 ** out.quote.decimals / 31.1035)).toFixed(3)} g of gold` : `${(out.usdc * out.quote.perUsd).toFixed(2)} MXN`}</span> at {rate(out.quote)}.
          Price from Reflector (testnet FX oracle), updated {new Date(out.quote.at * 1000).toLocaleTimeString()}. The USDC amount is fixed on-chain when the circle is created, rounded up to the next stroop; re-pricing later rounds on-chain is on the roadmap.
        </p>
      )}
    </div>
  );
}

function Demo() {
  const q = useSearchParams().get("mode");
  const [mode, setMode] = useState<DemoMode>(MODES.some((m) => m.value === q) ? (q as DemoMode) : "bidding");
  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [circle, setCircle] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);

  const patch = (i: number, p: Partial<Row>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...p } : r)));

  async function run() {
    setRunning(true);
    setError(null);
    setSummary(null);
    const hist: Hist[] | undefined = await fetch("/api/demo").then((r) => r.json()).then((j) => j.history).catch(() => undefined);
    const ROWS = rowsFor(mode, hist);
    setRows(ROWS.map((r) => ({ ...r, state: "todo" })));
    let id = 0;
    let roundStart = 0;
    try {
      for (let i = 0; i < ROWS.length; i++) {
        patch(i, { state: "run" });
        const row = ROWS[i];
        if (i === 0) {
          const r = await post({ step: "create", mode });
          id = r.id!;
          setCircle(id);
          patch(i, { state: "done", hash: r.hash });
        } else if (row.note) {
          patch(i, { state: "done" });
        } else if (row.call) {
          const r = await post(row.call(id));
          if (row.label.startsWith("Diego joins")) roundStart = Date.now(); // the last seat starts round one
          patch(i, { state: "done", hash: r.hash });
        } else {
          // Round deadline: contributions close and Diego's collateral will cover him.
          const end = roundStart + ROUND_MS + 6_000;
          await new Promise<void>((resolve) => {
            timer.current = setInterval(() => {
              const ms = end - Date.now();
              setLeft(Math.max(0, Math.ceil(ms / 1000)));
              if (ms <= 0) (clearInterval(timer.current), resolve());
            }, 500);
          });
          patch(i, { state: "done" });
        }
      }
      const sum = (await post({ step: "summary", id })) as unknown as Summary;
      // Round one pays seat 1, whose full requirement is 30. A reduced locker has the difference withheld from the prize.
      const w = sum.winner ?? 0;
      const lock = lockFor(mode === "fixed" ? [30, 20, 10, 0][w] : 30, hist?.[w]?.percent);
      sum.retained = Math.max(0, 30 - lock);
      setSummary(sum);
    } catch (e) {
      clearInterval(timer.current);
      setError(e instanceof Error ? e.message : String(e));
      setRows((rs) => rs.map((r) => (r.state === "run" ? { ...r, state: "todo" } : r)));
    } finally {
      setRunning(false);
    }
  }

  const started = rows.some((r) => r.state !== "todo");

  return (
    <div className="mx-auto max-w-3xl px-5 pt-10 sm:px-8 sm:pt-14">
      <h1 className="display text-[clamp(2.75rem,6vw,4.5rem)]">Try the demo</h1>
      <p className="mt-3 max-w-xl text-lg text-paper-2">
        Runs a real circle on Stellar testnet with four pre-funded wallets, so there is nothing to install or sign. Diego misses a payment and his
        collateral covers it in bidding mode. Pick a payout mode below; the run uses the one you select.
      </p>

      <div className="mt-8">
        <Segmented
          label="Payout mode"
          value={mode}
          onChange={(m) => {
            if (running) return;
            setMode(m);
            setRows([]);
            setSummary(null);
            setError(null);
            window.history.replaceState(null, "", `?mode=${m}`);
          }}
          options={MODES.map((m) => ({ value: m.value, label: m.label }))}
        />
        <p className="mt-3 max-w-prose text-sm text-paper-2">{MODES.find((m) => m.value === mode)!.blurb}</p>
      </div>

      <div className="mt-8 flex flex-wrap items-center gap-4">
        <Button size="lg" onClick={() => void run()} disabled={running}>{running ? "Running on testnet…" : started ? "Run it again" : "Run the sample circle"}</Button>
        <a className="text-sm text-verdigris hover:underline" href={contractUrl(NETWORK.contractId)} target="_blank" rel="noreferrer">
          View contract on Stellar Expert (testnet)
        </a>
      </div>
      <p className="mt-3 text-sm text-paper-3">
        {mode === "bidding" ? "Takes about 3 minutes, including a ~100s round countdown." : "Takes about a minute: everyone pays, so no countdown is needed."}
      </p>

      {error && <div className="mt-6"><ErrorState message={error} onRetry={() => void run()} /></div>}

      {started && (
        <ol className="mt-10 space-y-3" aria-live="polite">
          {rows.map((r, i) => (
            <li key={i} className={`flex items-start gap-3 text-sm ${r.state === "todo" ? "text-paper-3" : "text-paper"}`}>
              <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${r.state === "done" ? "bg-verdigris text-ink" : "border border-line-2"}`}>
                {r.state === "done" ? <Check width={12} height={12} /> : r.state === "run" ? <Spinner width={12} height={12} className="text-gold" /> : null}
              </span>
              <span className="min-w-0 flex-1">
                {r.label}
                {r.state === "run" && !r.call && i > 0 && <span className="tnum ml-2 text-paper-2">{left}s</span>}
              </span>
              {r.hash && (
                <a className="shrink-0 text-xs text-verdigris hover:underline" href={txUrl(r.hash)} target="_blank" rel="noreferrer">
                  View on Stellar Expert (testnet)
                </a>
              )}
            </li>
          ))}
        </ol>
      )}

      {summary && (
        <Boundary label="summary">
          <SummaryPanel summary={summary} circle={circle} />
        </Boundary>
      )}
    </div>
  );
}

function SummaryPanel({ summary, circle }: { summary: Summary; circle: number | null }) {
  const { lines, members } = describeSummary(summary);
  return (
    <motion.section
      className="surface-hi mt-10 rounded-[28px] p-6 sm:p-8"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
    >
      <h2 className="display text-3xl">What the contract did</h2>
      <ul className="mt-5 space-y-3 text-paper-2">
        {lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-line pt-6 sm:grid-cols-4">
        {members.map((m) => (
          <div key={m.name}>
            <dt className="text-sm text-paper-2">{m.name}</dt>
            <dd className="tnum text-sm">{m.paid} paid on time</dd>
            <dd className={`tnum text-sm ${m.missed ? "text-coral" : "text-paper-3"}`}>{m.missed} missed</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs text-paper-3">
        Credit history is read live from the contract and accumulates across demo runs, so counts (Diego’s missed payments included) keep growing.
        {circle ? ` Circle #${circle} stays open on testnet.` : ""}
      </p>
    </motion.section>
  );
}

/** Scripted emergency payout: Valentina asks for the pot for a clinic bill, the others vote, the contract pays the clinic. */
function EmergencyDemo() {
  const [steps, setSteps] = useState<{ label: string; hash?: string }[]>([]);
  const [out, setOut] = useState<{ emergency?: EmergencySummary; locked?: string[]; pot?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setBusy(true); setErr(null); setOut(null); setSteps([]);
    const add = (label: string, hash?: string) => setSteps((s) => [...s, { label, hash }]);
    try {
      const made = await post({ step: "create", em: true });
      add("Create a Fixed-order circle: 4 members, 10 USDC a round", made.hash);
      const id = made.id!;
      for (let i = 0; i < 4; i++) add(`${NAMES[i]} joins and locks collateral`, (await post({ step: "join", id, who: i, em: true })).hash);
      const open = await post({ step: "em_open", id, em: true });
      add(`Valentina asks for ${usdc(String(open.ask))} USDC to go to the clinic, never to her. The contract checks that her collateral still covers the circle`, open.hash);
      add("Diego votes no", (await post({ step: "em_vote", id, who: 3, yes: false, em: true })).hash);
      add("Mehmet votes yes", (await post({ step: "em_vote", id, who: 1, yes: true, em: true })).hash);
      add("Priya votes yes: more than half of the other three, so it passes", (await post({ step: "em_vote", id, who: 2, yes: true, em: true })).hash);
      for (let i = 0; i < 4; i++) add(`${NAMES[i]} pays 10 USDC`, (await post({ step: "pay", id, who: i, em: true })).hash);
      add("Payout: the pot goes to the clinic instead of the normal receiver", (await post({ step: "payout", id, em: true })).hash);
      const sum = (await post({ step: "summary", id, em: true })) as unknown as { emergency?: EmergencySummary; locked?: string[]; pot?: string };
      setOut(sum);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mx-auto max-w-3xl px-5 pb-16 pt-12 sm:px-8">
      <h2 className="display text-3xl">Emergency payout by vote</h2>
      <p className="mt-3 max-w-xl text-paper-2">
        A member can ask the circle for the pot early, for a named payee only (a clinic, a school, a vendor), never for themselves. The other members vote; more than half must say yes. The contract refuses any request that would leave the circle uncovered if the member then stopped paying. Payment goes straight from the contract to the payee.{FEATURES.escrow ? " The escrow below is a separate, real Trustless Work escrow on testnet." : ""}
      </p>
      <div className="mt-5"><Button onClick={() => void go()} disabled={busy}>{busy ? "Running on testnet…" : "Run the emergency payout"}</Button></div>
      {err && <div className="mt-4"><ErrorState message={err} onRetry={() => void go()} /></div>}
      <ol className="mt-6 space-y-2 text-sm">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3"><span className="flex-1">{s.label}</span>
            {s.hash && <a className="shrink-0 text-xs text-verdigris hover:underline" href={txUrl(s.hash)} target="_blank" rel="noreferrer">View on Stellar Expert (testnet)</a>}
          </li>
        ))}
      </ol>
      {out && (
        <div className="surface-hi mt-6 space-y-2 rounded-2xl p-5 text-sm text-paper-2">
          <h3 className="display text-xl text-paper">What the contract did</h3>
          {describeEmergency(out.emergency, out.locked, out.pot).map((l, i) => <p key={i}>{l}</p>)}
        </div>
      )}
    </div>
  );
}

/**
 * A real Trustless Work escrow on testnet: the clinic is paid only after it marks the invoice done and the approver releases.
 * It is a separate step: the escrow only accepts standard testnet USDC, not the circle's tUSDC, so it is NOT funded from the circle's pot.
 */
function EscrowDemo() {
  // The server decides: with no Trustless Work key the escrow section simply does not appear and the rest of the demo is unaffected.
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    fetch("/api/features").then((r) => r.json()).then((j) => setAvailable(j?.escrow === true)).catch(() => setAvailable(false));
  }, []);
  const [steps, setSteps] = useState<{ label: string; hash?: string }[]>([]);
  const [contractId, setContractId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function go() {
    setBusy(true); setErr(null); setDone(false); setContractId(null); setSteps([]);
    const add = (label: string, hash?: string) => setSteps((s) => [...s, { label, hash }]);
    try {
      const made = await post({ step: "es_deploy", em: true });
      const id = String(made.contractId);
      setContractId(id);
      add("Create the escrow: the clinic is the receiver, one milestone, “invoice from the clinic”", made.hash);
      add("Fund it with 1 test USDC from a demo wallet (not the circle’s pot)", (await post({ step: "es_fund", contractId: id, em: true })).hash);
      add("The clinic marks the invoice as done and attaches its reference", (await post({ step: "es_done", contractId: id, em: true })).hash);
      add("The approver approves the milestone", (await post({ step: "es_approve", contractId: id, em: true })).hash);
      add("Release: the escrow pays the clinic (minus the escrow service’s 0.3% fee)", (await post({ step: "es_release", contractId: id, em: true })).hash);
      setDone(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  if (!available) return null;
  return (
    <div className="mx-auto max-w-3xl px-5 pb-16 pt-4 sm:px-8">
      <h2 className="display text-3xl">Pay the clinic through an escrow</h2>
      <p className="mt-3 max-w-xl text-paper-2">
        A real Trustless Work escrow on Stellar testnet: the money is held until the clinic says the work is done and the approver releases it. Honest limit: the escrow only accepts standard testnet USDC, and the circle above runs on a different test coin (tUSDC), so this escrow is funded separately and is not paid out of the circle’s pot. In this demo the approver and the clinic are server-held test accounts.
      </p>
      <div className="mt-5"><Button onClick={() => void go()} disabled={busy}>{busy ? "Running on testnet…" : "Run the escrow payout"}</Button></div>
      {err && <div className="mt-4"><ErrorState message={err} onRetry={() => void go()} /></div>}
      <ol className="mt-6 space-y-2 text-sm">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3"><span className="flex-1">{s.label}</span>
            {s.hash && <a className="shrink-0 text-xs text-verdigris hover:underline" href={txUrl(s.hash)} target="_blank" rel="noreferrer">View on Stellar Expert (testnet)</a>}
          </li>
        ))}
      </ol>
      {done && contractId && (
        <p className="mt-4 text-sm text-paper-2">
          Done. The escrow contract: <a className="text-verdigris hover:underline" href={contractUrl(contractId)} target="_blank" rel="noreferrer">{contractId.slice(0, 8)}…{contractId.slice(-6)}</a>
        </p>
      )}
    </div>
  );
}
