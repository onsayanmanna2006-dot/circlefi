"use client";

import { Component, type ReactNode } from "react";

/** Keeps a rendering error inside one panel: the rest of the page stays usable. */
export class Boundary extends Component<{ children: ReactNode; label: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(e: unknown) {
    console.error("Boundary:", this.props.label, e instanceof Error ? e.message : "unknown error");
  }
  render() {
    return this.state.failed ? (
      <p role="alert" className="mt-10 rounded-2xl border border-line-2 p-5 text-sm text-paper-2">
        The {this.props.label} could not be shown. The steps above are still correct; each one links to its transaction. Run it again to retry.
      </p>
    ) : (
      this.props.children
    );
  }
}
