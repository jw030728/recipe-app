import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ rpc }),
}));
import { GET } from "./route";
const id = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const request = (ids: string) =>
  new NextRequest(`https://hankki.test/api/community/summary?ids=${ids}`);
beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: [], error: null });
});
it.each(["", "bad", Array(25).fill(id).join(",")])(
  "rejects malformed/unbounded batch",
  async (ids) => {
    expect((await GET(request(ids))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  },
);
it("deduplicates IDs and preserves private no-store boundary", async () => {
  const r = await GET(request(`${id},${id}`));
  expect(rpc).toHaveBeenCalledWith("community_summaries", { p_ids: [id] });
  expect(r.headers.get("cache-control")).toContain("no-store");
  expect(await r.json()).toEqual({ summaries: [] });
});
it("does not expose SQL failure details", async () => {
  rpc.mockResolvedValue({ error: { message: "secret" } });
  const r = await GET(request(id));
  expect(r.status).toBe(503);
  expect(await r.text()).not.toContain("secret");
});
