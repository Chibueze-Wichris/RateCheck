import { BillSchema, type Attachment, type Bill } from "@/lib/contracts";
import type { DocReader } from "@/lib/services";

/**
 * Optional OpenRouter fallback reader.
 *
 * Gemini stays the primary reader. When Gemini is overloaded (or otherwise
 * fails), RateCheck can retry the same PDF through OpenRouter. The API key
 * is read from server env (`OPENROUTER_API_KEY`) and never exposed to the
 * browser. Set `OPENROUTER_MODEL` to pin any OpenRouter model id; without
 * it, a short list of free multimodal models is tried in order.
 */
export const DEFAULT_OPENROUTER_FREE_MODELS = [
  "google/gemini-2.0-flash-exp:free",
  "qwen/qwen2.5-vl-7b-instruct:free",
  "meta-llama/llama-3.2-90b-vision-instruct:free",
  "google/gemma-3-27b-it:free",
] as const;

export function openRouterModels(): string[] {
  const chosen = process.env.OPENROUTER_MODEL?.trim();
  return chosen ? [chosen] : [...DEFAULT_OPENROUTER_FREE_MODELS];
}

const PROMPT =
  "Extract this freight carrier invoice as JSON only. Return exactly one JSON object with keys " +
  "invoiceNumber (string), invoiceDate (string), loadId (string like L-####), carrierName (string), " +
  "lineItems (array of {code, description, amount}), and total (number). " +
  "Use uppercase canonical codes where present: LINEHAUL, FUEL, DETENTION, LUMPER, or the carrier's own code uppercased. " +
  "Amounts and total must be plain positive numbers with no $ signs or commas. total is the invoice's printed grand total. " +
  "Do not include markdown fences or extra commentary.";

export class OpenRouterReader implements DocReader {
  constructor(private apiKey: string) {}

  async readBill(att: Attachment): Promise<Bill> {
    if (!att.contentBase64 && !att.contentText) {
      throw new Error(`OpenRouterReader: attachment ${att.filename} has no content`);
    }

    const errors: string[] = [];
    for (const model of openRouterModels()) {
      try {
        return await this.readWithModel(model, att);
      } catch (err) {
        errors.push(`${model}: ${errorMessage(err)}`);
      }
    }

    throw new Error(`OpenRouter fallback failed for ${att.filename}: ${errors.join(" | ")}`);
  }

  private async readWithModel(model: string, att: Attachment): Promise<Bill> {
    const content: unknown[] = [{ type: "text", text: PROMPT }];

    if (att.contentBase64) {
      content.push({
        type: "file",
        file: {
          filename: att.filename,
          file_data: `data:${att.contentType || "application/pdf"};base64,${att.contentBase64}`,
        },
      });
    } else if (att.contentText) {
      content.push({ type: "text", text: `\n\nDocument content:\n${att.contentText.slice(0, 60_000)}` });
    }

    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        ...(process.env.APP_URL ? { "HTTP-Referer": process.env.APP_URL } : {}),
        "X-Title": "RateCheck",
      },
      body: JSON.stringify({
        model,
        temperature: 0,
        messages: [{ role: "user", content }],
      }),
    });

    const bodyText = await res.text();
    let body: any;
    try {
      body = JSON.parse(bodyText);
    } catch {
      throw new Error(`HTTP ${res.status} non-JSON response: ${bodyText.slice(0, 300)}`);
    }

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${body?.error?.message ?? bodyText.slice(0, 300)}`);
    }

    const text = extractContent(body?.choices?.[0]?.message?.content);
    if (!text) throw new Error("empty response content");
    return parseOpenRouterBill(text);
  }
}

/** Parse/normalize the JSON an OpenRouter model returns into a typed Bill. */
export function parseOpenRouterBill(content: string): Bill {
  const cleaned = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("OpenRouter fallback returned no JSON object");

  const raw = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  const lineItemsRaw = Array.isArray(raw.lineItems) ? raw.lineItems : [];

  return BillSchema.parse({
    invoiceNumber: String(raw.invoiceNumber ?? "").trim(),
    invoiceDate: String(raw.invoiceDate ?? "").trim(),
    loadId: String(raw.loadId ?? "").trim().toUpperCase(),
    carrierName: typeof raw.carrierName === "string" && raw.carrierName.trim() ? raw.carrierName.trim() : undefined,
    lineItems: lineItemsRaw.map((item) => {
      const li = (item ?? {}) as Record<string, unknown>;
      return {
        code: String(li.code ?? "").trim().toUpperCase(),
        description: String(li.description ?? "").trim(),
        amount: moneyNumber(li.amount, "line item amount"),
        quantity: li.quantity == null ? undefined : moneyNumber(li.quantity, "line item quantity"),
        unit: typeof li.unit === "string" && li.unit.trim() ? li.unit.trim() : undefined,
      };
    }),
    total: moneyNumber(raw.total, "total"),
  });
}

function extractContent(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object") {
          const p = part as Record<string, unknown>;
          if (typeof p.text === "string") return p.text;
          if (typeof p.content === "string") return p.content;
        }
        return "";
      })
      .join("\n")
      .trim();
  }
  return "";
}

function moneyNumber(value: unknown, field: string): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const n = Number(String(value ?? "").replace(/[^0-9.-]/g, ""));
  if (!Number.isFinite(n)) throw new Error(`OpenRouter fallback returned non-numeric ${field}: ${String(value)}`);
  return n;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
