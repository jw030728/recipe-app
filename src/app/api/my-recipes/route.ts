import { discardPublicPhoto } from "@/features/community/media";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requestOrigin } from "@/lib/request-origin";
import { validateDraft } from "@/features/my-recipes/domain";
export const dynamic = "force-dynamic";
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
const validId = (id: unknown): id is string =>
  typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(id);
export async function GET() {
  try {
    const client = await createSupabaseServerClient();
    const {
      data: { user },
      error,
    } = await client.auth.getUser();
    if (error || !user) return json({ message: "로그인이 필요해요." }, 401);
    const result = await client
      .from("user_recipes")
      .select("*")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });
    if (result.error) throw result.error;
    return json({ owner: user.id, recipes: result.data });
  } catch {
    return json(
      {
        message:
          "마이 레시피를 불러오지 못했어요. 연결 및 신규 SQL 적용 상태를 확인해 주세요.",
      },
      503,
    );
  }
}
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
    if (!reader) return json({ message: "입력 내용이 없어요." }, 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 210000) {
        await reader.cancel();
        return json({ message: "입력 내용이 너무 커요." }, 413);
      }
      chunks.push(value);
    }
    const b = Buffer.concat(chunks);
    let input;
    try {
      input = JSON.parse(b.toString());
    } catch {
      return json({ message: "입력 형식을 확인해 주세요." }, 400);
    }
    if (!input || typeof input !== "object")
      return json({ message: "입력 형식을 확인해 주세요." }, 400);
    if (input.expectedUserId !== user.id)
      return json(
        { message: "계정이 변경되었어요. 다시 로그인 상태를 확인해 주세요." },
        409,
      );
    if (!validId(input.id))
      return json({ message: "잘못된 레시피 ID예요." }, 400);
    if (input.action === "delete") {
      if (!Number.isInteger(input.revision))
        return json({ message: "버전을 확인해 주세요." }, 400);
      const result = await client
        .from("user_recipes")
        .delete()
        .eq("id", input.id)
        .eq("user_id", user.id)
        .eq("revision", input.revision)
        .select()
        .maybeSingle();
      if (result.error) throw result.error;
      if (!result.data)
        return json(
          {
            message:
              "다른 창에서 변경되었거나 존재하지 않는 레시피예요. 새로고침해 주세요.",
          },
          409,
        );
      let warning = (await discardPublicPhoto(
        client,
        result.data.public_photo_path,
      ))
        ? ""
        : "공개용 사진 정리를 다시 시도해 주세요.";
      if (result.data.photo_path) {
        const removed = await client.storage
          .from("recipe-photos")
          .remove([result.data.photo_path]);
        if (removed.error)
          warning =
            "레시피는 삭제됐지만 사진 정리가 실패했어요. 사진 정리를 다시 실행해 주세요.";
      }
      return json({ ok: true, warning });
    }
    if (input.action !== "save")
      return json({ message: "잘못된 작업이에요." }, 400);
    if (
      input.revision !== null &&
      (!Number.isInteger(input.revision) || input.revision < 1)
    )
      return json({ message: "버전을 확인해 주세요." }, 400);
    let document;
    try {
      document = validateDraft(input.document);
    } catch (e) {
      return json({ message: (e as Error).message }, 400);
    }
    const result =
      input.revision === null
        ? await client
            .from("user_recipes")
            .insert({ id: input.id, user_id: user.id, document })
            .select()
            .single()
        : await client
            .from("user_recipes")
            .update({ document })
            .eq("id", input.id)
            .eq("user_id", user.id)
            .eq("revision", input.revision)
            .select()
            .maybeSingle();
    if (result.error) {
      if (result.error.code === "23505")
        return json(
          { message: "이미 저장된 레시피예요. 목록에서 확인해 주세요." },
          409,
        );
      throw result.error;
    }
    if (!result.data)
      return json(
        {
          message:
            "다른 창에서 변경됐어요. 목록에서 최신 내용을 불러와 주세요.",
        },
        409,
      );
    return json({ recipe: result.data });
  } catch {
    return json(
      {
        message:
          "저장하지 못했어요. 입력 내용은 유지됩니다. 연결 및 SQL 적용을 확인해 주세요.",
      },
      503,
    );
  }
}
