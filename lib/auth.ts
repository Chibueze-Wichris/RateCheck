import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { isMock } from "@/lib/config";

export interface AppUser {
  email: string;
}

/**
 * Preview (mock) runs an open demo session — no credentials needed.
 * Live mode requires a real Supabase Auth session (Sign in with Google).
 */
export async function getCurrentUser(): Promise<AppUser | null> {
  if (isMock()) return { email: "boss@demo-broker.local" };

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
  return user?.email ? { email: user.email } : null;
}
