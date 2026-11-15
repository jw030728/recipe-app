import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const mocks = vi.hoisted(() => ({ create: vi.fn(), getUser: vi.fn() }));
vi.mock("@supabase/ssr", () => ({ createServerClient: mocks.create }));
import { proxy } from "./proxy";
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "sb_publishable_test-only",
  );
});
afterEach(() => vi.unstubAllEnvs());
describe("session refresh proxy", () => {
  it("forwards refreshed cookies to both request and response with private cache headers", async () => {
    mocks.create.mockImplementation((_url, _key, options) => ({
      auth: {
        getUser: async () => {
          options.cookies.setAll(
            [
              {
                name: "session",
                value: "refreshed-fixture",
                options: { path: "/", sameSite: "lax" },
              },
            ],
            { Pragma: "no-cache", Expires: "0" },
          );
          return { data: { user: { id: "fixture" } } };
        },
      },
    }));
    const request = new NextRequest("https://hankki.example/account");
    const response = await proxy(request);
    expect(request.cookies.get("session")?.value).toBe("refreshed-fixture");
    expect(response.cookies.get("session")?.value).toBe("refreshed-fixture");
    expect(response.headers.get("cache-control")).toContain(
      "private, no-store",
    );
    expect(response.headers.get("pragma")).toBe("no-cache");
  });
  it("keeps guest recipes usable when configuration is missing", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const response = await proxy(new NextRequest("https://hankki.example/"));
    expect(response.status).toBe(200);
    expect(mocks.create).not.toHaveBeenCalled();
  });
});
