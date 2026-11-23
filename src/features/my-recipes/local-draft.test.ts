import { expect, it } from "vitest";
import { newDraft } from "./domain";
import {
  draftKey,
  readDraft,
  writeDraft,
  removeDraft,
  type LocalDraft,
} from "./local-draft";
function storage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  } as Storage;
}
const draft: LocalDraft = {
  version: 1,
  owner: "a",
  target: "new",
  id: "11111111-1111-4111-8111-111111111111",
  revision: null,
  draft: newDraft(),
  stage: 2,
  photoChanged: true,
  savedAt: Date.now(),
};
it("round trips incomplete drafts with amounts, steps and photo reminder; isolates account and recipe", () => {
  const s = storage();
  const d = structuredClone(draft);
  d.draft.ingredients[0].quantity = "1~2";
  d.draft.base_servings = 4;
  writeDraft(s, d);
  expect(readDraft(s, "a", "new")).toEqual(d);
  expect(readDraft(s, "b", "new")).toBeNull();
  expect(readDraft(s, "a", d.id)).toBeNull();
  removeDraft(s, "a", "new");
  expect(readDraft(s, "a", "new")).toBeNull();
});
it("rejects corrupt, expired and mismatched drafts", () => {
  const s = storage();
  for (const v of [
    "{",
    JSON.stringify({ ...draft, owner: "b" }),
    JSON.stringify({ ...draft, savedAt: 0 }),
    JSON.stringify({ ...draft, draft: {} }),
    JSON.stringify({ ...draft, stage: 8 }),
  ]) {
    s.setItem(draftKey("a", "new"), v);
    expect(readDraft(s, "a", "new")).toBeNull();
  }
});
it("reports storage quota failures instead of pretending saved", () => {
  const s = storage();
  s.setItem = () => {
    throw Error("quota");
  };
  expect(() => writeDraft(s, draft)).toThrow("quota");
});
it("separates edits and new drafts and deletes expired local content", () => {
  const s = storage();
  writeDraft(s, draft);
  const edit = { ...draft, target: draft.id, revision: 2 };
  writeDraft(s, edit);
  expect(readDraft(s, "a", draft.id)?.revision).toBe(2);
  expect(readDraft(s, "a", "new")?.revision).toBeNull();
  writeDraft(s, { ...draft, savedAt: 0 });
  expect(readDraft(s, "a", "new")).toBeNull();
  expect(s.getItem(draftKey("a", "new"))).toBeNull();
});
it("recovers imported provenance while incomplete edits remain account isolated", () => {
  const s = storage();
  const d = structuredClone(draft);
  d.draft.source = {
    url: "https://example.com/recipe",
    site: "원문",
    author: "",
    yield: "3 servings",
    prepTime: "",
    cookTime: "",
  };
  d.draft.base_servings = 3;
  writeDraft(s, d);
  expect(readDraft(s, "a", "new")?.draft).toEqual(d.draft);
  expect(readDraft(s, "b", "new")).toBeNull();
  d.draft.source.url = ""; // Editing an incomplete URL must not destroy the recoverable draft.
  writeDraft(s, d);
  expect(readDraft(s, "a", "new")?.draft.source?.url).toBe("");
});
