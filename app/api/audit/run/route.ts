import { NextResponse } from "next/server";
import { getServices } from "@/lib/config";
import { runInbox } from "@/lib/pipeline";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const result = await runInbox(getServices());
    return NextResponse.json({ processed: result.processed.length, skipped: result.skipped });
  } catch (e) {
    console.error("audit/run failed:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "audit failed" }, { status: 500 });
  }
}
