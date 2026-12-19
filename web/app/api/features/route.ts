// Tells the page which optional server features are configured. Booleans only: never a value, name or secret.
import { NextResponse } from "next/server";
import { escrowAvailable } from "@/lib/env";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({ escrow: escrowAvailable() }, { headers: { "cache-control": "no-store" } });
}
