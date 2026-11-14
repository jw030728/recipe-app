import { createClient } from "@supabase/supabase-js";

// 현재 화면에서는 호출하지 않습니다. 키가 없으면 샘플 모드로 유지합니다.
// service_role 등 비밀 키는 절대로 브라우저 클라이언트에 전달하지 마세요.
export function createSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}
