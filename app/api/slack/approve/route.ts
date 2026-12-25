import { NextResponse } from "next/server";
import { ensureSeeded, getServices, isMock } from "@/lib/config";
import { getCurrentUser } from "@/lib/auth";
import { approveDispute, ApprovalError } from "@/lib/approval";

export const dynamic = "force-dynamic";

/**
 * Approval endpoint for the in-app #ratecheck page.
 *
 * Mock mode simulates the Gmail send. Live mode sends the real dispute, but
 * only for a signed-in user: the page button is an explicit human click, and
 * this endpoint must never become an unauthenticated "send email" URL.
 * (The real Slack button uses the signed /api/slack/interactions endpoint.)
 */
export async function POST(req: Request) {
  const user = await getCurrentUser().catch(() => null);
  if (!isMock() && !user) {
    return NextResponse.json({ error: "Sign in to approve disputes" }, { status: 401 });
  }

  // Serverless instances have separate memory in mock mode: seed this one
  // before looking up the record. No-op in live mode.
  await ensureSeeded();

  try {
    const { recordId } = await req.json();
    if (!recordId || typeof recordId !== "string") {
      return NextResponse.json({ error: "recordId required" }, { status: 400 });
    }
    // Scoped to the signed-in user: the #ratecheck page only renders their
    // own audits, and this endpoint can only approve those same audits.
    const rec = await approveDispute(getServices(), recordId, user?.id);
    return NextResponse.json({ ok: true, approval: rec.approval });
  } catch (e) {
    if (e instanceof ApprovalError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    console.error("approve failed:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "approve failed" }, { status: 500 });
  }
}
