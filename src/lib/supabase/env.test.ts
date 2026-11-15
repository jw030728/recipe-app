import { describe, expect, it } from "vitest";
import { getSupabasePublicConfig, SupabaseConfigurationError } from "./env";

const valid = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test-only",
};

describe("Supabase public configuration", () => {
  it("reports missing variable names without depending on the host environment", () => {
    expect(() => getSupabasePublicConfig({})).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/,
    );
    expect(() =>
      getSupabasePublicConfig({ ...valid, NEXT_PUBLIC_SUPABASE_URL: " " }),
    ).toThrow(SupabaseConfigurationError);
    expect(() =>
      getSupabasePublicConfig({
        ...valid,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
      }),
    ).toThrow(/환경 변수 누락: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY\./);
  });

  it("normalizes whitespace and a trailing slash", () => {
    expect(
      getSupabasePublicConfig({
        NEXT_PUBLIC_SUPABASE_URL: " https://example.supabase.co/ ",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: " sb_publishable_test-only ",
      }),
    ).toEqual({
      url: valid.NEXT_PUBLIC_SUPABASE_URL,
      publishableKey: valid.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    });
  });

  it.each([
    "invalid-url",
    "http://example.supabase.co",
    "https://supabase.com/dashboard/project/example",
    "https://example.supabase.co/auth/v1",
    "https://user:password@example.supabase.co",
    "https://example.supabase.co?key=private-value",
    "https://example.supabase.co#fragment",
    "file:///tmp/supabase",
  ])("rejects a malformed or unsafe project URL: %s", (url) => {
    expect(() =>
      getSupabasePublicConfig({ ...valid, NEXT_PUBLIC_SUPABASE_URL: url }),
    ).toThrow(SupabaseConfigurationError);
    try {
      getSupabasePublicConfig({ ...valid, NEXT_PUBLIC_SUPABASE_URL: url });
    } catch (error) {
      expect(String(error)).not.toContain(url);
    }
  });

  it.each([
    "http://localhost:54321",
    "http://127.0.0.1:54321",
    "http://[::1]:54321",
  ])("allows a local development URL: %s", (url) => {
    expect(
      getSupabasePublicConfig({ ...valid, NEXT_PUBLIC_SUPABASE_URL: url }).url,
    ).toBe(url);
  });

  it.each([
    "sb_secret_test-private-value",
    "eyJhbGciOiJIUzI1NiJ9.legacy-key.signature",
    "service_role_test-private-value",
    "sb_publishable_",
    "sb_publishable_invalid value",
  ])("rejects unsupported keys without printing them: %s", (key) => {
    expect(() =>
      getSupabasePublicConfig({
        ...valid,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
      }),
    ).toThrow(SupabaseConfigurationError);
    try {
      getSupabasePublicConfig({
        ...valid,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
      });
    } catch (error) {
      // The generic prefix is part of the guidance; a supplied key is never logged.
      if (key !== "sb_publishable_") expect(String(error)).not.toContain(key);
    }
  });
});
