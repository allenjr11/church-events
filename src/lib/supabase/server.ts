import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";

import { supabasePublishableKey, supabaseUrl } from "@/lib/env";
import type { Database } from "./database.types";

export async function createClient() {
  // Session reads are per-request; this also keeps auth-js's clock reads out of prerendering.
  await connection();
  const cookieStore = await cookies();

  return createServerClient<Database>(supabaseUrl(), supabasePublishableKey(), {
    global: {
      // Next dedupes identical GET fetches within a render unless a signal is passed. Database
      // reads must reflect writes made earlier in the same request (e.g. claiming an invite).
      fetch: (input, init) => fetch(input, { ...init, signal: init?.signal ?? new AbortController().signal }),
    },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components cannot set cookies; the proxy refreshes the session instead.
        }
      },
    },
  });
}
