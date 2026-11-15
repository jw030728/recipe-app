"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "./env";
import type { Database } from "./database.types";
import { authCookieOptions } from "./cookie-options";

let browserClient: SupabaseClient<Database> | undefined;

// 로그인·세션 갱신을 서버와 공유하는 쿠키 기반 브라우저 클라이언트입니다.
export function createSupabaseBrowserClient() {
  if (typeof window === "undefined") {
    throw new Error(
      "createSupabaseBrowserClient는 브라우저에서 호출하세요. 서버에서는 createSupabaseServerClient를 사용하세요.",
    );
  }
  if (!browserClient) {
    const { url, publishableKey } = getSupabasePublicConfig();
    browserClient = createBrowserClient<Database>(url, publishableKey, {
      cookieOptions: authCookieOptions(),
    });
  }
  return browserClient;
}
