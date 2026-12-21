import { describe, expect, it } from "vitest";
import {
  FixtureDocStore,
  FixtureMailbox,
  FixtureReader,
  MockSlackNotifier,
  MemoryAuditStore,
  goldenFixtures,
  type Services,
} from "@/lib/services";
import { processEnvelope, runInbox } from "@/lib/pipeline";
import { auditLoad } from "@/lib/audit/engine";
import { BillSchema, PodSchema, RateConSchema, type Bill, type Pod, type RateCon } from "@/lib/contracts";

/** Fresh, isolated service graph per test. */
function fresh(): Services & { backing: { audits: Map<string, never>; processed: Set<string> } } {
  const backing = { audits: new Map(), processed: new Set<string>() };
  return {
    backing: backing as never,
    reader: new FixtureReader(),
    mailbox: new FixtureMailbox(),
    docStore: new FixtureDocStore(),
    store: new MemoryAuditStore(backing),
    notifier: new MockSlackNotifier(),
  };
}

const fixtures = goldenFixtures();

/* ── THE golden set: 10 loads, verdicts proven before any Gmail code ────── */

describe("golden set — 10 synthetic loads", () => {
  it("has the full mix: 6 clean / 3 fake / 1 legit", () => {
    expect(fixtures).toHaveLength(10);
    const verdicts = fixtures.map((f) => f.expected.verdict);
    expect(verdicts.filter((v) => v === "CLEAN")).toHaveLength(6);
    expect(verdicts.filter((v) => v === "FAKE_FEE")).toHaveLength(3);
    expect(verdicts.filter((v) => v === "LEGIT_FEE")).toHaveLength(1);
  });

  for (const fx of fixtures) {
    it(`${fx.loadId} → ${fx.expected.verdict} (disputed $${fx.expected.disputedAmount})`, async () => {
      const deps = fresh();
      const rec = await processEnvelope(fx.envelope, deps);

      expect(rec.verdict).toBe(fx.expected.verdict);
      expect(rec.disputedAmount).toBeCloseTo(fx.expected.disputedAmount, 2);
      expect(rec.loadId).toBe(fx.loadId);

      // fake fees get a proof-backed draft + a Slack alert; clean/legit get neither
      if (fx.expected.verdict === "FAKE_FEE") {
        expect(rec.draft, "fake fee must produce a draft reply").not.toBeNull();
        expect(rec.draft!.body).toContain(fx.loadId);
        expect(rec.draft!.body).toContain(rec.invoiceNumber);
        expect(rec.slackPayload).not.toBeNull();
        expect(rec.slackPayload!.text).toContain("RateCheck");
      } else {
        expect(rec.draft).toBeNull();
        expect(rec.slackPayload).toBeNull();
      }

      // every check must carry a human-readable detail
      expect(rec.checks.length).toBeGreaterThanOrEqual(4);
      for (const c of rec.checks) expect(c.detail.length).toBeGreaterThan(3);
    });
  }

  it("the three fake fees total $525 of disputeable money", () => {
    const total = fixtures
      .filter((f) => f.expected.verdict === "FAKE_FEE")
      .reduce((a, f) => a + f.expected.disputedAmount, 0);
    expect(total).toBe(525);
  });

  it("the legit detention (L-1010) is proven by the POD: 4.5h wait → 3 billable hours", async () => {
    const fx = fixtures.find((f) => f.loadId === "L-1010")!;
    const rec = await processEnvelope(fx.envelope, fresh());
    expect(rec.detention).toBeDefined();
    expect(rec.detention!.waitHours).toBeCloseTo(4.5, 5);
    expect(rec.detention!.allowedHours).toBe(3);
    expect(rec.detention!.allowedAmount).toBe(225);
    expect(rec.detention!.billedAmount).toBe(225);
    expect(rec.detention!.disputedAmount).toBe(0);
  });
});

/* ── pipeline behaviour ────────────────────────────────────────────────── */

describe("pipeline", () => {
  it("processes the whole inbox exactly once — retries are idempotent", async () => {
    const deps = fresh();
    const first = await runInbox(deps);
    expect(first.processed).toHaveLength(10);

    // same mailbox again: nothing new to list
    const second = await runInbox(deps);
    expect(second.processed).toHaveLength(0);

    // a retried cron tick — fresh mailbox re-delivers the SAME messages —
    // must be deduped by message ID in the store, not double-counted
    deps.mailbox = new FixtureMailbox();
    const retry = await runInbox(deps);
    expect(retry.processed).toHaveLength(0);
    expect(retry.skipped).toBe(10);

    const records = await deps.store.all();
    expect(records).toHaveLength(10); // no double-counting
  });

  it("drafts mention the money being disputed, in dollars", async () => {
    const fx = fixtures.find((f) => f.loadId === "L-1008")!; // $225 overclaim
    const rec = await processEnvelope(fx.envelope, fresh());
    expect(rec.draft!.body).toContain("$225.00");
    expect(rec.draft!.subject).toContain("$225.00");
  });
});

/* ── engine unit tests (cases beyond the golden set) ───────────────────── */

const baseRateCon = RateConSchema.parse({
  loadId: "U-1",
  linehaul: 2000,
  fuel: 100,
  freeHours: 2,
  detentionRatePerHour: 75,
});
const basePod = PodSchema.parse({
  loadId: "U-1",
  deliveryDate: "2026-12-10",
  arrival: "2026-12-10T06:00:00-06:00",
  departure: "2026-12-10T10:00:00-06:00", // 4h wait
});
function billWith(items: { code: string; description?: string; amount: number; quantity?: number }[]): Bill {
  return BillSchema.parse({
    invoiceNumber: "U-100",
    invoiceDate: "2026-12-11",
    loadId: "U-1",
    carrierName: "Unit Carrier",
    lineItems: items,
    total: items.reduce((a, b) => a + b.amount, 0),
  });
}

describe("detention rule variants", () => {
  it("disputes the rate difference when the carrier bills $85/hr against an agreed $75/hr", () => {
    const bill = billWith([
      { code: "LINEHAUL", amount: 2000 },
      { code: "FUEL", amount: 100 },
      { code: "DETENTION", amount: 340, quantity: 4 }, // 4h @ $85
    ]);
    const r = auditLoad(bill, baseRateCon, basePod);
    // wait 4h − 2 free = 2 billable × $75 = $150 allowed; $340 billed → $190 disputed
    expect(r.verdict).toBe("FAKE_FEE");
    expect(r.disputedAmount).toBe(190);
    expect(r.detention!.allowedAmount).toBe(150);
  });

  it("returns NEEDS_HUMAN — never a guess — when detention is billed but POD timestamps are missing", () => {
    const bill = billWith([
      { code: "LINEHAUL", amount: 2000 },
      { code: "FUEL", amount: 100 },
      { code: "DETENTION", amount: 200 },
    ]);
    const r = auditLoad(bill, baseRateCon, PodSchema.parse({ loadId: "U-1", deliveryDate: "2026-12-10" }));
    expect(r.verdict).toBe("NEEDS_HUMAN");
  });

  it("honours per-load free time (3 free hours configured on the RateCon)", () => {
    const bill = billWith([
      { code: "LINEHAUL", amount: 2000 },
      { code: "FUEL", amount: 100 },
      { code: "DETENTION", amount: 75, quantity: 1 },
    ]);
    const rc3 = RateConSchema.parse({ ...baseRateCon, freeHours: 3 });
    // 4h wait − 3 free = 1 billable × $75 = $75 = billed → legit
    const r = auditLoad(bill, rc3, basePod);
    expect(r.verdict).toBe("LEGIT_FEE");
    expect(r.disputedAmount).toBe(0);
  });

  it("disputes detention in full when no detention terms were agreed", () => {
    const bill = billWith([
      { code: "LINEHAUL", amount: 2000 },
      { code: "FUEL", amount: 100 },
      { code: "DETENTION", amount: 150 },
    ]);
    const noTerms = RateConSchema.parse({ ...baseRateCon, detentionRatePerHour: null });
    const r = auditLoad(bill, noTerms, basePod);
    expect(r.verdict).toBe("FAKE_FEE");
    expect(r.disputedAmount).toBe(150);
  });

  it("catches an accessorial that was never on the RateCon", () => {
    const bill = billWith([
      { code: "LINEHAUL", amount: 2000 },
      { code: "FUEL", amount: 100 },
      { code: "RESURFACE", amount: 85 },
    ]);
    const r = auditLoad(bill, baseRateCon, basePod);
    expect(r.verdict).toBe("FAKE_FEE");
    expect(r.disputedAmount).toBe(85);
  });
});
