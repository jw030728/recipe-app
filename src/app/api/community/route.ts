import { NextRequest, NextResponse } from "next/server";
import { publicClient } from "@/features/community/server";
import {
  communityCategories,
  recipeIdPattern,
} from "@/features/community/types";
export const dynamic = "force-dynamic";
const json = (v: unknown, status = 200) =>
  NextResponse.json(v, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const id = q.get("id"),
    query = q.get("q") ?? "",
    category = q.get("category") ?? "",
    sort = q.get("sort") ?? "published",
    offset = Number(q.get("offset") ?? 0);
  if (
    (id && !recipeIdPattern.test(id)) ||
    query.length > 100 ||
    (category && !communityCategories.some((c) => c === category)) ||
    !["published", "updated"].includes(sort) ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > 100000
  )
    return json({ message: "검색 조건을 확인해 주세요." }, 400);
  try {
    const { data, error } = await publicClient().rpc("browse_public_recipes", {
      ...(id ? { p_id: id } : {}),
      p_query: query,
      p_category: category,
      p_sort: sort,
      p_offset: offset,
    });
    if (error) throw error;
    return json({ recipes: data ?? [] });
  } catch {
    return json(
      {
        message: "공개 레시피를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.",
      },
      503,
    );
  }
}
