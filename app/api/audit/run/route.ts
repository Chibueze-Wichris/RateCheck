import { NextResponse } from "next/server";
import { getServices, isMock } from "@/lib/config";
import { getCurrentUser, systemOwnerId } from "@/lib/auth";
import { runInbox } from "@/lib/pipeline";

export const dynamic = "force-dynamic";

/**
 * Run one Gmail inbox audit.
 *
 * Callers:
 * - Dashboard button (POST, signed-in user in live mode)
 * - Scheduler (GET for Vercel Cron, or POST from Supabase pg_cron / external
 *   cron) with `Authorization: Bearer <CRON_SECRET>` or the ingest secret.
 *
 * The audit itself is idempotent: already-processed Gmail message IDs are
 * skipped, so a scheduler tick overlapping a manual click is safe.
 */
export async function POST(req: Request) {
  // Scheduler-secret callers create system-owned audits; dashboard clicks
  // create audits owned by the signed-in user (any sign-in method).
  if (hasSchedulerSecret(req)) return runOnce(systemOwnerId());
  const user = await getCurrentUser().catch(() => null);
  if (!isMock() && !user) {
    return NextResponse.json({ error: "Sign in to run an audit" }, { status: 401 });
  }
  return runOnce(user?.id);
}

export async function GET(req: Request) {
  if (!hasSchedulerSecret(req)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return runOnce(systemOwnerId());
}

function hasSchedulerSecret(req: Request): boolean {
  const ingestSecret = process.env.INGEST_SHARED_SECRET;
  if (ingestSecret && req.headers.get("x-ingest-secret") === ingestSecret) return true;

  const auth = req.headers.get("authorization") ?? "";
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && auth === `Bearer ${cronSecret}`) return true;
  if (ingestSecret && auth === `Bearer ${ingestSecret}`) return true;
  return false;
}

async function runOnce(ownerUserId?: string) {
  try {
    const result = await runInbox(getServices(), ownerUserId);
    return NextResponse.json({ processed: result.processed.length, skipped: result.skipped });
  } catch (e) {
    console.error("audit/run failed:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "audit failed" }, { status: 500 });
  }
}
