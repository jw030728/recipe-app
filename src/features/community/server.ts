import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { getSupabasePublicConfig } from "@/lib/supabase/env";
import { recipeIdPattern } from "./types";
// Anonymous client: public pages never inherit owner-session access or cache credentials.
export function publicClient() {
  const { url, publishableKey } = getSupabasePublicConfig();
  return createClient<Database>(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  });
}
export async function publicRecipe(id: string) {
  if (!recipeIdPattern.test(id)) return null;
  const { data, error } = await publicClient().rpc("browse_public_recipes", {
    p_id: id,
  });
  if (error) throw error;
  return data?.[0] ?? null;
}

// Privileged client is confined to the photo proxy after anonymous visibility checks.
// Never return this client/key or use it for recipe/profile queries.
export function publicPhotoStorageClient() {
  const { url } = getSupabasePublicConfig();
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key?.startsWith("sb_secret_")) {
    throw new Error(
      "SUPABASE_SECRET_KEY is required on the server for public photo delivery",
    );
  }
  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }),
    },
  });
}
