"use client";

import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";

/** True on devices with a precise hovering pointer (mouse/trackpad), where tilt makes sense. */
export function useFinePointer() {
  const [fine, setFine] = useState(false);
  useEffect(() => {
    const m = matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setFine(m.matches);
    update();
    m.addEventListener("change", update);
    return () => m.removeEventListener("change", update);
  }, []);
  return fine;
}

/** Radius of the light that follows the pointer across a tilted card. */
const GLARE = 260;

/**
 * Tilts its content toward the pointer, with a soft light sweep across the surface.
 * Inert (flat, no glare) on touch devices and with reduced motion. Children can set
 * `transform: translateZ(...)` to float above the surface.
 */
export function Tilt({ children, max = 6, glare = true, className = "", innerClassName = "", style, perspective = 1100 }: {
  children: ReactNode;
  max?: number;
  glare?: boolean;
  className?: string;
  innerClassName?: string;
  style?: CSSProperties;
  perspective?: number;
}) {
  const reduce = useReducedMotion();
  const fine = useFinePointer();
  const active = fine && !reduce;

  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const spring = { stiffness: 140, damping: 18, mass: 0.6 };
  const rotateX = useSpring(useTransform(py, [0, 1], [max, -max]), spring);
  const rotateY = useSpring(useTransform(px, [0, 1], [-max, max]), spring);
  // Glare position in px from the card's top left; the gradient itself never changes, only its translate.
  const gx = useMotionValue(0);
  const gy = useMotionValue(0);
  const glareOpacity = useSpring(0, { stiffness: 120, damping: 20 });

  const reset = () => {
    px.set(0.5);
    py.set(0.5);
    glareOpacity.set(0);
  };

  return (
    <div className={className} style={{ perspective, ...style }}>
      <motion.div
        className={`relative h-full ${innerClassName}`}
        style={active ? { rotateX, rotateY, transformStyle: "preserve-3d" } : undefined}
        onPointerMove={
          active
            ? (e) => {
                const r = e.currentTarget.getBoundingClientRect();
                px.set((e.clientX - r.left) / r.width);
                py.set((e.clientY - r.top) / r.height);
                gx.set(e.clientX - r.left - GLARE);
                gy.set(e.clientY - r.top - GLARE);
                glareOpacity.set(1);
              }
            : undefined
        }
        onPointerLeave={active ? reset : undefined}
      >
        {children}
        {glare && active && (
          <motion.span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]" style={{ opacity: glareOpacity }}>
            <motion.span
              className="absolute left-0 top-0 rounded-full"
              style={{
                width: GLARE * 2,
                height: GLARE * 2,
                x: gx,
                y: gy,
                background: "radial-gradient(closest-side, rgb(255 240 210 / 0.09), transparent 96%)",
              }}
            />
          </motion.span>
        )}
      </motion.div>
    </div>
  );
}

/** Two slow pools of light behind every page: warm from the top right, a little cool from the left. */
export function Ambient() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div
        className="ambient-a absolute -right-[20vw] -top-[25vh] h-[90vh] w-[70vw] rounded-full"
        style={{ background: "radial-gradient(closest-side, rgb(233 180 76 / 0.10), transparent)" }}
      />
      <div
        className="ambient-b absolute -bottom-[30vh] -left-[25vw] h-[80vh] w-[60vw] rounded-full"
        style={{ background: "radial-gradient(closest-side, rgb(111 183 200 / 0.04), transparent)" }}
      />
      <div className="absolute inset-x-0 top-0 h-[40vh] bg-gradient-to-b from-[rgb(255_240_210/0.025)] to-transparent" />
    </div>
  );
}
