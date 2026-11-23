import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requestOrigin } from "@/lib/request-origin";
import { recipeIdPattern } from "@/features/community/types";
import {
  preparePublicPhoto,
  discardPublicPhoto,
} from "@/features/community/media";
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
  try {
    const client = await createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await client.auth.getUser();
    if (error || !user) return json({ message: "로그인이 필요해요." }, 401);
    const reader = request.body?.getReader();
    if (!reader) return json({}, 400);
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 4096) {
        await reader.cancel();
        return json({ message: "요청이 너무 커요." }, 413);
      }
      chunks.push(value);
    }
    let input;
    try {
      input = JSON.parse(Buffer.concat(chunks).toString());
    } catch {
      return json({ message: "입력 형식을 확인해 주세요." }, 400);
    }
    if (
      !input ||
      typeof input.id !== "string" ||
      !recipeIdPattern.test(input.id) ||
      !["public", "private"].includes(input.visibility) ||
      !Number.isInteger(input.revision) ||
      input.revision < 1
    )
      return json({ message: "입력을 확인해 주세요." }, 400);
    if (input.expectedUserId !== user.id)
      return json({ message: "계정이 변경됐어요." }, 409);
    const found = await client
      .from("user_recipes")
      .select("*")
      .eq("id", input.id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (found.error) throw found.error;
    if (!found.data) return json({ message: "레시피를 찾을 수 없어요." }, 404);
    const row = found.data;
    if (row.revision !== input.revision)
      return json(
        { message: "다른 창에서 수정됐어요. 새로고침 후 확인해 주세요." },
        409,
      );
    if (input.visibility === "public" && row.document.source)
      return json(
        { message: "링크로 가져온 레시피는 현재 비공개로만 보관할 수 있어요." },
        403,
      );
    let path: string | null = null;
    if (input.visibility === "public" && row.photo_path) {
      const original = await client.storage
        .from("recipe-photos")
        .download(row.photo_path);
      if (original.error) throw original.error;
      path = await preparePublicPhoto(client, user.id, row.id, original.data);
    }
    const saved = await client
      .from("user_recipes")
      .update({ visibility: input.visibility, public_photo_path: path })
      .eq("id", row.id)
      .eq("user_id", user.id)
      .eq("revision", row.revision)
      .select()
      .maybeSingle();
    if (saved.error) throw saved.error; // Ambiguous write failure: retain file, later cleanup rechecks DB references.
    if (!saved.data) {
      await discardPublicPhoto(client, path);
      return json(
        { message: "다른 창에서 수정됐어요. 새로고침 후 확인해 주세요." },
        409,
      );
    }
    const cleaned = await discardPublicPhoto(client, row.public_photo_path);
    return json({
      recipe: saved.data,
      message:
        input.visibility === "public"
          ? "공개했어요. 링크를 공유할 수 있어요."
          : "비공개로 변경했어요. 기존 공유 링크의 새 조회가 차단됩니다.",
      warning: cleaned
        ? ""
        : "이전 사진 정리는 목록의 사진 정리 버튼으로 다시 시도해 주세요.",
    });
  } catch {
    return json(
      {
        message:
          "공개 설정을 확인하지 못했어요. 연결과 신규 SQL 적용을 확인하고 목록을 새로고침해 주세요.",
      },
      503,
    );
  }
}
