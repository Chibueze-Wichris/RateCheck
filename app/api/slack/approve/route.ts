import { NextResponse } from "next/server";
import { ensureSeeded, getServices, isMock } from "@/lib/config";
import { approveDispute, ApprovalError } from "@/lib/approval";

export const dynamic = "force-dynamic";

/**
 * Preview approval endpoint — the "Approve & send dispute" button on the
 * simulated #ratecheck card. Live mode approves through Slack's signed
 * /api/slack/interactions instead.
 */
export async function POST(req: Request) {
  if (!isMock()) {
    return NextResponse.json({ error: "live mode approves via Slack interactions" }, { status: 400 });
  }
  // Serverless instances have separate memory: seed this one before looking
  // up the record, or a cold instance answers 404 for a bill another
  // instance already seeded.
  await ensureSeeded();
  try {
    const { recordId } = await req.json();
    if (!recordId || typeof recordId !== "string") {
      return NextResponse.json({ error: "recordId required" }, { status: 400 });
    }
    const rec = await approveDispute(getServices(), recordId);
    return NextResponse.json({ ok: true, approval: rec.approval });
  } catch (e) {
    if (e instanceof ApprovalError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    console.error("approve failed:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "approve failed" }, { status: 500 });
  }
}
