import { describe, expect, it } from "vitest";
import {
  FixtureDocStore,
  FixtureMailbox,
  FixtureReader,
  MemoryAuditStore,
  MockSlackNotifier,
  goldenFixtures,
  type Services,
} from "@/lib/services";
import { runInbox } from "@/lib/pipeline";
import { approveDispute, ApprovalError } from "@/lib/approval";

function fresh(): Services {
  const backing = { audits: new Map(), processed: new Set<string>() };
  return {
    reader: new FixtureReader(),
    mailbox: new FixtureMailbox(),
    docStore: new FixtureDocStore(),
    store: new MemoryAuditStore(backing),
    notifier: new MockSlackNotifier(),
  };
}

describe("Slack thread + dispute approval lifecycle", () => {
  it("every audited bill gets a #ratecheck thread reply; only fake fees get an approval button", async () => {
    const deps = fresh();
    await runInbox(deps);
    const records = await deps.store.all();

    for (const r of records) {
      expect(r.thread, `${r.loadId} should have a thread reply`).toBeDefined();
      expect(r.thread!.channel).toBe("#ratecheck");
    }

    const fake = records.filter((r) => r.verdict === "FAKE_FEE");
    const cleanish = records.filter((r) => r.verdict !== "FAKE_FEE");
    expect(fake).toHaveLength(3);
    expect(cleanish).toHaveLength(7);

    for (const r of fake) {
      expect(r.approval?.status, `${r.loadId} fake fee starts pending`).toBe("pending");
    }
    for (const r of cleanish) {
      expect(r.approval, `${r.loadId} should not be approvable`).toBeUndefined();
    }
  });

  it("approving sends (simulates) the dispute exactly once — retries are idempotent", async () => {
    const deps = fresh();
    await runInbox(deps);
    const fake = (await deps.store.all()).find((r) => r.verdict === "FAKE_FEE")!;

    const approved = await approveDispute(deps, fake.id);
    expect(approved.approval?.status).toBe("sent");
    expect(approved.approval?.sentTo).toBe(fake.emailFrom);
    expect(approved.approval?.simulated).toBe(true); // preview has no Gmail credentials
    expect(approved.approval?.sentAt).toBeTruthy();

    const again = await approveDispute(deps, fake.id);
    expect(again.approval?.sentAt).toBe(approved.approval?.sentAt); // no double-send
  });

  it("refuses to approve clean or unknown records", async () => {
    const deps = fresh();
    await runInbox(deps);
    const clean = (await deps.store.all()).find((r) => r.verdict === "CLEAN")!;

    await expect(approveDispute(deps, clean.id)).rejects.toThrowError(ApprovalError);
    await expect(approveDispute(deps, "audit-nope-000")).rejects.toMatchObject({ status: 404 });
  });

  it("the draft that gets approved is proof-backed: cites load, invoice and the disputed dollars", async () => {
    const fixtures = goldenFixtures();
    const fx = fixtures.find((f) => f.loadId === "L-1007")!;
    const deps = fresh();
    await runInbox(deps);
    const rec = (await deps.store.all()).find((r) => r.loadId === "L-1007")!;

    expect(rec.draft!.body).toContain("L-1007");
    expect(rec.draft!.body).toContain(rec.invoiceNumber);
    expect(rec.draft!.body).toContain("$150.00");
    expect(rec.draft!.subject).toContain("Dispute");
    expect(fx.expected.disputedAmount).toBe(150);
  });
});
