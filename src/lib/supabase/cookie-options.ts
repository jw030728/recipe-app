import type { CookieOptions } from "@supabase/ssr";

export function authCookieOptions(): CookieOptions {
  let localHttp = false;
  try {
    const url = new URL(process.env.NEXT_PUBLIC_APP_URL ?? "");
    localHttp =
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch {
    /* Production defaults to secure cookies. */
  }
  return {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && !localHttp,
    // @supabase/ssr's browser client must read/write these cookies.
    httpOnly: false,
  };
}
