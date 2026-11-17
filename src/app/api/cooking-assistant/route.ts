import { NextRequest, NextResponse } from "next/server";
import { requestOrigin } from "@/lib/request-origin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sampleRecipes } from "@/features/recipes/data/recipes";
import { publicRecipe } from "@/features/community/server";
import { recipeIdPattern } from "@/features/community/types";
import { toRecipe } from "@/features/my-recipes/domain";
import { parseAssistantInput } from "@/features/cooking-assistant/contracts";
import { cookingProvider } from "@/features/cooking-assistant/service";
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
export async function GET() {
  try {
    return json({ mode: cookingProvider().mode, dailyLimitEnforced: false });
  } catch {
    return json({ message: "현재 사용할 수 없는 도우미 모드예요." }, 503);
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
    if (error || !user)
      return json({ message: "로그인 후 질문할 수 있어요." }, 401);
    const reader = request.body?.getReader();
    if (!reader) return json({ message: "질문이 없어요." }, 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 220000) {
        await reader.cancel();
        return json({ message: "대화가 너무 길어요." }, 413);
      }
      chunks.push(value);
    }
    let input;
    try {
      input = parseAssistantInput(JSON.parse(Buffer.concat(chunks).toString()));
    } catch {
      return json(
        { message: "질문은 1~300자, 최근 대화는 최대 4회까지 전송해 주세요." },
        400,
      );
    }
    // Never accept a recipe document or access claim supplied by the browser.
    let recipe = sampleRecipes.find((r) => r.id === input.recipeId);
    if (!recipe && input.recipeId.startsWith("user:")) {
      const id = input.recipeId.slice(5);
      if (!recipeIdPattern.test(id))
        return json({ message: "레시피를 찾을 수 없어요." }, 404);
      const own = await client
        .from("user_recipes")
        .select("*")
        .eq("id", id)
        .eq("user_id", user.id)
        .maybeSingle();
      if (own.error) throw own.error;
      if (own.data) recipe = toRecipe(own.data);
      else {
        const row = await publicRecipe(id);
        if (row)
          recipe = toRecipe({
            ...row,
            user_id: "",
            revision: 0,
            photo_path: null,
            created_at: row.published_at,
          });
      }
    }
    if (!recipe)
      return json({ message: "레시피가 없거나 접근할 수 없어요." }, 404);
    const result = await cookingProvider().respond({ ...input, recipe });
    return json({ ...result, dailyLimitEnforced: false });
  } catch {
    return json(
      {
        message: "체험 도우미를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.",
      },
      503,
    );
  }
}
