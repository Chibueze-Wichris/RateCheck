import type { Attachment, Bill, Envelope, Pod, RateCon, AuditRecord, SlackPayload } from "@/lib/contracts";
import { BillSchema, EnvelopeSchema, PodSchema, RateConSchema } from "@/lib/contracts";

/* ── service interfaces ────────────────────────────────────────────────── */

export interface DocReader {
  readBill(att: Attachment): Promise<Bill>;
}
export interface Mailbox {
  listUnprocessed(): Promise<Envelope[]>;
  markProcessed(messageId: string): Promise<void>;
}
export interface DocStore {
  getRateCon(loadId: string): Promise<RateCon | null>;
  getPod(loadId: string): Promise<Pod | null>;
}
/**
 * Owner scoping for every read/delete:
 * - `ownerUserId` omitted  → trusted/system call (tests, the signed Slack
 *   interaction endpoint): sees everything.
 * - `ownerUserId` provided → a signed-in user: sees records they created
 *   plus unowned system/legacy records, never another user's audits.
 *   (Other users' records behave exactly like nonexistent ones — 404/null.)
 */
export interface AuditStore {
  all(ownerUserId?: string): Promise<AuditRecord[]>;
  get(id: string, ownerUserId?: string): Promise<AuditRecord | null>;
  put(rec: AuditRecord): Promise<void>;
  isProcessed(messageId: string): Promise<boolean>;
  /** Remove one audit record. Returns false when the id never existed (or, when scoped, is not the caller's). */
  delete(id: string, ownerUserId?: string): Promise<boolean>;
}

/** True when `ownerUserId` may see this record (see AuditStore scoping rules). */
export function visibleTo(rec: AuditRecord, ownerUserId?: string): boolean {
  return !ownerUserId || !rec.userId || rec.userId === ownerUserId;
}
export interface Notifier {
  send(payload: SlackPayload, record: AuditRecord): Promise<void>;
}
export interface Services {
  reader: DocReader;
  mailbox: Mailbox;
  docStore: DocStore;
  store: AuditStore;
  notifier: Notifier;
}

/* ── mock implementations (preview / evals) ────────────────────────────── */

import fs from "node:fs";
import path from "node:path";

export const GOLDEN_DIR = path.join(process.cwd(), "data", "golden");

export function goldenFixtures(): {
  loadId: string;
  envelope: Envelope;
  rateCon: RateCon;
  pod: Pod;
  expected: { verdict: string; disputedAmount: number; note?: string };
}[] {
  if (!fs.existsSync(GOLDEN_DIR)) return [];
  return fs
    .readdirSync(GOLDEN_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(fs.readFileSync(path.join(GOLDEN_DIR, f), "utf8")));
}

export class FixtureReader implements DocReader {
  async readBill(att: Attachment): Promise<Bill> {
    if (!att.contentText) throw new Error(`FixtureReader: attachment ${att.filename} has no text content`);
    return BillSchema.parse(JSON.parse(att.contentText));
  }
}

export class FixtureMailbox implements Mailbox {
  private processed = new Set<string>();
  async listUnprocessed(): Promise<Envelope[]> {
    return goldenFixtures()
      .map((f) => f.envelope)
      .filter((e) => !this.processed.has(e.messageId))
      .map((e) => EnvelopeSchema.parse(e));
  }
  async markProcessed(messageId: string): Promise<void> {
    this.processed.add(messageId);
  }
}

export class FixtureDocStore implements DocStore {
  private fixture(loadId: string) {
    const p = path.join(GOLDEN_DIR, `${loadId}.json`);
    if (!fs.existsSync(p)) return null;
    return JSON.parse(fs.readFileSync(p, "utf8"));
  }
  async getRateCon(loadId: string): Promise<RateCon | null> {
    const f = this.fixture(loadId);
    return f ? RateConSchema.parse(f.rateCon) : null;
  }
  async getPod(loadId: string): Promise<Pod | null> {
    const f = this.fixture(loadId);
    return f ? PodSchema.parse(f.pod) : null;
  }
}

/** In-memory audit store, survives Next.js HMR via globalThis. Idempotent by messageId. */
export class MemoryAuditStore implements AuditStore {
  private audits: Map<string, AuditRecord>;
  private processed: Set<string>;
  constructor(backing?: { audits: Map<string, AuditRecord>; processed: Set<string> }) {
    if (backing) {
      this.audits = backing.audits;
      this.processed = backing.processed;
    } else {
      const g = globalThis as unknown as {
        __ratecheckStore?: { audits: Map<string, AuditRecord>; processed: Set<string> };
      };
      if (!g.__ratecheckStore) g.__ratecheckStore = { audits: new Map(), processed: new Set() };
      this.audits = g.__ratecheckStore.audits;
      this.processed = g.__ratecheckStore.processed;
    }
  }
  async all(ownerUserId?: string): Promise<AuditRecord[]> {
    return [...this.audits.values()]
      .filter((r) => visibleTo(r, ownerUserId))
      .sort((a, b) => b.auditedAt.localeCompare(a.auditedAt));
  }
  async get(id: string, ownerUserId?: string): Promise<AuditRecord | null> {
    const rec = this.audits.get(id) ?? null;
    return rec && visibleTo(rec, ownerUserId) ? rec : null;
  }
  async put(rec: AuditRecord): Promise<void> {
    this.audits.set(rec.id, rec);
    this.processed.add(rec.messageId);
  }
  async isProcessed(messageId: string): Promise<boolean> {
    return this.processed.has(messageId);
  }
  async delete(id: string, ownerUserId?: string): Promise<boolean> {
    // Only the audit row goes away; the messageId stays "processed" so a
    // later inbox run cannot silently resurrect the record.
    if (!(await this.get(id, ownerUserId))) return false;
    return this.audits.delete(id);
  }
}

/**
 * Preview transport for Slack: alerts are carried on the record itself
 * (slackPayload), which the dashboard inbox and the simulated #ratecheck
 * channel both render. No network in mock mode.
 */
export class MockSlackNotifier implements Notifier {
  async send(_payload: SlackPayload, _record: AuditRecord): Promise<void> {
    /* payload already attached to the record by the pipeline; nothing else to do */
  }
}
