"use client";

import { useReducedMotion } from "framer-motion";
import dynamic from "next/dynamic";
import { Fragment, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowRight } from "@/components/icons";
import { useT } from "@/components/providers";
import { LinkButton, Segmented } from "@/components/ui";
import type { Projector, Spin } from "./scene";
import { N, NAMES, Plate, fill, type Mode, type SeatState } from "./sim";

const PlateScene = dynamic(() => import("./scene"), { ssr: false });

/** Wrap the numbers in a translated string so they set in mono. */
export function numify(s: string): ReactNode {
  return s.split(/(\d[\d,.]*)/).map((part, i) => (i % 2 ? <span key={i} className="tnum">{part}</span> : <Fragment key={i}>{part}</Fragment>));
}

function useDark() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const m = matchMedia("(prefers-color-scheme: dark)");
    const update = () => setDark(m.matches);
    update();
    m.addEventListener("change", update);
    return () => m.removeEventListener("change", update);
  }, []);
  return dark;
}

export function PlateHero() {
  const { t } = useT();
  const [plate] = useState(() => new Plate());
  const snap = useSyncExternalStore(plate.subscribe, plate.snapshot, plate.snapshot);
  const [mode, setMode] = useState<Mode>("fixed");
  const [skip, setSkip] = useState(true);
  const [paused, setPaused] = useState(false);

  return (
    <section className="border-b border-paper">
      <div className="mx-auto grid max-w-[1240px] gap-8 px-5 pb-14 pt-6 sm:px-8 lg:grid-cols-[2fr_3fr] lg:items-center lg:gap-10 lg:pb-20 lg:pt-14">
        <div className="order-2 lg:order-1">
          {/* Stacked, the title gets the full width (up to 66px); beside the stage its 40% column fits about 48px. */}
          <h1 className="hero-rise display text-[clamp(40px,8.6vw,66px)] lg:text-[clamp(40px,3.3vw,48px)]">
            {t("hero.l1")}
            <br />
            {t("hero.l2")}
            <br />
            <span className="italic text-gold">{t("hero.l3")}</span>
          </h1>
          <p className="hero-rise mt-6 max-w-[70ch] text-paper-2 [animation-delay:80ms]">{t("hero.body")}</p>
          <div className="hero-rise mt-8 flex flex-wrap items-center gap-3 [animation-delay:160ms]">
            <LinkButton href="/create" size="lg">
              {t("hero.cta")} <ArrowRight />
            </LinkButton>
            <LinkButton href="/demo" size="lg" variant="secondary">
              {t("hero.demo")}
            </LinkButton>
          </div>

          {/* HUD */}
          <div className="mt-10 border-t border-paper pt-5">
            <div className="flex items-end justify-between gap-4">
              <p>
                <span className="tnum block text-[clamp(2.75rem,6vw,4rem)] leading-none">{snap.pot.toLocaleString("en-US")}</span>
                <span className="mt-2 block text-paper-2">{t("hud.pot")}</span>
              </p>
              <p className="pb-0.5 text-paper-2">{numify(fill(t("hud.round"), { r: Math.min(snap.round + 1, N), n: N }))}</p>
            </div>
            <ol aria-live="polite" aria-label={t("hud.log")} className="mt-5 min-h-[9.5rem] divide-y divide-line border-y border-line text-[15px]">
              {snap.log.map((e, i) => (
                <li key={e.id} className={`py-2 ${e.key === "log.skip" ? "text-coral" : i === 0 ? "text-paper" : "text-paper-2"}`}>
                  {numify(fill(t(e.key), e.vars))}
                </li>
              ))}
            </ol>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-3">
              <Segmented
                label={t("hud.mode")}
                value={mode}
                onChange={(m) => (setMode(m), plate.setMode(m))}
                options={[
                  { value: "fixed", label: t("m1.t") },
                  { value: "random", label: t("m2.t") },
                  { value: "bid", label: t("m3.t") },
                ]}
              />
              <button
                type="button"
                aria-pressed={paused}
                onClick={() => {
                  plate.paused = !paused;
                  setPaused(!paused);
                }}
                className="min-h-[46px] rounded-full border-[1.5px] border-paper px-5 text-sm font-semibold transition-colors hover:bg-paper hover:text-ink"
              >
                {paused ? t("hud.play") : t("hud.pause")}
              </button>
              <label className="inline-flex min-h-[46px] cursor-pointer items-center gap-2.5 text-[15px]">
                <input
                  type="checkbox"
                  checked={skip}
                  onChange={(e) => (setSkip(e.target.checked), plate.setSkip(e.target.checked))}
                  className="h-[18px] w-[18px] accent-[var(--color-paper)]"
                />
                {t("hud.skip")}
              </label>
            </div>
          </div>
        </div>

        <figure className="hero-settle order-1 lg:order-2">
          <Stage plate={plate} seats={snap.seats} pot={snap.pot} />
          <figcaption className="mt-3 max-w-[70ch] text-[15px] italic text-paper-2">
            {fill(t("fig"), { n: 1 })} {t("hero.caption")}
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

const STATUS: Record<SeatState, "st.seat" | "st.recv" | "st.next" | "st.skip"> = {
  waiting: "st.seat",
  received: "st.recv",
  next: "st.next",
  skip: "st.skip",
};

/** The canvas plus its HTML labels, joined to the pucks by leader lines that are re-projected every frame. */
function Stage({ plate, seats, pot }: { plate: Plate; seats: ReturnType<Plate["snapshot"]>["seats"]; pot: number }) {
  const { t } = useT();
  const reduce = !!useReducedMotion();
  const dark = useDark();
  const box = useRef<HTMLDivElement>(null);
  const overlay = useRef<HTMLDivElement>(null);
  const labels = useRef<(HTMLDivElement | null)[]>([]);
  const lines = useRef<(SVGLineElement | null)[]>([]);
  const dots = useRef<(SVGCircleElement | null)[]>([]);
  const spin = useRef<Spin>({ angle: 0.3, dragging: false });
  const projector = useRef<Projector | null>(null);
  const [running, setRunning] = useState(true);

  // Only animate while the stage is on screen.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setRunning(e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
    const place = (i: number, px: number, py: number, left: number, top: number, w: number, h: number) => {
      const line = lines.current[i];
      const dot = dots.current[i];
      if (!line || !dot) return;
      const ex = clamp(px, left, left + w);
      const ey = clamp(py, top, top + h);
      line.setAttribute("x1", `${px}`);
      line.setAttribute("y1", `${py}`);
      line.setAttribute("x2", `${ex}`);
      line.setAttribute("y2", `${ey}`);
      dot.setAttribute("cx", `${px}`);
      dot.setAttribute("cy", `${py}`);
    };
    projector.current = (pts, potPt, w, h) => {
      const L = w < 520 ? 18 : 40;
      // Read every size first, then write, so the frame lays out once.
      const sizes = labels.current.map((el) => (el ? [el.offsetWidth, el.offsetHeight] : [0, 0]));
      pts.forEach((p, i) => {
        const el = labels.current[i];
        if (!el) return;
        const [bw, bh] = sizes[i];
        let dx = p.x - potPt.x;
        let dy = p.y - potPt.y;
        const d = Math.hypot(dx, dy) || 1;
        dx /= d;
        dy /= d;
        const ax = p.x + dx * L;
        const ay = p.y + dy * L * 0.8;
        let left = dx > 0.35 ? ax : dx < -0.35 ? ax - bw : ax - bw / 2;
        let top = Math.abs(dx) > 0.35 ? ay - bh / 2 : dy < 0 ? ay - bh : ay;
        left = clamp(left, 0, w - bw);
        top = clamp(top, 0, h - bh);
        el.style.transform = `translate3d(${left}px, ${top}px, 0)`;
        place(i, p.x, p.y, left, top, bw, bh);
      });
      const el = labels.current[N];
      if (el) {
        const [bw, bh] = sizes[N];
        const left = clamp(potPt.x - bw / 2, 0, w - bw);
        const top = clamp(potPt.y - L * 1.1 - bh, 0, h - bh);
        el.style.transform = `translate3d(${left}px, ${top}px, 0)`;
        place(N, potPt.x, potPt.y, left, top, bw, bh);
      }
      if (overlay.current) overlay.current.style.visibility = "visible";
    };
    return () => void (projector.current = null);
  }, []);

  const drag = useRef<number | null>(null);

  return (
    <div
      ref={box}
      role="img"
      aria-label={t("hud.stage")}
      className="relative aspect-[5/4] w-full cursor-grab touch-pan-y select-none active:cursor-grabbing"
      onPointerDown={(e) => {
        drag.current = e.clientX;
        spin.current.dragging = true;
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (drag.current === null) return;
        spin.current.angle += (e.clientX - drag.current) * 0.008;
        drag.current = e.clientX;
      }}
      onPointerUp={() => {
        drag.current = null;
        spin.current.dragging = false;
      }}
      onPointerCancel={() => {
        drag.current = null;
        spin.current.dragging = false;
      }}
    >
      <PlateScene plate={plate} spin={spin} projector={projector} reduce={reduce} dark={dark} running={running} />
      <div ref={overlay} aria-hidden className="pointer-events-none absolute inset-0" style={{ visibility: "hidden" }}>
        <svg className="absolute inset-0 h-full w-full overflow-visible">
          {Array.from({ length: N + 1 }, (_, i) => (
            <g key={i}>
              <line ref={(l) => void (lines.current[i] = l)} stroke="var(--color-paper)" strokeWidth="1" />
              <circle ref={(c) => void (dots.current[i] = c)} r="2.5" fill="var(--color-paper)" />
            </g>
          ))}
        </svg>
        {seats.map((s, i) => (
          <div
            key={i}
            ref={(el) => void (labels.current[i] = el)}
            className={`absolute left-0 top-0 whitespace-nowrap border bg-ink px-1.5 py-0.5 text-[11px] leading-tight sm:px-2 sm:py-1 sm:text-[13px] ${
              s.state === "next" ? "border-gold" : "border-line"
            }`}
          >
            <span className="block font-semibold">{NAMES[i]}</span>
            <span className={`block ${s.state === "skip" ? "text-coral" : s.state === "next" ? "text-gold" : "text-paper-2"}`}>
              {numify(fill(t(STATUS[s.state]), { k: s.position + 1, c: s.locked }))}
            </span>
          </div>
        ))}
        <div
          ref={(el) => void (labels.current[N] = el)}
          className="absolute left-0 top-0 whitespace-nowrap border border-paper bg-ink px-1.5 py-0.5 text-center text-[11px] leading-tight sm:px-2 sm:py-1 sm:text-[13px]"
        >
          <span className="block font-semibold">{t("st.pot")}</span>
          <span className="block text-gold">
            <span className="tnum">{pot.toLocaleString("en-US")}</span> USDC
          </span>
        </div>
      </div>
    </div>
  );
}
