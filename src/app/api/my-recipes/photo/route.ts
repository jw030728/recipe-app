import {
  preparePublicPhoto,
  discardPublicPhoto,
} from "@/features/community/media";
import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requestOrigin } from "@/lib/request-origin";
const headers = { "Cache-Control": "private, no-store", Vary: "Cookie" };
const json = (x: unknown, status = 200) =>
  NextResponse.json(x, { status, headers });
export async function GET(request: NextRequest) {
  try {
    const client = await createSupabaseServerClient();
    const {
      data: { user },
    } = await client.auth.getUser();
    if (!user) return json({}, 401);
    const { data, error } = await client
      .from("user_recipes")
      .select("*")
      .eq("id", request.nextUrl.searchParams.get("id") || "")
      .eq("user_id", user.id)
      .maybeSingle();
    if (error || !data?.photo_path) return json({}, 404);
    const photo = await client.storage
      .from("recipe-photos")
      .download(data.photo_path);
    if (photo.error) throw photo.error;
    return new Response(photo.data, {
      headers: {
        ...headers,
        "Content-Type": photo.data.type,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return json({}, 503);
  }
}
export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== requestOrigin(request))
    return json({ message: "허용되지 않는 요청이에요." }, 403);
  try {
    const client = await createSupabaseServerClient();
    const {
      data: { user },
    } = await client.auth.getUser();
    if (!user) return json({ message: "로그인이 필요해요." }, 401);
    // Bound actual bytes before parsing multipart, not merely Content-Length.
    const reader = request.body?.getReader();
    if (!reader) return json({}, 400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 3200000) {
        await reader.cancel();
        return json({ message: "사진은 최대 3MB예요." }, 413);
      }
      chunks.push(value);
    }
    const form = await new Response(Buffer.concat(chunks), {
      headers: { "Content-Type": request.headers.get("content-type") || "" },
    }).formData();
    if (form.get("owner") !== user.id)
      return json({ message: "계정이 변경됐어요." }, 409);
    const id = String(form.get("id"));
    const revision = Number(form.get("revision"));
    const { data: row, error } = await client
      .from("user_recipes")
      .select("*")
      .eq("id", id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (error || !row)
      return json({ message: "레시피를 찾을 수 없어요." }, 404);
    if (row.revision !== revision)
      return json({ message: "최신 레시피를 다시 불러와 주세요." }, 409);
    let path: string | null = null;
    let publicPath: string | null = null;
    const file = form.get("photo");
    if (form.get("remove") !== "true") {
      if (!(file instanceof File) || file.size === 0 || file.size > 3145728)
        return json({ message: "3MB 이하 사진을 선택해 주세요." }, 400);
      const bytes = new Uint8Array(await file.arrayBuffer());
      const png =
        bytes[0] === 137 &&
        bytes[1] === 80 &&
        bytes[2] === 78 &&
        bytes[3] === 71;
      const jpg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
      const webp =
        String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
        String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
      const mime = png
        ? "image/png"
        : jpg
          ? "image/jpeg"
          : webp
            ? "image/webp"
            : "";
      if (!mime || mime !== file.type)
        return json({ message: "JPEG·PNG·WebP 사진만 지원해요." }, 400);
      path = `${user.id}/${id}/${crypto.randomUUID()}.${png ? "png" : jpg ? "jpg" : "webp"}`;
      const uploaded = await client.storage
        .from("recipe-photos")
        .upload(path, bytes, { contentType: mime, upsert: false });
      if (uploaded.error) throw uploaded.error;
      if (row.visibility === "public")
        publicPath = await preparePublicPhoto(
          client,
          user.id,
          id,
          new Blob([bytes], { type: mime }),
        );
    }
    const result = await client
      .from("user_recipes")
      .update({ photo_path: path, public_photo_path: publicPath })
      .eq("id", id)
      .eq("user_id", user.id)
      .eq("revision", revision)
      .select()
      .maybeSingle();
    // A lost response can follow a committed UPDATE. Never delete the new file
    // on an ambiguous error: reloading resolves the reference, cleanup handles orphans.
    if (result.error)
      return json(
        {
          message:
            "사진 저장 결과를 확인하지 못했어요. 목록에서 최신 레시피를 다시 확인해 주세요.",
        },
        503,
      );
    if (!result.data) {
      await discardPublicPhoto(client, publicPath);
      if (path) await client.storage.from("recipe-photos").remove([path]);
      return json(
        {
          message: "사진 연결에 실패했어요. 최신 레시피를 다시 확인해 주세요.",
        },
        409,
      );
    }
    let warning = (await discardPublicPhoto(client, row.public_photo_path))
      ? ""
      : "공개용 이전 사진 정리를 다시 시도해 주세요.";
    if (row.photo_path) {
      const removed = await client.storage
        .from("recipe-photos")
        .remove([row.photo_path]);
      if (removed.error)
        warning =
          "이전 사진 정리에 실패했어요. 관리자에게 사진 정리를 요청해 주세요.";
    }
    return json({ recipe: result.data, warning });
  } catch {
    return json(
      { message: "사진을 저장하지 못했어요. 레시피 내용은 보존됩니다." },
      503,
    );
  }
}
