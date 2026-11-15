import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabasePublicConfig } from "./env";
import type { Database } from "./database.types";
import { authCookieOptions } from "./cookie-options";

// 요청 사이에 사용자 상태를 공유하지 않도록 매번 새 인스턴스를 반환합니다.
export async function createSupabaseServerClient() {
  const { url, publishableKey } = getSupabasePublicConfig();
  const store = await cookies();
  return createServerClient<Database>(url, publishableKey, {
    cookieOptions: authCookieOptions(),
    cookies: {
      getAll: () => store.getAll(),
      setAll: (values) => {
        try {
          values.forEach(({ name, value, options }) =>
            store.set(name, value, options),
          );
        } catch {
          // Server Components cannot set cookies; proxy.ts refreshes before rendering.
          // Route Handlers below also explicitly send private/no-store cache headers.
        }
      },
    },
  });
}
