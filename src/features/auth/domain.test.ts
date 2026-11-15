import { describe, expect, it } from "vitest";
import { authErrorMessage, safeAuthNext, validateAuthInput } from "./domain";
describe("auth inputs and redirects", () => {
  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil",
    "/account?next=https://evil.example",
    null,
  ])("blocks unsafe redirects: %s", (next) =>
    expect(safeAuthNext(next)).toBe("/"),
  );
  it("allows only the supported internal destinations", () => {
    expect(safeAuthNext("/account")).toBe("/account");
    expect(safeAuthNext("/auth/update-password")).toBe("/auth/update-password");
  });
  it("validates registration/password confirmation without trimming passwords", () => {
    expect(
      validateAuthInput(
        "signup",
        "user@example.test",
        "long-password",
        "different",
      ),
    ).toContain("일치");
    expect(
      validateAuthInput("signup", "user@example.test", "short", "short"),
    ).toContain("8자");
    expect(validateAuthInput("login", "not-email", "password", "")).toContain(
      "이메일",
    );
    expect(validateAuthInput("reset", "user@example.test", "", "")).toBeNull();
    expect(
      validateAuthInput("update", "", "password-1", "password-1"),
    ).toBeNull();
  });
  it("handles confirmation, expiry, credentials and rate limits without echoing upstream text", () => {
    expect(authErrorMessage({ code: "email_not_confirmed" })).toContain(
      "이메일 인증",
    );
    expect(authErrorMessage({ code: "otp_expired" })).toContain("만료");
    expect(authErrorMessage({ code: "invalid_credentials" })).toContain(
      "비밀번호",
    );
    expect(authErrorMessage({ status: 429 })).toContain("잠시 후");
    expect(authErrorMessage({ code: "private-upstream-value" })).not.toContain(
      "private-upstream-value",
    );
  });
});
