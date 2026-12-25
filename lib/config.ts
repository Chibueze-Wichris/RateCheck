import type { Services } from "@/lib/services";
import {
  FixtureDocStore,
  FixtureMailbox,
  FixtureReader,
  MockSlackNotifier,
  MemoryAuditStore,
} from "@/lib/services";

export type Mode = "mock" | "live";

export const MODE: Mode = process.env.RATECHECK_MODE === "live" ? "live" : "mock";

export function isMock() {
  return MODE === "mock";
}

/**
 * Service wiring. Preview/evals always get the fixture stack;
 * RATECHECK_MODE=live activates Gmail + Gemini + Slack + Supabase
 * (see lib/live/*). Live deps fail loudly if env vars are missing —
 * we never silently fall back and pretend to be connected.
 */
export function getServices(): Services {
  const g = globalThis as unknown as { __ratecheckServices?: Services };
  if (g.__ratecheckServices) return g.__ratecheckServices;

  const services: Services = isMock()
    ? {
        reader: new FixtureReader(),
        mailbox: new FixtureMailbox(),
        docStore: new FixtureDocStore(),
        store: new MemoryAuditStore(),
        notifier: new MockSlackNotifier(),
      }
    : buildLiveServices();

  g.__ratecheckServices = services;
  return services;
}

function buildLiveServices(): Services {
  // Lazy imports so the mock preview never loads live-only dependencies.
  const { GeminiReader } = require("@/lib/live/gemini") as typeof import("@/lib/live/gemini");
  const { OpenRouterReader } = require("@/lib/live/openrouter") as typeof import("@/lib/live/openrouter");
  const { GmailMailbox } = require("@/lib/live/gmail") as typeof import("@/lib/live/gmail");
  const { SheetsDocStore } = require("@/lib/live/sheets") as typeof import("@/lib/live/sheets");
  const { SupabaseAuditStore } = require("@/lib/live/supabase") as typeof import("@/lib/live/supabase");
  const { SlackNotifier } = require("@/lib/live/slack") as typeof import("@/lib/live/slack");

  requireEnv(["GEMINI_API_KEY", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "NEXT_PUBLIC_SUPABASE_URL"]);

  return {
    reader: new GeminiReader(
      process.env.GEMINI_API_KEY!,
      process.env.OPENROUTER_API_KEY ? new OpenRouterReader(process.env.OPENROUTER_API_KEY) : undefined,
    ),
    mailbox: new GmailMailbox(),
    docStore: new SheetsDocStore(),
    store: new SupabaseAuditStore(),
    notifier: new SlackNotifier(),
  };
}

function requireEnv(names: string[]) {
  const missing = names.filter((n) => !process.env[n]);
  if (missing.length) {
    throw new Error(
      `RATECHECK_MODE=live but missing env: ${missing.join(", ")}. Copy .env.example → .env and fill in your keys, or stay in mock mode.`
    );
  }
}

/** Preview convenience: on first dashboard load in mock mode, run the fixture inbox once. */
export async function ensureSeeded(): Promise<void> {
  if (!isMock()) return;
  const { runInbox } = await import("@/lib/pipeline");
  const services = getServices();
  const existing = await services.store.all();
  if (existing.length === 0) {
    await runInbox(services);
  }
}
