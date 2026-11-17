import { beforeEach, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/features/community/server", () => ({
  publicClient: () => ({ rpc }),
}));
import { GET } from "./route";
beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: [], error: null });
});
it.each([
  "id=bad",
  "category=unknown",
  "sort=popular",
  "offset=-1",
  "offset=1.5",
  `q=${"x".repeat(101)}`,
])("rejects unsupported filter %s without DB access", async (query) => {
  expect(
    (await GET(new NextRequest(`https://hankki.test/api/community?${query}`)))
      .status,
  ).toBe(400);
  expect(rpc).not.toHaveBeenCalled();
});
it("uses a bounded public RPC and does not cache results", async () => {
  const response = await GET(
    new NextRequest(
      "https://hankki.test/api/community?q=egg&sort=updated&offset=24",
    ),
  );
  expect(response.status).toBe(200);
  expect(rpc).toHaveBeenCalledWith("browse_public_recipes", {
    p_query: "egg",
    p_category: "",
    p_sort: "updated",
    p_offset: 24,
  });
  expect(response.headers.get("cache-control")).toContain("no-store");
});
it("distinguishes missing data from an unavailable database", async () => {
  rpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } });
  expect(
    (await GET(new NextRequest("https://hankki.test/api/community"))).status,
  ).toBe(503);
});
