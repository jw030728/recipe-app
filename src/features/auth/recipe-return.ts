import {
  isServingSelection,
  type ServingSelection,
} from "@/features/recipes/servings";
const community =
  /^\/recipes\/community\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
export function recipeReturn(
  value: unknown,
): { path: string; recipeId: string; servings?: ServingSelection } | null {
  if (
    typeof value !== "string" ||
    value.length > 300 ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\\\s\x00-\x1f\x7f]/.test(value)
  )
    return null;
  try {
    const u = new URL(value, "https://hankki.invalid");
    if (
      u.origin !== "https://hankki.invalid" ||
      u.hash ||
      value.split("?")[0] !== u.pathname
    )
      return null;
    if (
      [...u.searchParams.keys()].some(
        (k) => !["recipe", "servings"].includes(k),
      ) ||
      ["recipe", "servings"].some((k) => u.searchParams.getAll(k).length > 1)
    )
      return null;
    const match = u.pathname.match(community);
    const sample = u.searchParams.get("recipe");
    if (match && sample) return null;
    const recipeId =
      match?.[1] ??
      (u.pathname === "/" && sample && /^[a-z][a-z0-9-]{0,79}$/.test(sample)
        ? sample
        : null);
    if (!recipeId) return null;
    const raw = u.searchParams.get("servings");
    if (raw !== null && !["1", "2", "4"].includes(raw)) return null;
    const servings =
      raw === null ? undefined : (Number(raw) as ServingSelection);
    const path = match
      ? `/recipes/community/${recipeId}`
      : `/?recipe=${encodeURIComponent(recipeId)}`;
    return {
      recipeId,
      servings,
      path: path + (servings ? `${match ? "?" : "&"}servings=${servings}` : ""),
    };
  } catch {
    return null;
  }
}
export function recipeLoginHref(
  id: string,
  servings: number,
  publicRecipe = false,
) {
  const path = publicRecipe
    ? `/recipes/community/${id}?servings=${servings}`
    : `/?recipe=${encodeURIComponent(id)}&servings=${servings}`;
  const parsed = isServingSelection(servings) ? recipeReturn(path) : null;
  return parsed ? `/auth?returnTo=${encodeURIComponent(parsed.path)}` : "/auth";
}
