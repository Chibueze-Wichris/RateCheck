import { NextResponse } from "next/server";
import { ensureSeeded, getServices } from "@/lib/config";
import { getCurrentUser } from "@/lib/auth";
import { deleteLoad, LoadError, updateLoad } from "@/lib/loads";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

function fail(e: unknown) {
  if (e instanceof LoadError) {
    return NextResponse.json({ error: e.message }, { status: e.status });
  }
  console.error("loads route failed:", e);
  return NextResponse.json(
    { error: e instanceof Error ? e.message : "request failed" },
    { status: 500 }
  );
}

/** Signed-in owner scope. Returns null when signed out (live mode). */
async function scopedUser() {
  return getCurrentUser().catch(() => null);
}

/** GET /api/loads/[id] — read one of the caller's own records (other users' → 404). */
export async function GET(_req: Request, { params }: Ctx) {
  await ensureSeeded();
  const user = await scopedUser();
  if (!user) return NextResponse.json({ error: "Sign in to view audits" }, { status: 401 });
  const { id } = await params;
  const rec = await getServices().store.get(id, user.id);
  if (!rec) return NextResponse.json({ error: `No audit record ${id}` }, { status: 404 });
  return NextResponse.json({ record: rec });
}

/** PATCH /api/loads/[id] — operator edit (fields + verdict override), owner-scoped. */
export async function PATCH(req: Request, { params }: Ctx) {
  await ensureSeeded();
  const user = await scopedUser();
  if (!user) return NextResponse.json({ error: "Sign in to edit audits" }, { status: 401 });
  const { id } = await params;
  try {
    const body = await req.json().catch(() => null);
    const record = await updateLoad(getServices(), id, body, user.id);
    return NextResponse.json({ ok: true, record });
  } catch (e) {
    return fail(e);
  }
}

/** DELETE /api/loads/[id] — remove one of the caller's records (204, then 404 on retry). */
export async function DELETE(_req: Request, { params }: Ctx) {
  await ensureSeeded();
  const user = await scopedUser();
  if (!user) return NextResponse.json({ error: "Sign in to delete audits" }, { status: 401 });
  const { id } = await params;
  try {
    await deleteLoad(getServices(), id, user.id);
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    return fail(e);
  }
}
