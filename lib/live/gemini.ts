import { generateObject } from "ai";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { BillSchema, type Attachment, type Bill } from "@/lib/contracts";
import type { DocReader } from "@/lib/services";

/**
 * Live reader: Gemini free tier turns the carrier PDF into a typed Bill.
 * The Zod schema is the contract — a malformed extraction throws at the
 * boundary instead of silently producing a wrong number.
 *
 * If Gemini is overloaded/unavailable and an OpenRouter fallback reader was
 * configured (OPENROUTER_API_KEY in server env), the same attachment is
 * retried through OpenRouter instead of failing the whole audit run.
 */
export class GeminiReader implements DocReader {
  constructor(
    private apiKey: string,
    private fallback?: DocReader,
  ) {}

  async readBill(att: Attachment): Promise<Bill> {
    const data = att.contentBase64 ?? Buffer.from(att.contentText ?? "", "utf8").toString("base64");
    if (!data) throw new Error(`GeminiReader: attachment ${att.filename} has no content`);

    try {
      const google = createGoogleGenerativeAI({ apiKey: this.apiKey });
      const { object } = await generateObject({
        model: google("gemini-3.8-flash"), // current free-tier Flash model
        schema: BillSchema,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "file",
                data,
                mediaType: att.contentType || "application/pdf",
              },
              {
                type: "text",
                text:
                  "Extract this freight carrier invoice. loadId is the Load/Load # reference on the invoice " +
                  "(format L-####). Report every line item with its code (LINEHAUL, FUEL, DETENTION, LUMPER, " +
                  "or the carrier's own code uppercased), description, and amount as a positive number. " +
                  "total is the invoice's printed grand total.",
              },
            ],
          },
        ],
      });
      return object;
    } catch (geminiErr) {
      if (!this.fallback) throw geminiErr;
      try {
        return await this.fallback.readBill(att);
      } catch (fallbackErr) {
        throw new Error(
          `GeminiReader failed: ${errorMessage(geminiErr)}; OpenRouter fallback failed: ${errorMessage(fallbackErr)}`,
        );
      }
    }
  }
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
