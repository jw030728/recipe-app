"use client";

import { recipeReturn } from "@/features/auth/recipe-return";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { SupabaseConfigurationError } from "@/lib/supabase/env";
import {
  authErrorMessage,
  validateAuthInput,
  type AuthMode,
} from "@/features/auth/domain";

const titles = {
  login: "다시 만나 반가워요",
  signup: "나만의 한끼를 시작해요",
  reset: "비밀번호를 잊으셨나요?",
  update: "새 비밀번호를 설정해요",
};

export function AuthForm({ update = false }: { update?: boolean }) {
  const [recoveryUser, setRecoveryUser] = useState<string | null>(null);
  const [checkingRecovery, setCheckingRecovery] = useState(update);
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>(update ? "update" : "login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("error"))
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Read callback errors after hydration.
      setError(
        "인증 링크가 만료되었거나 확인하지 못했어요. 가입 인증 메일 또는 비밀번호 재설정 메일을 다시 요청해 주세요.",
      );
  }, []);

  useEffect(() => {
    if (!update) return;
    let active = true;
    async function verify() {
      try {
        const {
          data: { user },
          error,
        } = await createSupabaseBrowserClient().auth.getUser();
        if (active) setRecoveryUser(error ? null : (user?.id ?? null));
      } catch {
        if (active) setRecoveryUser(null);
      } finally {
        if (active) setCheckingRecovery(false);
      }
    }
    void verify();
    return () => {
      active = false;
    };
  }, [update]);

  function changeMode(next: AuthMode) {
    setMode(next);
    setPassword("");
    setConfirm("");
    setError("");
    setMessage("");
  }
  const redirectTo = (next: string) =>
    new URL(
      `/auth/callback?next=${encodeURIComponent(next)}`,
      window.location.origin,
    ).toString();

  async function submit(event: React.SyntheticEvent, resend = false) {
    event.preventDefault();
    if (busy) return;
    const validation = validateAuthInput(
      resend ? "reset" : mode,
      email,
      password,
      confirm,
    );
    if (validation) {
      setError(validation);
      return;
    }
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const client = createSupabaseBrowserClient();
      if (resend) {
        const { error } = await client.auth.resend({
          type: "signup",
          email: email.trim(),
          options: { emailRedirectTo: redirectTo("/account") },
        });
        if (error) setError(authErrorMessage(error));
        else
          setMessage(
            "인증이 필요한 계정이라면 이메일을 보냈어요. 스팸함도 확인해 주세요.",
          );
      } else if (mode === "login") {
        const { error } = await client.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) setError(authErrorMessage(error));
        else {
          router.replace(
            recipeReturn(
              new URLSearchParams(window.location.search).get("returnTo"),
            )?.path ?? "/",
          );
          router.refresh();
        }
      } else if (mode === "signup") {
        const { data, error } = await client.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: redirectTo("/account") },
        });
        if (error) setError(authErrorMessage(error));
        else if (data.session) {
          router.replace("/account");
          router.refresh();
        } else {
          setMessage(
            "이메일의 인증 링크를 눌러 가입을 완료해 주세요. 이미 가입했다면 로그인 또는 비밀번호 재설정을 이용하세요.",
          );
          setPassword("");
          setConfirm("");
        }
      } else if (mode === "reset") {
        const { error } = await client.auth.resetPasswordForEmail(
          email.trim(),
          { redirectTo: redirectTo("/auth/update-password") },
        );
        if (error) setError(authErrorMessage(error));
        else
          setMessage(
            "가입된 이메일이라면 비밀번호 재설정 링크를 보냈어요. 스팸함도 확인해 주세요.",
          );
      } else {
        const {
          data: { user },
          error: userError,
        } = await client.auth.getUser();
        if (userError || !user || user.id !== recoveryUser) {
          setError(
            "인증 세션이 만료되었거나 계정이 변경되었어요. 재설정 메일을 다시 요청해 주세요.",
          );
          return;
        }
        const { error } = await client.auth.updateUser({ password });
        if (error) setError(authErrorMessage(error));
        else {
          setMessage(
            "비밀번호를 변경했어요. 이제 새 비밀번호로 로그인할 수 있어요.",
          );
          setPassword("");
          setConfirm("");
        }
      }
    } catch (error) {
      setError(
        error instanceof SupabaseConfigurationError
          ? "인증 연결 설정이 필요해요. 공개 환경 변수와 배포 설정을 확인해 주세요."
          : "인증 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="account-page">
      <Link className="account-home" href="/">
        ← 한끼로 돌아가기
      </Link>
      <section className="account-panel" aria-labelledby="auth-title">
        <p className="section-kicker">YOUR LITTLE KITCHEN</p>
        <h1 id="auth-title">{titles[mode]}</h1>
        <p>내 냉장고와 저장한 레시피를 내 계정에 안전하게 보관하세요.</p>
        {!update && (
          <div className="auth-tabs" role="group" aria-label="인증 방식">
            <button
              type="button"
              aria-pressed={mode === "login"}
              disabled={busy}
              onClick={() => changeMode("login")}
            >
              로그인
            </button>
            <button
              type="button"
              aria-pressed={mode === "signup"}
              disabled={busy}
              onClick={() => changeMode("signup")}
            >
              회원가입
            </button>
          </div>
        )}
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="account-message" role="status">
            {message}
          </p>
        )}
        {update && checkingRecovery ? (
          <p role="status">인증 상태를 확인하고 있어요…</p>
        ) : update && !recoveryUser ? (
          <div>
            <p role="alert">
              유효한 인증 세션이 필요해요. 재설정 링크를 다시 요청해 주세요.
            </p>
            <Link className="account-home" href="/auth">
              로그인·비밀번호 재설정
            </Link>
          </div>
        ) : (
          <form
            className="auth-form"
            onSubmit={submit}
            noValidate
            aria-busy={busy}
          >
            {mode !== "update" && (
              <label>
                이메일
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  maxLength={254}
                  required
                  value={email}
                  disabled={busy}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
            )}
            {mode !== "reset" && (
              <label>
                {mode === "update" ? "새 비밀번호" : "비밀번호"}
                <input
                  name="password"
                  type="password"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  maxLength={128}
                  required
                  value={password}
                  disabled={busy}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
            )}
            {(mode === "signup" || mode === "update") && (
              <>
                <p className="form-hint">비밀번호는 8자 이상 입력해 주세요.</p>
                <label>
                  비밀번호 확인
                  <input
                    name="confirm"
                    type="password"
                    autoComplete="new-password"
                    maxLength={128}
                    required
                    value={confirm}
                    disabled={busy}
                    onChange={(e) => setConfirm(e.target.value)}
                  />
                </label>
              </>
            )}
            <button className="primary-button" disabled={busy} type="submit">
              {busy
                ? "처리 중…"
                : mode === "login"
                  ? "이메일로 로그인"
                  : mode === "signup"
                    ? "인증 메일 받고 가입"
                    : mode === "reset"
                      ? "재설정 메일 받기"
                      : "비밀번호 변경"}
            </button>
            {mode === "signup" && (
              <button
                type="button"
                className="account-link-button"
                disabled={busy}
                onClick={(event) => {
                  void submit(event, true);
                }}
              >
                가입 인증 메일 다시 받기
              </button>
            )}
          </form>
        )}
        {!update && (
          <button
            type="button"
            className="account-link-button"
            disabled={busy}
            onClick={() => changeMode(mode === "reset" ? "login" : "reset")}
          >
            {mode === "reset" ? "로그인으로 돌아가기" : "비밀번호 재설정"}
          </button>
        )}
      </section>
    </main>
  );
}
