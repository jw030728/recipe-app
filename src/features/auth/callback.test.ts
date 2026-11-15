import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const mocks = vi.hoisted(() => ({ exchange: vi.fn(), verify: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    auth: { exchangeCodeForSession: mocks.exchange, verifyOtp: mocks.verify },
  }),
}));
import { GET as callback } from "@/app/auth/callback/route";
import { GET as confirm } from "@/app/auth/confirm/route";
beforeEach(() => {
  vi.clearAllMocks();
  mocks.exchange.mockResolvedValue({ error: null });
  mocks.verify.mockResolvedValue({ error: null });
});
describe("email/PKCE callbacks", () => {
  it("preserves the actual loopback host instead of NextURL's localhost normalization", async () => {
    const response = await callback(
      new NextRequest("http://127.0.0.1:3101/auth/callback?code=fixture", {
        headers: { host: "127.0.0.1:3101" },
      }),
    );
    expect(response.headers.get("location")).toBe("http://127.0.0.1:3101/");
  });
  it("exchanges a code without allowing an external next destination", async () => {
    const response = await callback(
      new NextRequest(
        "https://hankki.example/auth/callback?code=fixture&next=https://evil.example",
      ),
    );
    expect(response.headers.get("location")).toBe("https://hankki.example/");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(mocks.exchange).toHaveBeenCalledWith("fixture");
  });
  it("turns expired/invalid codes into a generic retry screen", async () => {
    mocks.exchange.mockResolvedValue({
      error: { message: "private-token-value" },
    });
    const response = await callback(
      new NextRequest("https://hankki.example/auth/callback?code=expired"),
    );
    expect(response.headers.get("location")).toBe(
      "https://hankki.example/auth?error=callback",
    );
  });
  it("only accepts signup or recovery token types and fixes their destinations", async () => {
    const bad = await confirm(
      new NextRequest(
        "https://hankki.example/auth/confirm?token_hash=fixture&type=magiclink",
      ),
    );
    expect(bad.headers.get("location")).toContain("error=callback");
    expect(mocks.verify).not.toHaveBeenCalled();
    const good = await confirm(
      new NextRequest(
        "https://hankki.example/auth/confirm?token_hash=fixture&type=recovery&next=https://evil.example",
      ),
    );
    expect(good.headers.get("location")).toBe(
      "https://hankki.example/auth/update-password",
    );
    expect(mocks.verify).toHaveBeenCalledWith({
      token_hash: "fixture",
      type: "recovery",
    });
  });
});
