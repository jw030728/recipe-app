import { beforeEach, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
const mock = vi.hoisted(() => ({
  auth: vi.fn(),
  read: vi.fn(),
  update: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { getUser: mock.auth },
    storage: { from: () => ({ upload: mock.upload, remove: mock.remove }) },
    from: () => {
      let writing = false;
      const chain = {
        select: () => chain,
        eq: () => chain,
        update: () => {
          writing = true;
          return chain;
        },
        maybeSingle: () => (writing ? mock.update() : mock.read()),
      };
      return chain;
    },
  }),
}));
vi.mock("server-only", () => ({}));
import { POST } from "./route";
const request = async (
  bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
) => {
  const form = new FormData();
  form.set("owner", "a");
  form.set("id", "recipe");
  form.set("revision", "1");
  form.set("photo", new File([bytes], "a.png", { type: "image/png" }));
  const serialized = new Response(form);
  const body = await serialized.arrayBuffer();
  return new NextRequest("https://hankki.test/api/my-recipes/photo", {
    method: "POST",
    headers: {
      origin: "https://hankki.test",
      "content-type": serialized.headers.get("content-type")!,
    },
    body,
  });
};
beforeEach(() => {
  vi.resetAllMocks();
  mock.auth.mockResolvedValue({ data: { user: { id: "a" } } });
  mock.read.mockResolvedValue({
    data: { id: "recipe", revision: 1, photo_path: "a/recipe/old.png" },
    error: null,
  });
  mock.upload.mockResolvedValue({ error: null });
  mock.remove.mockResolvedValue({ error: null });
});
it("rejects oversized files and invalid signatures before upload", async () => {
  expect((await POST(await request(new Uint8Array([1, 2])))).status).toBe(400);
  expect((await POST(await request(new Uint8Array(3200001)))).status).toBe(413);
  expect(mock.upload).not.toHaveBeenCalled();
});
it("preserves a possibly committed photo when update response is lost", async () => {
  mock.update.mockResolvedValue({
    error: new Error("lost response"),
    data: null,
  });
  expect((await POST(await request())).status).toBe(503);
  expect(mock.upload).toHaveBeenCalledOnce();
  expect(mock.remove).not.toHaveBeenCalled();
});
it("removes only the new upload on a definite revision conflict", async () => {
  mock.update.mockResolvedValue({ error: null, data: null });
  expect((await POST(await request())).status).toBe(409);
  expect(mock.remove).toHaveBeenCalledOnce();
  expect(mock.remove.mock.calls[0][0][0]).not.toBe("a/recipe/old.png");
});
it("replaces the reference before removing the old image", async () => {
  mock.update.mockResolvedValue({
    error: null,
    data: { id: "recipe", revision: 2, photo_path: "new" },
  });
  expect((await POST(await request())).status).toBe(200);
  expect(mock.remove).toHaveBeenCalledExactlyOnceWith(["a/recipe/old.png"]);
});
