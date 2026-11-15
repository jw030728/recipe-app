"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "./env";

let browserClient: SupabaseClient | undefined;

// 브라우저에서 필요할 때 생성합니다. 기존 샘플 UI는 이 함수를 호출하지 않습니다.
export function createSupabaseBrowserClient() {
  if (typeof window === "undefined") {
    throw new Error(
      "createSupabaseBrowserClient는 브라우저에서 호출하세요. 서버에서는 createSupabaseServerClient를 사용하세요.",
    );
  }
  if (!browserClient) {
    const { url, publishableKey } = getSupabasePublicConfig();
    browserClient = createClient(url, publishableKey);
  }
  return browserClient;
}
