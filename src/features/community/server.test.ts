import { afterEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const create = vi.hoisted(() => vi.fn(() => ({ storage: {} })));
vi.mock("@supabase/supabase-js", () => ({ createClient: create }));
vi.mock("@/lib/supabase/env", () => ({
  getSupabasePublicConfig: () => ({
    url: "https://fixture.supabase.co",
    publishableKey: "sb_publishable_fixture",
  }),
}));
import { publicClient, publicPhotoStorageClient } from "./server";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it("public queries only receive the publishable key even when a server key exists", () => {
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_fixture_only");
  publicClient();
  expect(create.mock.calls[0]).toEqual([
    "https://fixture.supabase.co",
    "sb_publishable_fixture",
    expect.any(Object),
  ]);
});
it("photo proxy fails closed without its server-only key", () => {
  vi.stubEnv("SUPABASE_SECRET_KEY", "");
  expect(() => publicPhotoStorageClient()).toThrow("SUPABASE_SECRET_KEY");
  expect(create).not.toHaveBeenCalled();
});
it("photo client disables persistence and refresh and uses only server key", () => {
  vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_fixture_only");
  publicPhotoStorageClient();
  expect(create.mock.calls[0]).toEqual([
    "https://fixture.supabase.co",
    "sb_secret_fixture_only",
    expect.objectContaining({
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    }),
  ]);
});
