import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AuditRecord } from "@/lib/contracts";
import { visibleTo, type AuditStore } from "@/lib/services";

/**
 * Live store: the audit trail in Postgres. The whole AuditRecord
 * (checks, detention math, draft, evidence) is stored as one JSON
 * document — the dashboard reads it back exactly as produced.
 *
 * Ownership lives in the `user_id` column (migration 0003): every read is
 * scoped to the calling user — signed-in users see their own audits plus
 * unowned system/legacy rows, never another user's. Omitting the owner
 * means a trusted system call (tests, signed Slack interactions).
 * The column is the source of truth on read and is written back from the
 * record on `put`, so an unscoped approve/edit can never steal ownership.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class SupabaseAuditStore implements AuditStore {
  private client(): SupabaseClient {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
    return createClient(url, key, { auth: { persistSession: false } });
  }

  private withOwner(row: { payload: unknown; user_id?: string | null }): AuditRecord {
    const rec = row.payload as AuditRecord;
    return { ...rec, userId: row.user_id ?? rec.userId ?? undefined };
  }

  async all(ownerUserId?: string): Promise<AuditRecord[]> {
    if (ownerUserId && !UUID_RE.test(ownerUserId)) return [];
    let q = this.client()
      .from("audits")
      .select("payload, user_id")
      .order("audited_at", { ascending: false });
    // Owner value is interpolated into the PostgREST filter — UUID_RE above
    // guarantees it carries no filter syntax.
    if (ownerUserId) q = q.or(`user_id.eq.${ownerUserId},user_id.is.null`);
    const { data, error } = await q;
    if (error) throw error;
    return (data ?? []).map((r) => this.withOwner(r as { payload: unknown; user_id?: string | null }));
  }

  async get(id: string, ownerUserId?: string): Promise<AuditRecord | null> {
    const { data, error } = await this.client()
      .from("audits")
      .select("payload, user_id")
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const rec = this.withOwner(data as { payload: unknown; user_id?: string | null });
    return visibleTo(rec, ownerUserId) ? rec : null;
  }

  async put(rec: AuditRecord): Promise<void> {
    const db = this.client();
    const { error } = await db.from("audits").upsert({
      id: rec.id,
      load_id: rec.loadId,
      message_id: rec.messageId,
      audited_at: rec.auditedAt,
      payload: rec,
      // Only real auth-user UUIDs may own a row (FK to auth.users); anything
      // else (mock demo id, unset) writes an unowned system audit.
      user_id: rec.userId && UUID_RE.test(rec.userId) ? rec.userId : null,
    });
    if (error) throw error;
    const { error: pErr } = await db.from("processed_messages").upsert(
      { message_id: rec.messageId },
      { ignoreDuplicates: true }
    );
    if (pErr) throw pErr;
  }

  async isProcessed(messageId: string): Promise<boolean> {
    const { data, error } = await this.client()
      .from("processed_messages")
      .select("message_id")
      .eq("message_id", messageId)
      .maybeSingle();
    if (error) throw error;
    return data != null;
  }

  async delete(id: string, ownerUserId?: string): Promise<boolean> {
    // Scoped lookup first so another user's row deletes nothing (and 404s).
    if (!(await this.get(id, ownerUserId))) return false;
    const { data, error } = await this.client().from("audits").delete().eq("id", id).select("id");
    if (error) throw error;
    return (data?.length ?? 0) > 0;
  }
}
