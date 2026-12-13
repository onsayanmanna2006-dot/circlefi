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

/**
 * Tilts its content toward the pointer. Inert (flat) on touch devices and with reduced motion.
 * Children can set `transform: translateZ(...)` to float above the surface.
 */
export function Tilt({ children, max = 6, className = "", innerClassName = "", style, perspective = 1100 }: {
  children: ReactNode;
  max?: number;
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
              }
            : undefined
        }
        onPointerLeave={active ? () => (px.set(0.5), py.set(0.5)) : undefined}
      >
        {children}
      </motion.div>
    </div>
  );
}
