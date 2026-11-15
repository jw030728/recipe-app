import "server-only";

import { createClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "./env";

// 미인증 공개 접근용입니다. 사용자 쿠키·세션·권한 상승을 처리하지 않습니다.
// 요청 사이에 사용자 상태를 공유하지 않도록 매번 새 인스턴스를 반환합니다.
export function createSupabaseServerClient() {
  const { url, publishableKey } = getSupabasePublicConfig();
  return createClient(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
