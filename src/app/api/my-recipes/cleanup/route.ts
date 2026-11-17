import { discardPublicPhoto } from "@/features/community/media";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requestOrigin } from "@/lib/request-origin";
const json = (x: unknown, status = 200) =>
  NextResponse.json(x, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
// A grace period protects uploads whose document update is still in flight.
export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== requestOrigin(request))
    return json({ message: "허용되지 않는 요청이에요." }, 403);
  try {
    const client = await createSupabaseServerClient();
    const {
      data: { user },
    } = await client.auth.getUser();
    if (!user) return json({ message: "로그인이 필요해요." }, 401);
    if (request.headers.get("x-expected-user") !== user.id)
      return json({ message: "계정이 변경됐어요." }, 409);
    const storage = client.storage.from("recipe-photos");
    let removed = 0;
    // Pagination offsets are collected before deletes, so pages cannot shift underneath traversal.
    const all = async (prefix: string) => {
      const items = [];
      for (let offset = 0; ; offset += 100) {
        const r = await storage.list(prefix, {
          limit: 100,
          offset,
          sortBy: { column: "name", order: "asc" },
        });
        if (r.error) throw r.error;
        items.push(...r.data);
        if (r.data.length < 100) break;
      }
      return items;
    };
    for (const folder of await all(user.id)) {
      if (folder.id) continue;
      for (const file of await all(`${user.id}/${folder.name}`)) {
        if (
          !file.id ||
          !file.created_at ||
          Date.parse(file.created_at) > Date.now() - 86400000
        )
          continue;
        const path = `${user.id}/${folder.name}/${file.name}`;
        const used = await client
          .from("user_recipes")
          .select("id")
          .eq("user_id", user.id)
          .eq("photo_path", path);
        if (used.error) throw used.error;
        if (used.data.length) continue;
        const result = await storage.remove([path]);
        if (result.error) throw result.error;
        removed++;
      }
    }
    // Registry survives recipe deletion so owners can clean public-copy orphans.
    const media = [];
    for (let offset = 0; ; offset += 100) {
      const page = await client
        .from("recipe_public_media")
        .select("*")
        .eq("user_id", user.id)
        .order("path")
        .range(offset, offset + 99);
      if (page.error) throw page.error;
      media.push(...page.data);
      if (page.data.length < 100) break;
    }
    for (const item of media) {
      if (Date.parse(item.created_at) > Date.now() - 86400000) continue;
      const used = await client
        .from("user_recipes")
        .select("id")
        .eq("user_id", user.id)
        .eq("public_photo_path", item.path);
      if (used.error) throw used.error;
      if (used.data.length) continue;
      if (!(await discardPublicPhoto(client, item.path)))
        throw Error("Cleanup failed");
      removed++;
    }
    return json({
      message: `사용하지 않는 사진 ${removed}개를 정리했어요. 최근 24시간 사진은 보호합니다.`,
    });
  } catch {
    return json(
      { message: "사진 정리를 완료하지 못했어요. 다시 시도해 주세요." },
      503,
    );
  }
}
