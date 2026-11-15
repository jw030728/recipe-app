export type AuthMode = "login" | "signup" | "reset" | "update";

export function safeAuthNext(value: string | null): string {
  return value && ["/", "/account", "/auth/update-password"].includes(value)
    ? value
    : "/";
}

export function validateAuthInput(
  mode: AuthMode,
  email: string,
  password: string,
  confirm: string,
) {
  if (
    mode !== "update" &&
    (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) || email.length > 254)
  )
    return "올바른 이메일 주소를 입력해 주세요.";
  if (mode !== "reset" && (!password || password.length > 128))
    return "비밀번호를 입력해 주세요. 최대 128자까지 사용할 수 있어요.";
  if ((mode === "signup" || mode === "update") && password.length < 8)
    return "비밀번호는 8자 이상 입력해 주세요.";
  if ((mode === "signup" || mode === "update") && password !== confirm)
    return "비밀번호 확인이 일치하지 않아요.";
  return null;
}

export function authErrorMessage(
  error: { code?: string; status?: number } | null | undefined,
) {
  switch (error?.code) {
    case "invalid_credentials":
      return "이메일 또는 비밀번호를 확인해 주세요.";
    case "email_not_confirmed":
      return "이메일 인증 후 로그인해 주세요. 회원가입 화면에서 인증 메일을 다시 받을 수 있어요.";
    case "weak_password":
      return "더 안전한 비밀번호를 사용해 주세요. 8자 이상과 프로젝트의 비밀번호 정책을 확인하세요.";
    case "same_password":
      return "이전과 다른 비밀번호를 입력해 주세요.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "요청이 많아요. 잠시 후 다시 시도해 주세요.";
    case "otp_expired":
      return "인증 링크가 만료되었어요. 새 이메일을 요청해 주세요.";
    default:
      return error?.status === 429
        ? "요청이 많아요. 잠시 후 다시 시도해 주세요."
        : "인증을 완료하지 못했어요. 입력 내용과 네트워크를 확인한 뒤 다시 시도해 주세요.";
  }
}
