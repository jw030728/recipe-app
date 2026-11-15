import type { UserAction } from "./types";
import { isPantry } from "../pantry/domain";
import { parsePreferenceAction } from "../preferences/domain";

export const isSavedIds = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length <= 1000 &&
  value.every(
    (id) =>
      typeof id === "string" &&
      id.length > 0 &&
      id.length <= 128 &&
      !id.includes("\0"),
  );

const isName = (value: unknown): value is string =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.normalize("NFC").length <= 20 &&
  !value.includes("\0");

export function parseUserAction(value: unknown): UserAction | null {
  if (!value || typeof value !== "object" || !("action" in value)) return null;
  const preferenceAction = parsePreferenceAction(value);
  if (preferenceAction) return preferenceAction;
  switch (value.action) {
    case "add-ingredient":
    case "remove-ingredient":
      return "name" in value && isName(value.name)
        ? { action: value.action, name: value.name }
        : null;
    case "save-recipe":
    case "unsave-recipe":
      return "recipeId" in value && isSavedIds([value.recipeId])
        ? { action: value.action, recipeId: value.recipeId as string }
        : null;
    case "update-profile":
      return "displayName" in value &&
        typeof value.displayName === "string" &&
        value.displayName.trim().length <= 40 &&
        !value.displayName.includes("\0")
        ? { action: value.action, displayName: value.displayName.trim() }
        : null;
    case "import":
      return "importId" in value &&
        typeof value.importId === "string" &&
        /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value.importId) &&
        "pantry" in value &&
        isPantry(value.pantry) &&
        value.pantry.every(isName) &&
        "saved" in value &&
        isSavedIds(value.saved)
        ? {
            action: value.action,
            importId: value.importId,
            pantry: value.pantry,
            saved: value.saved,
          }
        : null;
    default:
      return null;
  }
}
