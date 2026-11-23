import { ImportError } from "@/features/recipe-import/error";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requestOrigin } from "@/lib/request-origin";
import {
  fetchRecipePage,
  importUrl,
} from "@/features/recipe-import/fetch-page";
import { extractRecipe } from "@/features/recipe-import/extract";
export const runtime = "nodejs";
export const maxDuration = 20;
let active = 0;
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== requestOrigin(request))
    return json({ message: "허용되지 않는 요청이에요." }, 403);
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return json({ message: "JSON 요청이 필요해요." }, 415);
  const client = await createSupabaseServerClient().catch(() => null);
  if (!client) return json({ message: "계정 연결을 확인하지 못했어요." }, 503);
  const auth = await client.auth.getUser().catch(() => null);
  if (!auth) return json({ message: "계정 연결을 확인하지 못했어요." }, 503);
  const {
    data: { user },
    error,
  } = auth;
  if (!user || error) return json({ message: "로그인이 필요해요." }, 401);
  let lease: string | undefined;
  let acquired = false;
  try {
    const reader = request.body?.getReader();
    if (!reader) return json({}, 400);
    let size = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const v = await reader.read();
      if (v.done) break;
      size += v.value.length;
      if (size > 4096) {
        await reader.cancel();
        return json({ message: "입력이 너무 커요." }, 413);
      }
      chunks.push(v.value);
    }
    let input;
    try {
      input = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      return json({ message: "URL 입력을 확인해 주세요." }, 400);
    }
    if (!input || typeof input.url !== "string")
      return json({ message: "URL 입력을 확인해 주세요." }, 400);
    if (input.expectedUserId !== user.id)
      return json({ message: "계정이 변경됐어요." }, 409);
    let url: URL;
    try {
      url = importUrl(input.url);
    } catch {
      return json(
        {
          message:
            "공개 HTTP/HTTPS 레시피 URL을 입력해 주세요. 내부 주소는 허용하지 않아요.",
        },
        400,
      );
    }
    if (active >= 3)
      return json(
        { message: "가져오기가 많아요. 잠시 후 다시 시도해 주세요." },
        429,
      );
    active++;
    acquired = true;
    const permit = await client.rpc("begin_recipe_import");
    if (permit.error)
      return json(
        {
          message:
            "가져오기 제한 설정을 확인하지 못했어요. 신규 SQL 적용 여부를 확인해 주세요.",
        },
        503,
      );
    if (!permit.data?.allowed)
      return json(
        {
          message:
            "계정당 한 번에 하나, 분당 6회까지 가져올 수 있어요. 잠시 후 다시 시도해 주세요.",
        },
        429,
      );
    if (!permit.data.lease || !/^[0-9a-f-]{36}$/i.test(permit.data.lease))
      return json({ message: "가져오기 제한 설정을 확인하지 못했어요." }, 503);
    lease = permit.data.lease;
    const page = await fetchRecipePage(url.href);
    const result = extractRecipe(page.html, page.url);
    if (result.draft.source) result.draft.source.url = url.href;
    return json({ ...result, resolvedUrl: page.url });
  } catch (e) {
    const message = e instanceof Error ? e.message : "";
    // Only deliberately authored ImportError messages cross the API boundary; no DNS/socket/SQL details.
    return json(
      {
        message:
          e instanceof ImportError
            ? message
            : "가져오지 못했어요. 원문을 확인하거나 직접 작성해 주세요.",
      },
      422,
    );
  } finally {
    if (acquired) active--;
    if (lease)
      try {
        await client.rpc("end_recipe_import", { p_lease: lease });
      } catch {
        /* 15-second lease expires even if cleanup fails. */
      }
  }
}
