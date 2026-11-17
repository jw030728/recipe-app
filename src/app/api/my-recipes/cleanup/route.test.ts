import { beforeEach, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
const mock = vi.hoisted(() => ({
  auth: vi.fn(),
  list: vi.fn(),
  remove: vi.fn(),
  used: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: mock.auth },
    storage: { from: () => ({ list: mock.list, remove: mock.remove }) },
    from: (table: string) =>
      table === "recipe_public_media"
        ? {
            select: () => ({
              eq: () => ({
                order: () => ({
                  range: async () => ({ data: [], error: null }),
                }),
              }),
            }),
          }
        : { select: () => ({ eq: () => ({ eq: mock.used }) }) },
  }),
}));
vi.mock("server-only", () => ({}));
import { POST } from "./route";
const request = (owner = "a", origin = "https://hankki.test") =>
  new NextRequest("https://hankki.test/api/my-recipes/cleanup", {
    method: "POST",
    headers: { origin, "x-expected-user": owner },
  });
beforeEach(() => {
  vi.resetAllMocks();
  mock.auth.mockResolvedValue({ data: { user: { id: "a" } } });
  mock.remove.mockResolvedValue({ error: null });
});
it("rejects cross-origin, guest and account changes before storage operations", async () => {
  expect((await POST(request("a", "https://other.test"))).status).toBe(403);
  expect((await POST(request("b"))).status).toBe(409);
  mock.auth.mockResolvedValue({ data: { user: null } });
  expect((await POST(request())).status).toBe(401);
  expect(mock.list).not.toHaveBeenCalled();
});
it("retains recent and referenced photos and removes only old unreferenced files", async () => {
  mock.list
    .mockResolvedValueOnce({
      data: [{ name: "recipe", id: null }],
      error: null,
    })
    .mockResolvedValueOnce({
      data: [
        { id: "1", name: "old.png", created_at: "2020-01-01" },
        { id: "2", name: "used.png", created_at: "2020-01-01" },
        { id: "3", name: "new.png", created_at: new Date().toISOString() },
      ],
      error: null,
    });
  mock.used
    .mockResolvedValueOnce({ data: [], error: null })
    .mockResolvedValueOnce({ data: [{ id: "recipe" }], error: null });
  expect((await POST(request())).status).toBe(200);
  expect(mock.remove).toHaveBeenCalledExactlyOnceWith(["a/recipe/old.png"]);
});
it("fails closed when reference lookup fails", async () => {
  mock.list
    .mockResolvedValueOnce({
      data: [{ name: "recipe", id: null }],
      error: null,
    })
    .mockResolvedValueOnce({
      data: [{ id: "1", name: "old.png", created_at: "2020-01-01" }],
      error: null,
    });
  mock.used.mockResolvedValue({ error: new Error("offline") });
  expect((await POST(request())).status).toBe(503);
  expect(mock.remove).not.toHaveBeenCalled();
});
