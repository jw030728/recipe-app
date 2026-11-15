import type { SupabasePublicConfig } from "./env";

export type SupabaseConnectionResult =
  | { ok: true; message: string }
  | {
      ok: false;
      code: "http" | "network" | "timeout" | "unexpected-response";
      message: string;
    };

// 테이블이나 계정을 만들지 않는 개발용 읽기 검사입니다. SDK 생성/getSession은
// 네트워크 요청 없이도 성공하므로 실제 연결 성공의 근거로 사용하지 않습니다.
export async function checkSupabaseConnection(
  config: SupabasePublicConfig,
  request: typeof fetch = fetch,
): Promise<SupabaseConnectionResult> {
  const signal = AbortSignal.timeout(10_000);
  try {
    const response = await request(`${config.url}/auth/v1/settings`, {
      method: "GET",
      headers: { apikey: config.publishableKey, Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal,
    });
    if (!response.ok) {
      return {
        ok: false,
        code: "http",
        message: `Supabase 응답 HTTP ${response.status}. Project URL·Publishable key가 같은 프로젝트인지, 프로젝트가 활성 상태인지 확인하세요.`,
      };
    }

    const data: unknown = await response.json().catch(() => null);
    if (signal.aborted) throw new Error("Connection check timed out");
    if (
      !data ||
      typeof data !== "object" ||
      !("disable_signup" in data) ||
      typeof data.disable_signup !== "boolean" ||
      !("external" in data) ||
      !data.external ||
      typeof data.external !== "object" ||
      Array.isArray(data.external)
    ) {
      return {
        ok: false,
        code: "unexpected-response",
        message:
          "HTTP 응답은 성공했으나 Supabase Auth 설정 응답을 확인하지 못했습니다. Project URL과 응답 형식을 확인하세요.",
      };
    }
    return {
      ok: true,
      message:
        "Supabase Auth 설정 API 응답과 Publishable key 수락을 확인했습니다. 데이터베이스 쿼리·RLS·사용자 인증은 검증하지 않았습니다.",
    };
  } catch {
    return signal.aborted
      ? {
          ok: false,
          code: "timeout",
          message:
            "Supabase 연결 검사가 10초를 초과했습니다. 프로젝트 활성 상태와 네트워크를 확인하세요.",
        }
      : {
          ok: false,
          code: "network",
          message:
            "Supabase에 연결하지 못했습니다. Project URL·DNS·TLS·프록시·네트워크 접근을 확인하세요.",
        };
  }
}
