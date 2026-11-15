import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SupabaseConfigurationError } from "@/lib/supabase/env";
import { parseUserAction } from "@/features/account/domain";
import { readAccount, writeAccount } from "@/features/account/repository";
import { requestOrigin } from "@/lib/request-origin";

export const dynamic = "force-dynamic";

function json(value: unknown, status = 200) {
  return NextResponse.json(value, {
    status,
    headers: {
      "Cache-Control": "private, no-store, max-age=0",
      Vary: "Cookie",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}

function failure(error: unknown, preferenceWrite = false) {
  const code =
    error && typeof error === "object" && "code" in error ? error.code : null;
  if (error instanceof SupabaseConfigurationError)
    return json(
      {
        code: "configuration",
        message: "계정 연결 설정이 필요해요. 관리자에게 문의해 주세요.",
      },
      503,
    );
  if (
    code === "PGRST205" ||
    code === "PGRST202" ||
    code === "42P01" ||
    code === "42883"
  )
    return json(
      {
        code: "schema",
        message:
          "계정 저장소가 아직 준비되지 않았어요. Supabase SQL 마이그레이션 적용을 확인해 주세요.",
      },
      503,
    );
  if (code === "23514")
    return json(
      {
        code: preferenceWrite ? "preferences_input" : "capacity",
        message: preferenceWrite
          ? "설정 내용과 알레르기 정보 동의를 확인해 주세요."
          : "냉장고는 최대 50개까지 보관할 수 있어요. 입력 내용과 기존 재료 수를 확인해 주세요. 가져오기 원본은 유지됩니다.",
      },
      409,
    );
  return json(
    {
      code: "unavailable",
      message:
        "계정 데이터를 처리하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요. 브라우저 원본은 유지됩니다.",
    },
    503,
  );
}

async function authorize() {
  const client = await createSupabaseServerClient();
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error && (!error.status || error.status >= 500)) throw error;
  return { client, user: error ? null : user };
}

export async function GET() {
  try {
    const { client, user } = await authorize();
    if (!user)
      return json(
        {
          code: "unauthenticated",
          message: "로그인이 필요하거나 세션이 만료되었어요.",
        },
        401,
      );
    return json(await readAccount(client, user));
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: NextRequest) {
  let preferenceWrite = false;
  // Cookie-authenticated writes require a same-origin JSON request (CSRF protection).
  if (request.headers.get("origin") !== requestOrigin(request))
    return json({ code: "origin", message: "허용되지 않는 요청이에요." }, 403);
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return json(
      { code: "input", message: "JSON 형식으로 요청해 주세요." },
      415,
    );
  try {
    const { client, user } = await authorize();
    if (!user)
      return json(
        {
          code: "unauthenticated",
          message: "로그인이 필요하거나 세션이 만료되었어요.",
        },
        401,
      );
    // Bound streamed bodies as well as requests carrying Content-Length.
    const reader = request.body?.getReader();
    if (!reader)
      return json({ code: "input", message: "요청 내용이 없어요." }, 400);
    let length = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > 256_000) {
        await reader.cancel();
        return json({ code: "input", message: "요청이 너무 커요." }, 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(length);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return json({ code: "input", message: "올바른 JSON이 아니에요." }, 400);
    }
    const action = parseUserAction(parsed);
    if (!action)
      return json(
        { code: "input", message: "입력 내용을 확인해 주세요." },
        400,
      );
    preferenceWrite = [
      "save-preferences",
      "skip-onboarding",
      "delete-preferences",
    ].includes(action.action);
    if (
      !parsed ||
      typeof parsed !== "object" ||
      !("expectedUserId" in parsed) ||
      parsed.expectedUserId !== user.id
    )
      return json(
        {
          code: "account_changed",
          message:
            "로그인 계정이 변경되었어요. 새로고침 후 다시 시도해 주세요.",
        },
        409,
      );
    // The authenticated ID comes from Auth, never from request JSON or a URL.
    await writeAccount(client, user.id, action);
    return json(await readAccount(client, user));
  } catch (error) {
    return failure(error, preferenceWrite);
  }
}
