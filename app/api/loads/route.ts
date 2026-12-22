import { NextResponse } from "next/server";
import { ensureSeeded, getServices } from "@/lib/config";
import { createLoad, LoadError } from "@/lib/loads";

export const dynamic = "force-dynamic";

/** POST /api/loads — manually create (and audit) a bill record. */
export async function POST(req: Request) {
  await ensureSeeded(); // cold serverless instance → seed before writing
  try {
    const body = await req.json().catch(() => null);
    const record = await createLoad(getServices(), body);
    return NextResponse.json({ ok: true, id: record.id, record }, { status: 201 });
  } catch (e) {
    if (e instanceof LoadError) {
      return NextResponse.json({ error: e.message }, { status: e.status });
    }
    console.error("create load failed:", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "create failed" },
      { status: 500 }
    );
  }
}
