import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requestOrigin } from "@/lib/request-origin";

export async function GET(request: NextRequest) {
  const token_hash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type");
  let path = "/auth?error=callback";
  try {
    if (token_hash && (type === "signup" || type === "recovery")) {
      const supabase = await createSupabaseServerClient();
      const { error } = await supabase.auth.verifyOtp({ token_hash, type });
      if (!error)
        path = type === "recovery" ? "/auth/update-password" : "/account";
    }
  } catch {
    /* No tokens or upstream exception details in the redirect. */
  }
  const response = NextResponse.redirect(new URL(path, requestOrigin(request)));
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
