"use client";

import { useEffect } from "react";

/**
 * Re-mounted on every navigation. The first, server-rendered page is shown as-is, fully visible,
 * whether or not JavaScript runs. Only later client-side navigations rise into place, with a CSS
 * animation (`.page-enter` in globals.css) that is switched off under prefers-reduced-motion.
 */
let navigated = false;

export default function Template({ children }: { children: React.ReactNode }) {
  // Read during render: false for the server render and its hydration (so they match), true afterwards.
  const animate = navigated;
  useEffect(() => {
    navigated = true;
  }, []);
  return <div className={animate ? "page-enter" : undefined}>{children}</div>;
}
