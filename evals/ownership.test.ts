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
import { runInbox } from "@/lib/pipeline";
import { approveDispute, ApprovalError } from "@/lib/approval";

const A = "user-a";
const B = "user-b";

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

describe("per-user audit ownership", () => {
  it("manual bills: only the creator can see, edit, or delete the record", async () => {
    const s = fresh();
    const rec = await createLoad(
      s,
      { loadId: "L-9101", invoiceNumber: "OWN-1", billedTotal: 900 },
      A
    );
    expect(rec.userId).toBe(A);

    // Dashboard / #ratecheck page scoping is store.all(ownerId):
    expect((await s.store.all(A)).map((r) => r.id)).toContain(rec.id);
    expect(await s.store.all(B)).toHaveLength(0);
    expect(await s.store.get(rec.id, B)).toBeNull();
    expect(await s.store.get(rec.id, A)).not.toBeNull();

    await expectLoadError(updateLoad(s, rec.id, { billedTotal: 1 }, B), 404);
    await expectLoadError(deleteLoad(s, rec.id, B), 404);
    // B's failed attempts changed nothing:
    expect((await s.store.get(rec.id, A))?.billedTotal).toBe(900);

    const updated = await updateLoad(s, rec.id, { billedTotal: 950 }, A);
    expect(updated.billedTotal).toBe(950);
    expect(updated.userId).toBe(A);

    await deleteLoad(s, rec.id, A);
    expect(await s.store.get(rec.id, A)).toBeNull();
  });

  it("inbox audits: stamped with the user who ran the audit, invisible to others", async () => {
    const s = fresh();
    const { processed } = await runInbox(s, A);
    expect(processed.length).toBeGreaterThan(0);
    expect(processed.every((r) => r.userId === A)).toBe(true);

    expect(await s.store.all(B)).toHaveLength(0);
    const aList = await s.store.all(A);
    expect(aList).toHaveLength(processed.length);
    expect(await s.store.get(processed[0].id, B)).toBeNull();
  });

  it("approvals: another user cannot approve your dispute (404, nothing sent)", async () => {
    const s = fresh();
    const rec = await createLoad(
      s,
      { loadId: "L-1007", invoiceNumber: "RC-OWN", billedTotal: 2300 },
      A
    );
    expect(rec.verdict).toBe("FAKE_FEE");
    expect(rec.approval?.status).toBe("pending");

    await expect(approveDispute(s, rec.id, B)).rejects.toMatchObject({ status: 404 });
    await expect(approveDispute(s, rec.id, B)).rejects.toThrowError(ApprovalError);
    expect((await s.store.get(rec.id, A))?.approval?.status).toBe("pending");

    const approved = await approveDispute(s, rec.id, A);
    expect(approved.approval?.status).toBe("sent");
  });

  it("unowned system audits stay visible to every signed-in user", async () => {
    const s = fresh();
    const rec = await createLoad(s, { loadId: "L-9102", invoiceNumber: "SYS-1", billedTotal: 100 });
    expect(rec.userId).toBeUndefined();
    expect((await s.store.all(A)).map((r) => r.id)).toContain(rec.id);
    expect((await s.store.all(B)).map((r) => r.id)).toContain(rec.id);
  });
});
