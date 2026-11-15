import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  read: vi.fn(),
  write: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ auth: { getUser: mocks.auth } }),
}));
vi.mock("@/features/account/repository", () => ({
  readAccount: mocks.read,
  writeAccount: mocks.write,
}));
import { GET, POST } from "./route";
import { emptyPreferences } from "@/features/preferences/domain";
const owner = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "owner@example.test",
};
function request(body: unknown, origin = "https://hankki.example") {
  return new NextRequest("https://hankki.example/api/user-data", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.auth.mockResolvedValue({ data: { user: owner }, error: null });
  mocks.read.mockResolvedValue({
    user: owner,
    profile: { displayName: null },
    pantry: [],
    saved: [],
  });
  mocks.write.mockResolvedValue(undefined);
});
describe("verified private account API", () => {
  it("validates preference consent and always writes as the verified owner", async () => {
    const preferences = {
      ...emptyPreferences(),
      cuisines: ["korean"],
      avoidedIngredients: ["계란", "달걀"],
      allergies: ["우유"],
      allergyConsent: false,
    };
    expect(
      (
        await POST(
          request({
            action: "save-preferences",
            preferences,
            expectedUserId: owner.id,
          }),
        )
      ).status,
    ).toBe(400);
    expect(mocks.write).not.toHaveBeenCalled();
    preferences.allergyConsent = true;
    expect(
      (
        await POST(
          request({
            action: "save-preferences",
            preferences,
            expectedUserId: "other",
          }),
        )
      ).status,
    ).toBe(409);
    const response = await POST(
      request({
        action: "save-preferences",
        preferences,
        expectedUserId: owner.id,
        user_id: "other",
      }),
    );
    expect(response.status).toBe(200);
    expect(mocks.write).toHaveBeenCalledWith(
      expect.anything(),
      owner.id,
      expect.objectContaining({
        action: "save-preferences",
        preferences: expect.objectContaining({
          avoidedIngredients: ["달걀"],
          allergyConsent: true,
        }),
      }),
    );
    expect(response.headers.get("cache-control")).toContain("no-store");
  });
  it("denies anonymous GET and POST before querying any user table", async () => {
    mocks.auth.mockResolvedValue({
      data: { user: null },
      error: { status: 400 },
    });
    expect((await GET()).status).toBe(401);
    expect(
      (await POST(request({ action: "save-recipe", recipeId: "egg-toast" })))
        .status,
    ).toBe(401);
    expect(mocks.read).not.toHaveBeenCalled();
    expect(mocks.write).not.toHaveBeenCalled();
  });
  it("does not downgrade Auth network failures into guest access", async () => {
    mocks.auth.mockResolvedValue({
      data: { user: null },
      error: { status: 0, message: "private-token" },
    });
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain("private-token");
  });
  it("rejects cross-origin cookie writes before authenticating", async () => {
    expect((await POST(request({}, "https://evil.example"))).status).toBe(403);
    expect(mocks.auth).not.toHaveBeenCalled();
  });
  it("rejects a changed account and never trusts an ID in JSON", async () => {
    expect(
      (
        await POST(
          request({
            action: "save-recipe",
            recipeId: "egg-toast",
            expectedUserId: "another-user",
          }),
        )
      ).status,
    ).toBe(409);
    expect(mocks.write).not.toHaveBeenCalled();
    const response = await POST(
      request({
        action: "save-recipe",
        recipeId: "egg-toast",
        expectedUserId: owner.id,
        user_id: "attacker",
      }),
    );
    expect(response.status).toBe(200);
    expect(mocks.write).toHaveBeenCalledWith(expect.anything(), owner.id, {
      action: "save-recipe",
      recipeId: "egg-toast",
    });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("vary")).toBe("Cookie");
  });
  it("rejects oversized and malformed requests without writes", async () => {
    expect((await POST(request({ action: "invalid" }))).status).toBe(400);
    expect((await POST(request({ large: "x".repeat(256001) }))).status).toBe(
      413,
    );
    expect(mocks.write).not.toHaveBeenCalled();
  });
  it("reports unapplied schema separately and sanitizes raw database errors", async () => {
    mocks.read.mockRejectedValue({
      code: "PGRST205",
      message: "private-schema-detail",
    });
    const response = await GET();
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body.code).toBe("schema");
    expect(body.message).not.toContain("private-schema-detail");
  });
});
