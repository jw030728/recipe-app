import { afterEach, expect, it, vi } from "vitest";
import { authCookieOptions } from "./cookie-options";
afterEach(() => vi.unstubAllEnvs());
it("uses secure host-only, lax cookies in production", () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://hankki.example");
  expect(authCookieOptions()).toEqual({
    path: "/",
    sameSite: "lax",
    secure: true,
    httpOnly: false,
  });
});
it("allows explicit loopback HTTP for isolated production-build tests only", () => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://127.0.0.1:3101");
  expect(authCookieOptions().secure).toBe(false);
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://public.example");
  expect(authCookieOptions().secure).toBe(true);
});
