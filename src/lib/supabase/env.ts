export type SupabasePublicConfig = {
  url: string;
  publishableKey: string;
};

type SupabaseEnvironment = {
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
};

export class SupabaseConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SupabaseConfigurationError";
  }
}

// 함수 호출 시에만 검사합니다. 샘플 화면의 빌드는 Supabase 설정에 의존하지 않습니다.
export function getSupabasePublicConfig(
  environment: SupabaseEnvironment = {
    // Next.js가 브라우저 번들에 값을 인라인할 수 있도록 직접 참조합니다.
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  },
): SupabasePublicConfig {
  const url = environment.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const publishableKey =
    environment.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  const missing = [
    !url && "NEXT_PUBLIC_SUPABASE_URL",
    !publishableKey && "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  ].filter(Boolean);

  if (missing.length) {
    throw new SupabaseConfigurationError(
      `Supabase 환경 변수 누락: ${missing.join(", ")}. 로컬 .env.local 또는 실행 환경에 설정하세요. Vercel 설정은 Codex에 자동 전달되지 않으며 변경 후 재배포가 필요합니다.`,
    );
  }

  // 값 자체를 오류에 포함하지 않습니다. Secret/legacy JWT 키도 허용하지 않습니다.
  if (
    !publishableKey ||
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)
  ) {
    throw new SupabaseConfigurationError(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY에는 sb_publishable_로 시작하는 Publishable key만 설정하세요. Secret key, service_role key, legacy JWT는 사용할 수 없습니다.",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(url!);
  } catch {
    throw new SupabaseConfigurationError(
      "NEXT_PUBLIC_SUPABASE_URL이 올바른 URL이 아닙니다. Supabase Project URL을 확인하세요.",
    );
  }
  const isLocal = ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if (
    (parsed.protocol !== "https:" &&
      !(isLocal && parsed.protocol === "http:")) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname !== "/"
  ) {
    throw new SupabaseConfigurationError(
      "NEXT_PUBLIC_SUPABASE_URL에는 HTTPS Project URL의 루트 주소를 설정하세요. 대시보드 주소·API 경로·인증 정보는 포함하지 마세요. 로컬 개발 주소만 HTTP를 허용합니다.",
    );
  }

  return { url: parsed.origin, publishableKey };
}
