import { canonicalizeIngredientNames } from "../ingredients/dictionary";
import type { IngredientDictionary } from "../ingredients/types";
import { isPantry } from "../pantry/domain";
import { isSavedIds } from "./domain";

type StorageReader = Pick<Storage, "getItem" | "setItem">;
export type LegacySnapshot = {
  importId: string;
  pantry: string[];
  saved: string[];
};
type Claim = { userId: string; complete: boolean };
const claimKey = (id: string) => `hankki:legacy-import:${id}`;

export async function readLegacySnapshot(
  storage: StorageReader,
  dictionary: IngredientDictionary,
): Promise<LegacySnapshot> {
  const pantry: unknown = JSON.parse(
    storage.getItem("hankki:pantry:v1") ?? "[]",
  );
  const saved: unknown = JSON.parse(storage.getItem("hankki:saved:v1") ?? "[]");
  if (!isPantry(pantry) || !isSavedIds(saved))
    throw new Error(
      "브라우저 자료 형식을 확인하지 못했어요. 원본을 보존했으니 백업 후 확인해 주세요.",
    );
  const data = {
    pantry: canonicalizeIngredientNames(pantry, dictionary).sort(),
    saved: [...new Set(saved)].sort(),
  };
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(
      JSON.stringify({
        ...data,
        pantry: data.pantry.map((name) => dictionary.key(name)).sort(),
      }),
    ),
  );
  const hex = [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  // Deterministic UUID-shaped content ID: retries across reloads use the same DB ledger.
  const importId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
  return { importId, ...data };
}

export function readImportClaim(
  storage: StorageReader,
  snapshot: LegacySnapshot,
  userId: string,
): Claim | null {
  const raw = storage.getItem(claimKey(snapshot.importId));
  if (!raw) return null;
  const claim: unknown = JSON.parse(raw);
  if (
    !claim ||
    typeof claim !== "object" ||
    !("userId" in claim) ||
    typeof claim.userId !== "string" ||
    !("complete" in claim) ||
    typeof claim.complete !== "boolean"
  )
    throw new Error("이전 기록을 확인하지 못했어요. 원본 자료는 유지돼요.");
  if (claim.userId !== userId)
    throw new Error(
      "이 브라우저 자료는 다른 계정의 가져오기 기록이 있어요. 계정을 확인해 주세요. 자동으로 복사하지 않습니다.",
    );
  return { userId: claim.userId, complete: claim.complete };
}

export function claimLegacyImport(
  storage: StorageReader,
  snapshot: LegacySnapshot,
  userId: string,
  complete = false,
) {
  const existing = readImportClaim(storage, snapshot, userId);
  storage.setItem(
    claimKey(snapshot.importId),
    JSON.stringify({
      userId,
      complete: complete || existing?.complete || false,
    }),
  );
}
