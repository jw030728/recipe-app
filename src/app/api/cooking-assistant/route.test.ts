import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ user: vi.fn(), own: vi.fn(), pub: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: mocks.user },
    from: () => ({
      select: () => ({
        eq: () => ({ eq: () => ({ maybeSingle: mocks.own }) }),
      }),
    }),
  }),
}));
vi.mock("@/features/community/server", () => ({ publicRecipe: mocks.pub }));
import { GET, POST } from "./route";
import { newDraft } from "@/features/my-recipes/domain";
const id = "11111111-1111-4111-8111-111111111111";
const base = {
  recipeId: "kimchi-rice",
  servings: 2,
  question: "현재 인분",
  history: [],
};
const request = (body: unknown = base, origin = "http://localhost") =>
  new NextRequest("http://localhost/api/cooking-assistant", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.user.mockResolvedValue({
    data: { user: { id: "owner" } },
    error: null,
  });
  mocks.own.mockResolvedValue({ data: null, error: null });
  mocks.pub.mockResolvedValue(null);
});
it("blocks guests and cross-origin writes", async () => {
  expect((await POST(request(base, "https://evil.test"))).status).toBe(403);
  mocks.user.mockResolvedValue({ data: { user: null } });
  expect((await POST(request())).status).toBe(401);
});
it("uses server recipe data and sends no-store headers", async () => {
  const response = await POST(
    request({ ...base, recipe: { title: "malicious" } }),
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toContain("no-store");
  expect((await response.json()).answer).toContain("김치볶음밥");
});
it("blocks another user's private recipe and missing/deleted recipes", async () => {
  expect(
    (await POST(request({ ...base, recipeId: `user:${id}` }))).status,
  ).toBe(404);
  expect((await POST(request({ ...base, recipeId: "missing" }))).status).toBe(
    404,
  );
});
it("allows owner private and accessible public recipes", async () => {
  const document = newDraft();
  document.title = "테스트 요리";
  document.ingredients[0].name = "달걀";
  document.ingredients[0].quantity = "1";
  document.steps[0].description = "익히세요";
  const row = {
    id,
    document,
    revision: 1,
    user_id: "owner",
    photo_path: null,
    created_at: "",
    updated_at: "",
    published_at: "",
  };
  mocks.own.mockResolvedValue({ data: row });
  expect(
    (await POST(request({ ...base, recipeId: `user:${id}` }))).status,
  ).toBe(200);
  mocks.own.mockResolvedValue({ data: null });
  mocks.pub.mockResolvedValue(row);
  expect(
    (await POST(request({ ...base, recipeId: `user:${id}` }))).status,
  ).toBe(200);
  mocks.pub.mockResolvedValue(null);
  expect(
    (await POST(request({ ...base, recipeId: `user:${id}` }))).status,
  ).toBe(404);
});
it("rejects malformed and oversized input", async () => {
  expect(
    (await POST(request({ ...base, question: "a".repeat(301) }))).status,
  ).toBe(400);
  expect((await POST(request({ extra: "a".repeat(220001) }))).status).toBe(413);
});

it("serves mock capabilities without auth or external calls", async () => {
  const r = await GET();
  expect(await r.json()).toEqual({ mode: "mock", dailyLimitEnforced: false });
  expect(mocks.user).not.toHaveBeenCalled();
  expect(mocks.pub).not.toHaveBeenCalled();
});
