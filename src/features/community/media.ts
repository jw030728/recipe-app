import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
export const publicPhotoBucket = "community-recipe-photos";
export async function preparePublicPhoto(
  client: SupabaseClient<Database>,
  owner: string,
  id: string,
  photo: Blob,
) {
  const ext =
    photo.type === "image/png"
      ? "png"
      : photo.type === "image/jpeg"
        ? "jpg"
        : photo.type === "image/webp"
          ? "webp"
          : null;
  if (!ext || photo.size > 3145728) throw Error("Invalid photo");
  const path = `${id}/${crypto.randomUUID()}.${ext}`;
  const registered = await client
    .from("recipe_public_media")
    .insert({ path, user_id: owner, recipe_id: id });
  if (registered.error) throw registered.error;
  const uploaded = await client.storage
    .from(publicPhotoBucket)
    .upload(path, new Uint8Array(await photo.arrayBuffer()), {
      contentType: photo.type,
      upsert: false,
      cacheControl: "0",
    });
  if (uploaded.error) throw uploaded.error;
  return path;
}
export async function discardPublicPhoto(
  client: SupabaseClient<Database>,
  path: string | null | undefined,
) {
  if (!path) return true;
  const removed = await client.storage.from(publicPhotoBucket).remove([path]);
  if (removed.error) return false;
  const record = await client
    .from("recipe_public_media")
    .delete()
    .eq("path", path);
  return !record.error;
}
