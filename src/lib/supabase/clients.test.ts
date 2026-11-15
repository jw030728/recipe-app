import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  browser: vi.fn((...args: unknown[]) => {
    void args;
    return { auth: {} };
  }),
  server: vi.fn((...args: unknown[]) => {
    void args;
    return { auth: {} };
  }),
  getAll: vi.fn(() => [{ name: "session", value: "cookie-fixture" }]),
  set: vi.fn(),
}));
vi.mock("@supabase/ssr", () => ({
  createBrowserClient: mocks.browser,
  createServerClient: mocks.server,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ getAll: mocks.getAll, set: mocks.set }),
}));
vi.mock("server-only", () => ({}));
beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
  vi.stubEnv(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "sb_publishable_test-only",
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("cookie-based Supabase clients", () => {
  it("keeps imports lazy but rejects missing configuration when called", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    const server = await import("./server");
    const browser = await import("./browser");
    expect(mocks.server).not.toHaveBeenCalled();
    expect(mocks.browser).not.toHaveBeenCalled();
    await expect(server.createSupabaseServerClient()).rejects.toThrow(
      /환경 변수 누락/,
    );
    vi.stubGlobal("window", {});
    expect(() => browser.createSupabaseBrowserClient()).toThrow(
      /환경 변수 누락/,
    );
  });
  it("rejects browser factory calls on the server", async () => {
    const { createSupabaseBrowserClient } = await import("./browser");
    expect(() => createSupabaseBrowserClient()).toThrow(/브라우저에서 호출/);
  });
  it("shares a browser instance using the SSR cookie adapter", async () => {
    vi.stubGlobal("window", {});
    const { createSupabaseBrowserClient } = await import("./browser");
    expect(createSupabaseBrowserClient()).toBe(createSupabaseBrowserClient());
    expect(mocks.browser).toHaveBeenCalledExactlyOnceWith(
      "https://example.supabase.co",
      "sb_publishable_test-only",
      {
        cookieOptions: expect.objectContaining({
          path: "/",
          sameSite: "lax",
          httpOnly: false,
        }),
      },
    );
  });
  it("creates independent server clients with request cookies and response cookie writes", async () => {
    const { createSupabaseServerClient } = await import("./server");
    expect(await createSupabaseServerClient()).not.toBe(
      await createSupabaseServerClient(),
    );
    expect(mocks.server).toHaveBeenCalledTimes(2);
    const options = mocks.server.mock.calls[0][2] as {
      cookies: { getAll(): unknown; setAll(values: unknown[]): void };
    };
    expect(options.cookies.getAll()).toEqual([
      { name: "session", value: "cookie-fixture" },
    ]);
    options.cookies.setAll([
      { name: "refreshed", value: "new-session", options: { path: "/" } },
    ]);
    expect(mocks.set).toHaveBeenCalledWith("refreshed", "new-session", {
      path: "/",
    });
  });
  it("does not pass a secret key to either SDK factory", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_secret_test-only");
    const { createSupabaseServerClient } = await import("./server");
    await expect(createSupabaseServerClient()).rejects.toThrow(
      /Publishable key만/,
    );
    expect(mocks.server).not.toHaveBeenCalled();
  });
});
