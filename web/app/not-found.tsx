import type { Metadata } from "next";
import { EmptyState, LinkButton } from "@/components/ui";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="mx-auto max-w-3xl px-5 pt-20 sm:px-8">
      <EmptyState title="This page isn’t part of any circle" action={<LinkButton href="/">Back to CircleFi</LinkButton>}>
        The link may be mistyped or out of date.
      </EmptyState>
    </div>
  );
}
