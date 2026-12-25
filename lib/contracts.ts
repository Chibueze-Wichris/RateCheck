import { z } from "zod";

/* ── Documents ─────────────────────────────────────────────────────────── */

export const LineItemSchema = z.object({
  code: z.string(), // LINEHAUL | FUEL | DETENTION | LUMPER | …
  description: z.string().default(""),
  amount: z.number(), // always positive as printed on the bill
  quantity: z.number().optional(),
  unit: z.string().optional(),
});
export type LineItem = z.infer<typeof LineItemSchema>;

export const BillSchema = z.object({
  invoiceNumber: z.string(),
  invoiceDate: z.string(),
  loadId: z.string(),
  carrierName: z.string().optional(),
  lineItems: z.array(LineItemSchema).min(1),
  total: z.number(),
});
export type Bill = z.infer<typeof BillSchema>;

export const RateConSchema = z.object({
  loadId: z.string(),
  currency: z.string().default("USD"),
  linehaul: z.number(),
  fuel: z.number().nullish(), // agreed fuel surcharge (null = none agreed)
  freeHours: z.number().default(2), // configurable per load
  detentionRatePerHour: z.number().nullish(), // null = no detention agreed
  accessorials: z
    .array(z.object({ code: z.string(), amount: z.number().nullish() }))
    .default([]),
  signedAt: z.string().nullish(),
});
export type RateCon = z.infer<typeof RateConSchema>;

export const PodSchema = z.object({
  loadId: z.string(),
  deliveryDate: z.string(),
  arrival: z.string().nullish(), // ISO datetime — when the truck reached the dock
  departure: z.string().nullish(), // ISO datetime — when it left
  signedBy: z.string().nullish(),
  notes: z.string().nullish(),
});
export type Pod = z.infer<typeof PodSchema>;

/* ── Mail ──────────────────────────────────────────────────────────────── */

export const AttachmentSchema = z.object({
  filename: z.string(),
  contentType: z.string().default("application/pdf"),
  contentText: z.string().optional(), // mock: fixture JSON
  contentBase64: z.string().optional(), // live: PDF bytes
});
export type Attachment = z.infer<typeof AttachmentSchema>;

export const EnvelopeSchema = z.object({
  messageId: z.string(),
  threadId: z.string().optional(),
  from: z.string(),
  subject: z.string(),
  receivedAt: z.string(),
  attachments: z.array(AttachmentSchema).min(1),
});
export type Envelope = z.infer<typeof EnvelopeSchema>;

/* ── Audit outcome ─────────────────────────────────────────────────────── */

export const CheckStatus = z.enum(["pass", "fail", "warn", "needs_review", "skipped"]);
export type CheckStatus = z.infer<typeof CheckStatus>;

export const CheckSchema = z.object({
  id: z.string(),
  label: z.string(),
  status: CheckStatus,
  detail: z.string(),
  disputedAmount: z.number().optional(),
});
export type Check = z.infer<typeof CheckSchema>;

export const VerdictKind = z.enum(["CLEAN", "LEGIT_FEE", "FAKE_FEE", "NEEDS_HUMAN"]);
export type VerdictKind = z.infer<typeof VerdictKind>;

export const DetentionMathSchema = z.object({
  arrival: z.string().nullish(),
  departure: z.string().nullish(),
  waitHours: z.number().nullish(),
  freeHours: z.number(),
  allowedHours: z.number().nullish(),
  billedHours: z.number().nullish(),
  ratePerHour: z.number().nullish(),
  allowedAmount: z.number(),
  billedAmount: z.number(),
  disputedAmount: z.number(),
});
export type DetentionMath = z.infer<typeof DetentionMathSchema>;

export const DraftSchema = z.object({
  subject: z.string(),
  body: z.string(),
});
export type Draft = z.infer<typeof DraftSchema>;

export const ApprovalSchema = z.object({
  status: z.enum(["pending", "sent"]),
  sentAt: z.string().optional(),
  sentTo: z.string().optional(),
  /** true when the preview simulated the Gmail send (no live credentials) */
  simulated: z.boolean().optional(),
});
export type Approval = z.infer<typeof ApprovalSchema>;

export const ThreadSchema = z.object({
  channel: z.string(),
  ts: z.string(),
  postedAt: z.string(),
});
export type Thread = z.infer<typeof ThreadSchema>;

export const SlackPayloadSchema = z.object({
  text: z.string(),
});
export type SlackPayload = z.infer<typeof SlackPayloadSchema>;

export const AuditRecordSchema = z.object({
  id: z.string(),
  /**
   * Supabase auth user id of the signed-in user whose action created this
   * audit. Absent = system/legacy audit (scheduler, Slack upload, or rows
   * created before ownership existed); those stay visible to any signed-in
   * user, owned audits are visible only to their owner.
   */
  userId: z.string().optional(),
  loadId: z.string(),
  invoiceNumber: z.string(),
  carrierName: z.string().optional(),
  messageId: z.string(),
  emailFrom: z.string(),
  emailSubject: z.string(),
  receivedAt: z.string(),
  verdict: VerdictKind,
  billedTotal: z.number(),
  disputedAmount: z.number(),
  checks: z.array(CheckSchema),
  detention: DetentionMathSchema.optional(),
  draft: DraftSchema.nullable().default(null),
  slackPayload: SlackPayloadSchema.nullable().default(null),
  /** the #ratecheck thread reply this audit produced */
  thread: ThreadSchema.optional(),
  /** dispute-approval lifecycle: pending → sent (one click from Slack) */
  approval: ApprovalSchema.optional(),
  evidence: z.object({
    bill: BillSchema,
    rateCon: RateConSchema.nullable(),
    pod: PodSchema.nullable(),
  }),
  auditedAt: z.string(),
});
export type AuditRecord = z.infer<typeof AuditRecordSchema>;
