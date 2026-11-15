import {
  getSupabasePublicConfig,
  SupabaseConfigurationError,
} from "../src/lib/supabase/env.ts";
import { checkSupabaseConnection } from "../src/lib/supabase/connection-check.ts";

try {
  const config = getSupabasePublicConfig();
  const result = await checkSupabaseConnection(config);
  console.log(`[Supabase ${result.ok ? "PASS" : "FAIL"}] ${result.message}`);
  if (!result.ok) process.exitCode = 1;
} catch (error) {
  // URL・キー・リモート応答本文や生の例外は出力しません。
  console.error(
    `[Supabase FAIL] ${
      error instanceof SupabaseConfigurationError
        ? error.message
        : "연결 검사를 실행하지 못했습니다. Node.js 버전과 개발 환경을 확인하세요."
    }`,
  );
  process.exitCode = 1;
}
