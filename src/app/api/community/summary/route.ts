import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { recipeIdPattern } from "@/features/community/types";
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
export async function GET(request: NextRequest) {
  const ids = request.nextUrl.searchParams.get("ids")?.split(",") ?? [];
  if (
    !ids.length ||
    ids.length > 24 ||
    ids.some((id) => !recipeIdPattern.test(id))
  )
    return json({}, 400);
  try {
    const c = await createSupabaseServerClient();
    const result = await c.rpc("community_summaries", {
      p_ids: [...new Set(ids)],
    });
    if (result.error) throw Error();
    return json({ summaries: result.data ?? [] });
  } catch {
    return json(
      { message: "반응 요약을 불러오지 못했어요. 다시 시도해 주세요." },
      503,
    );
  }
}
