import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { cookies } from "next/headers";

function supabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Configure NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY no ambiente.");
  return { url, key };
}

export async function createClient() {
  const cookieStore = await cookies();
  const { url, key } = supabaseConfig();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components não podem gravar cookies; o proxy renova a sessão.
        }
      },
    },
  });
}

// Signup and confirmation only commit Auth cookies after validating the result.
export async function createResidentAuthClient() {
  const cookieStore = await cookies();
  const { url, key } = supabaseConfig();
  const staged = new Map<string, { name: string; value: string; options: CookieOptions }>();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        const current = new Map(cookieStore.getAll().map((cookie) => [cookie.name, cookie]));
        for (const { name, value, options } of staged.values()) {
          if (options.maxAge === 0) current.delete(name);
          else current.set(name, { name, value });
        }
        return [...current.values()];
      },
      setAll(items) {
        for (const item of items) staged.set(item.name, item);
      },
    },
  });

  async function sessionState() {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (user) return "signed_in" as const;
    if (!error || isAuthSessionMissingError(error)) return "signed_out" as const;
    return "unavailable" as const;
  }

  function applyCookies() {
    for (const { name, value, options } of staged.values()) cookieStore.set(name, value, options);
    staged.clear();
  }

  return { supabase, sessionState, applyCookies };
}
