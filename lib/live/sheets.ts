import { PodSchema, RateConSchema, type Pod, type RateCon } from "@/lib/contracts";
import type { DocStore } from "@/lib/services";

/**
 * Live doc store: RateCons and PODs live in Google Sheets, exactly where
 * brokers already keep them. Expected columns:
 *
 *  RateCon sheet: loadId | currency | linehaul | fuel | freeHours |
 *                 detentionRatePerHour | accessorials | signedAt
 *     (accessorials cell = JSON, e.g. [{"code":"LUMPER","amount":75}])
 *
 *  POD sheet:     loadId | deliveryDate | arrival | departure | signedBy | notes
 */
export class SheetsDocStore implements DocStore {
  async getRateCon(loadId: string): Promise<RateCon | null> {
    const row = await this.row(process.env.RATECON_SHEET_ID!, loadId);
    if (!row) return null;
    return RateConSchema.parse({
      loadId,
      currency: row.currency || "USD",
      linehaul: num(row.linehaul),
      fuel: row.fuel === "" || row.fuel == null ? null : num(row.fuel),
      freeHours: row.freeHours === "" || row.freeHours == null ? 2 : num(row.freeHours),
      detentionRatePerHour:
        row.detentionRatePerHour === "" || row.detentionRatePerHour == null ? null : num(row.detentionRatePerHour),
      accessorials: row.accessorials ? JSON.parse(row.accessorials) : [],
      signedAt: row.signedAt || null,
    });
  }

  async getPod(loadId: string): Promise<Pod | null> {
    const row = await this.row(process.env.POD_SHEET_ID!, loadId);
    if (!row) return null;
    return PodSchema.parse({
      loadId,
      deliveryDate: row.deliveryDate ?? "",
      arrival: row.arrival || null,
      departure: row.departure || null,
      signedBy: row.signedBy || null,
      notes: row.notes || null,
    });
  }

  private async row(sheetId: string, loadId: string): Promise<Record<string, string> | null> {
    const apiKey = process.env.GOOGLE_SHEETS_API_KEY;
    if (!apiKey) throw new Error("Missing GOOGLE_SHEETS_API_KEY for live Sheets store");
    const res = await fetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/A:Z?` +
        new URLSearchParams({ key: apiKey, majorDimension: "ROWS" })
    );
    if (!res.ok) throw new Error(`Sheets read failed: ${res.status}`);
    const data = (await res.json()) as { values?: string[][] };
    const rows = data.values ?? [];
    if (rows.length < 2) return null;
    const headers = rows[0].map((h) => h.trim());
    for (const r of rows.slice(1)) {
      const obj: Record<string, string> = {};
      headers.forEach((h, i) => (obj[h] = r[i] ?? ""));
      if (obj.loadId === loadId) return obj;
    }
    return null;
  }
}

const num = (v: string | undefined) => {
  const n = Number(String(v ?? "").replace(/[^0-9.-]/g, ""));
  if (Number.isNaN(n)) throw new Error(`Not a number in sheet cell: "${v}"`);
  return n;
};
