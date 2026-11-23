import { newDraft, type RecipeDraft } from "./domain";
export type LocalDraft = {
  version: 1;
  owner: string;
  target: string;
  id: string;
  revision: number | null;
  draft: RecipeDraft;
  stage: number;
  photoChanged: boolean;
  savedAt: number;
};
const prefix = "hankki:recipe-draft:v1:";
export const draftKey = (owner: string, target: string) =>
  `${prefix}${owner}:${target}`;
// Drafts may be incomplete, so validate against the editor shape rather than save rules.
function shape(value: unknown, template: unknown): boolean {
  if (Array.isArray(template))
    return (
      Array.isArray(value) &&
      value.length <= 100 &&
      value.every((v) => shape(v, template[0]))
    );
  if (template && typeof template === "object")
    return (
      !!value &&
      typeof value === "object" &&
      Object.entries(template).every(([k, v]) =>
        shape((value as Record<string, unknown>)[k], v),
      )
    );
  return (
    typeof value === typeof template &&
    (typeof value !== "string" || value.length <= 10000)
  );
}
export function readDraft(
  storage: Storage,
  owner: string,
  target: string,
): LocalDraft | null {
  try {
    const raw = storage.getItem(draftKey(owner, target));
    if (!raw || raw.length > 300000) return null;
    const d = JSON.parse(raw) as LocalDraft;
    if (Number.isFinite(d.savedAt) && Date.now() - d.savedAt > 7 * 86400000) {
      storage.removeItem(draftKey(owner, target));
      return null;
    }
    if (
      d.version !== 1 ||
      d.owner !== owner ||
      d.target !== target ||
      typeof d.id !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(d.id) ||
      !(
        d.revision === null ||
        (Number.isInteger(d.revision) && d.revision > 0)
      ) ||
      !Number.isInteger(d.stage) ||
      d.stage < 0 ||
      d.stage > 3 ||
      typeof d.photoChanged !== "boolean" ||
      !Number.isFinite(d.savedAt) ||
      Date.now() - d.savedAt > 7 * 86400000 ||
      !shape(d.draft, newDraft())
    )
      return null;
    if (
      d.draft.source &&
      ["url", "site", "author", "yield", "prepTime", "cookTime"].some(
        (k) =>
          typeof (d.draft.source as unknown as Record<string, unknown>)[k] !==
            "string" ||
          String((d.draft.source as unknown as Record<string, unknown>)[k])
            .length > 2048,
      )
    )
      return null;
    return d;
  } catch {
    return null;
  }
}
export function writeDraft(storage: Storage, draft: LocalDraft) {
  const value = JSON.stringify(draft);
  if (value.length > 300000) throw new Error("draft too large");
  storage.setItem(draftKey(draft.owner, draft.target), value);
}
export function removeDraft(storage: Storage, owner: string, target: string) {
  storage.removeItem(draftKey(owner, target));
}
