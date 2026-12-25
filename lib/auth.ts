import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { isMock } from "@/lib/config";

export interface AppUser {
  /**
   * Stable owner key for audit visibility. All three sign-in methods —
   * Google OAuth, email/password, and magic link — end in a Supabase Auth
   * session whose `user.id` is this value, so audits created under any of
   * them belong to the same person.
   */
  id: string;
  email: string;
}

/**
 * Preview (mock) runs an open demo session — no credentials needed.
 * Live mode requires a real Supabase Auth session (Google, email/password,
 * or magic link — all resolve to the same user.id for the same account).
 */
export async function getCurrentUser(): Promise<AppUser | null> {
  if (isMock()) return { id: "demo-user", email: "boss@demo-broker.local" };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return null;

  const cookieStore = await cookies();
  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: any }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          /* called from a Server Component — middleware refreshes sessions */
        }
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user ? { id: user.id, email: user.email ?? "" } : null;
}

/**
 * Owner for audits created without a signed-in user (scheduler ticks,
 * ingest, Slack uploads): the optional RATECHECK_OWNER_USER_ID env var
 * (a Supabase user UUID). Blank = unowned "system" audits, which remain
 * visible to every signed-in user — the mailbox/Sheets are one shared
 * workspace connection either way.
 */
export function systemOwnerId(): string | undefined {
  const v = process.env.RATECHECK_OWNER_USER_ID?.trim();
  return v ? v : undefined;
}
