import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AuditRecord } from "@/lib/contracts";
import type { AuditStore } from "@/lib/services";

/**
 * Live store: the audit trail in Postgres. The whole AuditRecord
 * (checks, detention math, draft, evidence) is stored as one JSON
 * document — the dashboard reads it back exactly as produced.
 */
export class SupabaseAuditStore implements AuditStore {
  private client(): SupabaseClient {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY");
    return createClient(url, key, { auth: { persistSession: false } });
  }

  async all(): Promise<AuditRecord[]> {
    const { data, error } = await this.client()
      .from("audits")
      .select("payload")
      .order("audited_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map((r) => r.payload as AuditRecord);
  }

  async get(id: string): Promise<AuditRecord | null> {
    const { data, error } = await this.client().from("audits").select("payload").eq("id", id).maybeSingle();
    if (error) throw error;
    return (data?.payload as AuditRecord) ?? null;
  }

  async put(rec: AuditRecord): Promise<void> {
    const db = this.client();
    const { error } = await db.from("audits").upsert({
      id: rec.id,
      load_id: rec.loadId,
      message_id: rec.messageId,
      audited_at: rec.auditedAt,
      payload: rec,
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

  async delete(id: string): Promise<boolean> {
    const { data, error } = await this.client().from("audits").delete().eq("id", id).select("id");
    if (error) throw error;
    return (data?.length ?? 0) > 0;
  }
}
