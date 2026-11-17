import { beforeEach, it, expect, vi } from "vitest";
import { NextRequest } from "next/server";
const mock = vi.hoisted(() => ({ recipe: vi.fn(), download: vi.fn() }));
vi.mock("@/features/community/server", () => ({
  publicRecipe: mock.recipe,
  publicPhotoStorageClient: () => ({
    storage: { from: () => ({ download: mock.download }) },
  }),
}));
import { GET } from "./route";
const request = () =>
  new NextRequest("https://hankki.test/api/community/photo?id=test");
beforeEach(() => {
  vi.resetAllMocks();
  mock.download.mockResolvedValue({
    data: new Blob(["image"], { type: "image/png" }),
    error: null,
  });
});
it("never downloads a private or missing recipe photo", async () => {
  mock.recipe.mockResolvedValue(null);
  expect((await GET(request())).status).toBe(404);
  expect(mock.download).not.toHaveBeenCalled();
});
it("rejects photo if visibility is revoked while storage is loading", async () => {
  mock.recipe
    .mockResolvedValueOnce({ public_photo_path: "public-copy.png" })
    .mockResolvedValueOnce(null);
  expect((await GET(request())).status).toBe(404);
  expect(mock.download).toHaveBeenCalledExactlyOnceWith("public-copy.png");
});
it("rejects obsolete photo after replacement and forbids response caching", async () => {
  mock.recipe
    .mockResolvedValueOnce({ public_photo_path: "old.png" })
    .mockResolvedValueOnce({ public_photo_path: "new.png" });
  const response = await GET(request());
  expect(response.status).toBe(404);
  expect(response.headers.get("cache-control")).toContain("no-store");
});
it("serves only the revalidated public asset with correct content type", async () => {
  mock.recipe.mockResolvedValue({ public_photo_path: "copy.png" });
  const response = await GET(request());
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("image/png");
  expect(response.headers.get("cache-control")).toContain("no-store");
});
it("fails closed on database outage", async () => {
  mock.recipe.mockRejectedValue(Error("offline"));
  expect((await GET(request())).status).toBe(503);
  expect(mock.download).not.toHaveBeenCalled();
});
