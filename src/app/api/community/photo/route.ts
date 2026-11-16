import { NextRequest } from "next/server";
import {
  publicRecipe,
  publicPhotoStorageClient,
} from "@/features/community/server";
export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "private, no-store, max-age=0",
  Vary: "Cookie",
  "X-Content-Type-Options": "nosniff",
};
export async function GET(request: NextRequest) {
  try {
    const id = request.nextUrl.searchParams.get("id") ?? "";
    const row = await publicRecipe(id);
    if (!row?.public_photo_path)
      return new Response(null, { status: 404, headers });
    const result = await publicPhotoStorageClient()
      .storage.from("community-recipe-photos")
      .download(row.public_photo_path);
    if (result.error) return new Response(null, { status: 404, headers });
    // Revalidate after storage I/O as well: publication/photo may have changed in between.
    const latest = await publicRecipe(id);
    if (latest?.public_photo_path !== row.public_photo_path)
      return new Response(null, { status: 404, headers });
    return new Response(result.data, {
      headers: { ...headers, "Content-Type": result.data.type },
    });
  } catch {
    return new Response(null, { status: 503, headers });
  }
}
