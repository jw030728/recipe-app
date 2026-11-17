import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const m = vi.hoisted(() => ({ rpc: vi.fn(), getUser: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    rpc: m.rpc,
    auth: { getUser: m.getUser },
  }),
}));
import { GET, POST } from "./route";
const id = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
beforeEach(() => {
  vi.resetAllMocks();
  m.getUser.mockResolvedValue({ data: { user: { id: "A" } } });
  m.rpc.mockResolvedValue({ data: null, error: null });
});
const post = (data: unknown, origin = "https://hankki.test") =>
  new NextRequest("https://hankki.test/api/community/interactions", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
it("rejects cross origin writes", async () => {
  expect(
    (await POST(post({ id, action: "like", owner: "A" }, "https://other.test")))
      .status,
  ).toBe(403);
  expect(m.rpc).not.toHaveBeenCalled();
});
it.each(["", "   ", "a".repeat(1001)])(
  "rejects invalid comment",
  async (body) => {
    expect(
      (await POST(post({ id, action: "comment", body, owner: "A" }))).status,
    ).toBe(400);
    expect(m.rpc).not.toHaveBeenCalled();
  },
);
it("rejects changed account", async () => {
  expect((await POST(post({ id, action: "like", owner: "B" }))).status).toBe(
    409,
  );
});
it("rejects anonymous write", async () => {
  m.getUser.mockResolvedValue({ data: { user: null } });
  expect((await POST(post({ id, action: "like" }))).status).toBe(401);
});
it("private interaction reads are no-store 404", async () => {
  const r = await GET(
    new NextRequest(`https://hankki.test/api/community/interactions?id=${id}`),
  );
  expect(r.status).toBe(404);
  expect(r.headers.get("cache-control")).toContain("no-store");
});
it("does not expose database error details", async () => {
  m.rpc.mockResolvedValue({ error: { message: "private db detail" } });
  const r = await POST(post({ id, action: "like", owner: "A" }));
  expect(r.status).toBe(409);
  expect(await r.text()).not.toContain("private db detail");
});
it("passes comment as text to constrained RPC", async () => {
  expect(
    (
      await POST(
        post({
          id,
          action: "comment",
          body: "<script>test</script>",
          owner: "A",
        }),
      )
    ).status,
  ).toBe(200);
  expect(m.rpc).toHaveBeenCalledWith("community_write", {
    p_id: id,
    p_action: "comment",
    p_body: "<script>test</script>",
  });
});
