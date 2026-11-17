import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requestOrigin } from "@/lib/request-origin";
import { recipeIdPattern } from "@/features/community/types";
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
export async function GET(r: NextRequest) {
  const id = r.nextUrl.searchParams.get("id"),
    offset = Number(r.nextUrl.searchParams.get("offset") ?? 0);
  if (
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > 100000 ||
    (id && !recipeIdPattern.test(id))
  )
    return json({}, 400);
  try {
    const c = await createSupabaseServerClient();
    if (r.nextUrl.searchParams.get("saved") === "true") {
      const {
        data: { user },
      } = await c.auth.getUser();
      if (!user) return json({}, 401);
      const result = await c.rpc("saved_community_recipes", {
        p_offset: offset,
      });
      if (result.error) throw result.error;
      return json({ recipes: result.data });
    }
    if (!id) return json({}, 400);
    const result = await c.rpc("community_state", {
      p_id: id,
      p_offset: offset,
    });
    if (result.error) throw result.error;
    return result.data ? json(result.data) : json({}, 404);
  } catch {
    return json({ message: "불러오지 못했어요. 다시 시도해 주세요." }, 503);
  }
}
export async function POST(r: NextRequest) {
  if (r.headers.get("origin") !== requestOrigin(r)) return json({}, 403);
  if (!r.headers.get("content-type")?.startsWith("application/json"))
    return json({}, 415);
  try {
    const reader = r.body?.getReader();
    if (!reader) return json({}, 400);
    let size = 0;
    const chunks: Uint8Array[] = [];
    while (true) {
      const v = await reader.read();
      if (v.done) break;
      size += v.value.length;
      if (size > 8192) {
        await reader.cancel();
        return json({}, 413);
      }
      chunks.push(v.value);
    }
    let x;
    try {
      x = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      return json({}, 400);
    }
    if (
      !x ||
      typeof x.id !== "string" ||
      !recipeIdPattern.test(x.id) ||
      ![
        "like",
        "unlike",
        "save",
        "unsave",
        "comment",
        "delete-comment",
      ].includes(x.action) ||
      (x.action === "comment" &&
        (typeof x.body !== "string" ||
          !x.body.trim() ||
          [...x.body].length > 1000)) ||
      (x.action === "delete-comment" &&
        (typeof x.comment !== "string" || !recipeIdPattern.test(x.comment)))
    )
      return json({}, 400);
    const c = await createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await c.auth.getUser();
    if (error || !user)
      return json({ message: "로그인 후 이용해 주세요." }, 401);
    if (x.owner !== user.id)
      return json({ message: "계정이 변경됐어요. 다시 확인해 주세요." }, 409);
    const result = await c.rpc("community_write", {
      p_id: x.id,
      p_action: x.action,
      p_body: x.body ?? "",
      ...(x.comment ? { p_comment: x.comment } : {}),
    });
    if (result.error)
      return json(
        { message: "처리하지 못했어요. 공개 여부와 입력을 확인해 주세요." },
        409,
      );
    return json({ ok: true });
  } catch {
    return json({ message: "연결을 확인하고 다시 시도해 주세요." }, 503);
  }
}
