import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const m = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
  fetchPage: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: m.getUser },
    rpc: m.rpc,
  }),
}));
vi.mock("@/features/recipe-import/fetch-page", async () => {
  const real = await vi.importActual<
    typeof import("@/features/recipe-import/fetch-page")
  >("@/features/recipe-import/fetch-page");
  return { ...real, fetchRecipePage: m.fetchPage };
});
vi.mock("server-only", () => ({}));
import { POST } from "./route";
const lease = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const request = (body: unknown, origin = "https://hankki.test") =>
  new NextRequest("https://hankki.test/api/recipe-import", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.resetAllMocks();
  m.getUser.mockResolvedValue({ data: { user: { id: "A" } }, error: null });
  m.rpc.mockImplementation(async (name) => ({
    data: name === "begin_recipe_import" ? { allowed: true, lease } : null,
    error: null,
  }));
  m.fetchPage.mockResolvedValue({
    url: "https://example.com/final",
    html: '<script type="application/ld+json">{"@type":"Recipe","name":"Test","recipeIngredient":["계란 3개"],"recipeYield":"3 servings","recipeInstructions":[{"text":"익힌다"}]}</script>',
  });
});
it("requires origin, authentication and matching account before external fetch", async () => {
  expect((await POST(request({}, "https://evil.test"))).status).toBe(403);
  m.getUser.mockResolvedValue({ data: { user: null } });
  expect(
    (await POST(request({ url: "https://example.com", expectedUserId: "A" })))
      .status,
  ).toBe(401);
  expect(m.fetchPage).not.toHaveBeenCalled();
});
it("blocks private inputs before spending quota", async () => {
  expect(
    (await POST(request({ url: "http://127.1", expectedUserId: "A" }))).status,
  ).toBe(400);
  expect(m.rpc).not.toHaveBeenCalled();
  expect(m.fetchPage).not.toHaveBeenCalled();
  expect(
    (await POST(request({ url: "https://example.com", expectedUserId: "B" })))
      .status,
  ).toBe(409);
});
it("fails closed when SQL is unavailable or rate/concurrency quota denies", async () => {
  m.rpc.mockResolvedValue({ error: { message: "secret" } });
  const r = await POST(
    request({ url: "https://example.com", expectedUserId: "A" }),
  );
  expect(r.status).toBe(503);
  expect(await r.text()).not.toContain("secret");
  m.rpc.mockResolvedValue({ data: { allowed: false } });
  expect(
    (await POST(request({ url: "https://example.com", expectedUserId: "A" })))
      .status,
  ).toBe(429);
  expect(m.fetchPage).not.toHaveBeenCalled();
});
it("extracts only after quota and releases lease; keeps original link", async () => {
  const r = await POST(
    request({ url: "https://example.com/original", expectedUserId: "A" }),
  );
  expect(r.status).toBe(200);
  const d = await r.json();
  expect(d.draft.base_servings).toBe(3);
  expect(d.draft.source.url).toBe("https://example.com/original");
  expect(d.resolvedUrl).toBe("https://example.com/final");
  expect(m.rpc).toHaveBeenCalledWith("end_recipe_import", { p_lease: lease });
  expect(r.headers.get("cache-control")).toContain("no-store");
});
it("does not leak network internals and always releases failed imports", async () => {
  m.fetchPage.mockRejectedValue(Error("connect ECONNREFUSED 10.0.0.1"));
  const r = await POST(
    request({ url: "https://example.com", expectedUserId: "A" }),
  );
  expect(r.status).toBe(422);
  expect(await r.text()).not.toContain("10.0.0.1");
  expect(m.rpc).toHaveBeenCalledWith("end_recipe_import", { p_lease: lease });
});
it("does not leak internal errors even when the hostname contains Korean", async () => {
  m.fetchPage.mockRejectedValue(Error("한끼.example: EAI_AGAIN 10.0.0.1"));
  const r = await POST(
    request({ url: "https://example.com", expectedUserId: "A" }),
  );
  expect(await r.text()).not.toContain("10.0.0.1");
});
it("validates JSON shape and request size before quota or external fetch", async () => {
  expect(
    (await POST(request({ url: "x".repeat(4200), expectedUserId: "A" })))
      .status,
  ).toBe(413);
  expect((await POST(request(null))).status).toBe(400);
  const r = request({});
  r.headers.set("content-type", "text/plain");
  expect((await POST(r)).status).toBe(415);
  expect(m.rpc).not.toHaveBeenCalled();
  expect(m.fetchPage).not.toHaveBeenCalled();
});
it("bounds process concurrency even while the distributed quota RPC is pending", async () => {
  const waiting: ((v: unknown) => void)[] = [];
  m.rpc.mockImplementation(
    () => new Promise((resolve) => waiting.push(resolve)),
  );
  const requests = Array.from({ length: 3 }, () =>
    POST(request({ url: "https://example.com", expectedUserId: "A" })),
  );
  await vi.waitFor(() => expect(waiting).toHaveLength(3));
  const fourth = await POST(
    request({ url: "https://example.com", expectedUserId: "A" }),
  );
  expect(fourth.status).toBe(429);
  for (const resolve of waiting) resolve({ data: { allowed: false } });
  expect((await Promise.all(requests)).every((r) => r.status === 429)).toBe(
    true,
  );
  expect(m.fetchPage).not.toHaveBeenCalled();
});
