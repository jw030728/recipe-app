import { afterEach, describe, expect, it, vi } from "vitest";
import { checkSupabaseConnection } from "./connection-check";

const config = {
  url: "https://example.supabase.co",
  publishableKey: "sb_publishable_test-only",
};

afterEach(() => vi.restoreAllMocks());

describe("read-only Supabase connection check", () => {
  it("requires a real HTTP response and verifies the Auth settings shape", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json({ external: {}, disable_signup: false }),
      );
    const result = await checkSupabaseConnection(config, request);
    expect(result.ok).toBe(true);
    expect(request).toHaveBeenCalledExactlyOnceWith(
      "https://example.supabase.co/auth/v1/settings",
      {
        method: "GET",
        headers: { apikey: config.publishableKey, Accept: "application/json" },
        cache: "no-store",
        redirect: "error",
        signal: expect.any(AbortSignal),
      },
    );
    expect(result.message).toContain("RLS·사용자 인증은 검증하지 않았습니다");
    expect(result.message).not.toContain(config.publishableKey);
  });

  it.each([401, 403, 404, 503])(
    "reports HTTP %s without exposing the remote response body",
    async (status) => {
      const request = vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          Response.json({ message: "untrusted-private-message" }, { status }),
        );
      const result = await checkSupabaseConnection(config, request);
      expect(result).toMatchObject({ ok: false, code: "http" });
      expect(result.message).toContain(`HTTP ${status}`);
      expect(result.message).not.toContain("untrusted-private-message");
    },
  );

  it.each([null, {}, { external: [], disable_signup: false }])(
    "does not mistake unrelated JSON for a successful connection: %s",
    async (data) => {
      const request = vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json(data));
      expect(await checkSupabaseConnection(config, request)).toMatchObject({
        ok: false,
        code: "unexpected-response",
      });
    },
  );

  it("does not mistake an HTML success page for Supabase", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response("<html>not Supabase</html>"));
    expect(await checkSupabaseConnection(config, request)).toMatchObject({
      ok: false,
      code: "unexpected-response",
    });
  });

  it("sanitizes network exceptions", async () => {
    const request = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new Error(`private detail ${config.publishableKey}`));
    const result = await checkSupabaseConnection(config, request);
    expect(result).toMatchObject({ ok: false, code: "network" });
    expect(result.message).not.toContain("private detail");
    expect(result.message).not.toContain(config.publishableKey);
  });

  it("bounds the request to ten seconds and reports timeout separately", async () => {
    const signal = AbortSignal.abort();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(signal);
    const request = vi
      .fn<typeof fetch>()
      .mockRejectedValue(new DOMException("aborted", "TimeoutError"));
    expect(await checkSupabaseConnection(config, request)).toMatchObject({
      ok: false,
      code: "timeout",
    });
    expect(timeout).toHaveBeenCalledWith(10_000);
  });
});
