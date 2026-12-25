import { NextResponse } from "next/server";
import type { Envelope } from "@/lib/contracts";
import { EnvelopeSchema } from "@/lib/contracts";
import { getServices, isMock } from "@/lib/config";
import { systemOwnerId } from "@/lib/auth";
import { runInbox, processEnvelope } from "@/lib/pipeline";

export const dynamic = "force-dynamic";

/**
 * Live ingest endpoint — called by the Supabase Edge Function
 * (supabase/functions/gmail-poll) after it pulls new Gmail messages.
 * Protected by INGEST_SHARED_SECRET. Idempotent by message ID.
 */
export async function POST(req: Request) {
  const secret = process.env.INGEST_SHARED_SECRET;
  if (!secret || req.headers.get("x-ingest-secret") !== secret) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (isMock()) {
    return NextResponse.json({ error: "ingest only runs in live mode" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const services = getServices();
    let processed = 0;
    let skipped = 0;

    if (Array.isArray(body?.envelopes)) {
      for (const raw of body.envelopes as Envelope[]) {
        const env = EnvelopeSchema.parse(raw);
        if (await services.store.isProcessed(env.messageId)) {
          skipped++;
          continue;
        }
        await processEnvelope(env, services, systemOwnerId());
        await services.mailbox.markProcessed(env.messageId);
        processed++;
      }
    } else {
      const r = await runInbox(services, systemOwnerId());
      processed = r.processed.length;
      skipped = r.skipped;
    }

    return NextResponse.json({ processed, skipped });
  } catch (e) {
    console.error("ingest failed:", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "ingest failed" }, { status: 500 });
  }
}
