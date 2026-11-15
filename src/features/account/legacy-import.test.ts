import { describe, expect, it } from "vitest";
import { localIngredients } from "../ingredients/data/local-ingredients";
import { createIngredientDictionary } from "../ingredients/dictionary";
import {
  claimLegacyImport,
  readImportClaim,
  readLegacySnapshot,
} from "./legacy-import";
import { parseUserAction } from "./domain";
const dictionary = createIngredientDictionary(localIngredients);
function storage(pantry?: unknown, saved?: unknown) {
  const data = new Map<string, string>();
  if (pantry !== undefined)
    data.set("hankki:pantry:v1", JSON.stringify(pantry));
  if (saved !== undefined) data.set("hankki:saved:v1", JSON.stringify(saved));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  };
}
describe("safe legacy import", () => {
  it("deduplicates aliases, keeps custom ingredients and unknown recipe IDs, never rewrites sources", async () => {
    const s = storage(
      ["계란", "달걀", "돈육", "내재료"],
      ["old-recipe-id", "egg-toast", "egg-toast"],
    );
    const before = [...s.data];
    const snapshot = await readLegacySnapshot(s, dictionary);
    expect(snapshot.pantry).toEqual(["내재료", "달걀", "돼지고기"]);
    expect(snapshot.saved).toEqual(["egg-toast", "old-recipe-id"]);
    claimLegacyImport(s, snapshot, "user-a");
    claimLegacyImport(s, snapshot, "user-a", true);
    expect(readImportClaim(s, snapshot, "user-a")?.complete).toBe(true);
    for (const [key, value] of before) expect(s.data.get(key)).toBe(value);
  });
  it("uses stable content IDs across reloads, alias spellings, order and retries", async () => {
    const a = await readLegacySnapshot(
      storage(["계란", "돈육"], ["egg-toast", "old-id"]),
      dictionary,
    );
    const b = await readLegacySnapshot(
      storage(["돼지고기", "달걀"], ["old-id", "egg-toast"]),
      dictionary,
    );
    expect(a.importId).toBe(b.importId);
    expect(parseUserAction({ action: "import", ...a })).not.toBeNull();
  });
  it("does not import demo ingredients when browser storage has no explicit records", async () => {
    const snapshot = await readLegacySnapshot(storage(), dictionary);
    expect(snapshot.pantry).toEqual([]);
    expect(snapshot.saved).toEqual([]);
  });
  it("uses the same import ID for differently ordered custom-name case duplicates", async () => {
    const a = await readLegacySnapshot(
      storage(["Custom", "custom"], []),
      dictionary,
    );
    const b = await readLegacySnapshot(
      storage(["custom", "Custom"], []),
      dictionary,
    );
    expect(a.importId).toBe(b.importId);
  });
  it("blocks another account from claiming the same source", async () => {
    const s = storage(["계란"], []);
    const snapshot = await readLegacySnapshot(s, dictionary);
    claimLegacyImport(s, snapshot, "user-a");
    expect(() => claimLegacyImport(s, snapshot, "user-b")).toThrow(/다른 계정/);
    expect(readImportClaim(s, snapshot, "user-a")?.complete).toBe(false);
  });
  it("preserves invalid/blocked storage and refuses silent partial imports", async () => {
    const s = storage(["valid", {}], ["egg-toast"]);
    const before = [...s.data];
    await expect(readLegacySnapshot(s, dictionary)).rejects.toThrow();
    expect([...s.data]).toEqual(before);
    await expect(
      readLegacySnapshot(
        {
          getItem() {
            throw new Error("blocked");
          },
          setItem() {},
        },
        dictionary,
      ),
    ).rejects.toThrow();
  });
  it("rejects malformed actions and strips caller-controlled ownership fields", () => {
    expect(
      parseUserAction({
        action: "save-recipe",
        recipeId: "egg-toast",
        user_id: "other",
      }),
    ).toEqual({ action: "save-recipe", recipeId: "egg-toast" });
    expect(
      parseUserAction({
        action: "import",
        importId: "bad",
        pantry: [],
        saved: [],
      }),
    ).toBeNull();
    expect(
      parseUserAction({ action: "add-ingredient", name: "a".repeat(21) }),
    ).toBeNull();
    expect(
      parseUserAction({
        action: "update-profile",
        displayName: "a".repeat(41),
      }),
    ).toBeNull();
  });
});
