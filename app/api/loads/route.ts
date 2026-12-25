import { NextResponse } from "next/server";
import { ensureSeeded, getServices } from "@/lib/config";
import { getCurrentUser } from "@/lib/auth";
import { createLoad, LoadError } from "@/lib/loads";

export const dynamic = "force-dynamic";

/** POST /api/loads — manually create (and audit) a bill record, owned by the caller. */
export async function POST(req: Request) {
  await ensureSeeded(); // cold serverless instance → seed before writing
  const user = await getCurrentUser().catch(() => null);
  if (!user) {
    return NextResponse.json({ error: "Sign in to add a bill" }, { status: 401 });
  }
  try {
    const body = await req.json().catch(() => null);
    const record = await createLoad(getServices(), body, user.id);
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
