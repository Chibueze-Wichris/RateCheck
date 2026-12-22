import { describe, expect, it } from "vitest";
import {
  FixtureDocStore,
  FixtureMailbox,
  FixtureReader,
  MemoryAuditStore,
  MockSlackNotifier,
  type Services,
} from "@/lib/services";
import { createLoad, deleteLoad, LoadError, updateLoad } from "@/lib/loads";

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

async function expectLoadError(p: Promise<unknown>, status: number) {
  try {
    await p;
    throw new Error("expected LoadError, got success");
  } catch (e) {
    expect(e).toBeInstanceOf(LoadError);
    expect((e as LoadError).status).toBe(status);
  }
}

describe("CRUD core (lib/loads)", () => {
  it("create: unknown load audits to NEEDS_HUMAN and persists evidence", async () => {
    const s = fresh();
    const rec = await createLoad(s, {
      loadId: "L-9001",
      invoiceNumber: "MAN-1",
      billedTotal: 1000,
      carrierName: "Test Carrier",
    });

    expect(rec.id.startsWith("audit-L-9001-")).toBe(true);
    expect(rec.verdict).toBe("NEEDS_HUMAN");
    expect(rec.evidence.bill.total).toBe(1000);
    expect(rec.checks[0].status).toBe("needs_review");
    expect(await s.store.get(rec.id)).not.toBeNull();
  });

  it("create: overbilled fixture load runs the real engine → FAKE_FEE + draft + pending approval", async () => {
    const s = fresh();
    const rec = await createLoad(s, {
      loadId: "L-1007",
      invoiceNumber: "RC-9999",
      billedTotal: 2300,
    });

    expect(rec.verdict).toBe("FAKE_FEE");
    expect(rec.disputedAmount).toBeGreaterThan(0);
    expect(rec.draft).not.toBeNull();
    expect(rec.approval?.status).toBe("pending");
    expect(rec.evidence.rateCon).not.toBeNull();
  });

  it("create: validates required fields with 400s", async () => {
    const s = fresh();
    await expectLoadError(createLoad(s, { invoiceNumber: "X", billedTotal: 10 }), 400);
    await expectLoadError(createLoad(s, { loadId: "L-1", billedTotal: 10 }), 400);
    await expectLoadError(
      createLoad(s, { loadId: "L-1", invoiceNumber: "X", billedTotal: 0 }),
      400
    );
  });

  it("update: verdict override + billedTotal keeps the bill coherent", async () => {
    const s = fresh();
    const rec = await createLoad(s, { loadId: "L-9002", invoiceNumber: "MAN-2", billedTotal: 500 });

    const updated = await updateLoad(s, rec.id, {
      verdict: "CLEAN",
      billedTotal: 1200,
      disputedAmount: 0,
    });

    expect(updated.verdict).toBe("CLEAN");
    expect(updated.billedTotal).toBe(1200);
    expect(updated.evidence.bill.total).toBe(1200);
    expect(updated.evidence.bill.lineItems[0].amount).toBe(1200);
    expect((await s.store.get(rec.id))?.verdict).toBe("CLEAN");
  });

  it("update: unknown id → 404, no fields → 400, bad verdict → 400", async () => {
    const s = fresh();
    await expectLoadError(updateLoad(s, "audit-nope-00000000", { verdict: "CLEAN" }), 404);

    const rec = await createLoad(s, { loadId: "L-9003", invoiceNumber: "MAN-3", billedTotal: 10 });
    await expectLoadError(updateLoad(s, rec.id, { nickname: "x" }), 400);
    await expectLoadError(updateLoad(s, rec.id, { verdict: "MAYBE" }), 400);
  });

  it("delete: removes the record once; a second delete → 404", async () => {
    const s = fresh();
    const rec = await createLoad(s, { loadId: "L-9004", invoiceNumber: "MAN-4", billedTotal: 10 });

    await deleteLoad(s, rec.id);
    expect(await s.store.get(rec.id)).toBeNull();
    await expectLoadError(deleteLoad(s, rec.id), 404);
  });
});
