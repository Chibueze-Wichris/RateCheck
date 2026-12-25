import { afterEach, describe, expect, it } from "vitest";
import { openRouterModels, parseOpenRouterBill, DEFAULT_OPENROUTER_FREE_MODELS } from "@/lib/live/openrouter";

describe("OpenRouter fallback parsing", () => {
  afterEach(() => {
    delete process.env.OPENROUTER_MODEL;
  });

  it("parses fenced JSON and normalizes codes and money", () => {
    const bill = parseOpenRouterBill([
      "```json",
      JSON.stringify({
        invoiceNumber: "SL-2001",
        invoiceDate: "2026-12-17",
        loadId: "l-2001",
        carrierName: "Sierra Freight Lines",
        lineItems: [
          { code: "linehaul", description: "Line haul", amount: "$1,750.00" },
          { code: "fuel", description: "Fuel surcharge", amount: "130" },
        ],
        total: "$1,880.00",
      }),
      "```",
    ].join("\n"));

    expect(bill.loadId).toBe("L-2001");
    expect(bill.lineItems.map((i) => i.code)).toEqual(["LINEHAUL", "FUEL"]);
    expect(bill.lineItems.map((i) => i.amount)).toEqual([1750, 130]);
    expect(bill.total).toBe(1880);
  });

  it("rejects responses with no JSON object", () => {
    expect(() => parseOpenRouterBill("Gemini is overloaded, try later.")).toThrow(/no JSON object/);
  });

  it("uses OPENROUTER_MODEL when set, otherwise the default free models", () => {
    expect(openRouterModels()).toEqual([...DEFAULT_OPENROUTER_FREE_MODELS]);
    process.env.OPENROUTER_MODEL = "openai/gpt-4o-mini";
    expect(openRouterModels()).toEqual(["openai/gpt-4o-mini"]);
  });
});
