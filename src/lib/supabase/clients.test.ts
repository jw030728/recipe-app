import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { createClient } = vi.hoisted(() => ({
  createClient: vi.fn(() => ({ auth: {} })),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient }));
// Next.js enforces this boundary at build time; Vitest runs in plain Node.
vi.mock("server-only", () => ({}));

beforeEach(() => {
  vi.resetModules();
  createClient.mockClear();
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

describe("Supabase clients", () => {
  it("keeps imports lazy so sample pages work without Supabase configuration", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "");
    const server = await import("./server");
    const browser = await import("./browser");
    expect(createClient).not.toHaveBeenCalled();
    expect(() => server.createSupabaseServerClient()).toThrow(/환경 변수 누락/);
    vi.stubGlobal("window", {});
    expect(() => browser.createSupabaseBrowserClient()).toThrow(
      /환경 변수 누락/,
    );
    expect(createClient).not.toHaveBeenCalled();
  });

  it("rejects calling the browser factory from Node", async () => {
    const { createSupabaseBrowserClient } = await import("./browser");
    expect(() => createSupabaseBrowserClient()).toThrow(/브라우저에서 호출/);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("reuses a single browser client configured with the public key", async () => {
    vi.stubGlobal("window", {});
    const { createSupabaseBrowserClient } = await import("./browser");
    expect(createSupabaseBrowserClient()).toBe(createSupabaseBrowserClient());
    expect(createClient).toHaveBeenCalledExactlyOnceWith(
      "https://example.supabase.co",
      "sb_publishable_test-only",
    );
  });

  it("isolates server clients and disables browser session persistence", async () => {
    const { createSupabaseServerClient } = await import("./server");
    expect(createSupabaseServerClient()).not.toBe(createSupabaseServerClient());
    expect(createClient).toHaveBeenCalledTimes(2);
    expect(createClient).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "sb_publishable_test-only",
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      },
    );
  });

  it("never passes a secret key to the SDK", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "sb_secret_test-only");
    const { createSupabaseServerClient } = await import("./server");
    expect(() => createSupabaseServerClient()).toThrow(/Publishable key만/);
    expect(createClient).not.toHaveBeenCalled();
  });
});
