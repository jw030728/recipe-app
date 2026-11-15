import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { safeAuthNext } from "@/features/auth/domain";
import { requestOrigin } from "@/lib/request-origin";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  let path = "/auth?error=callback";
  try {
    if (code) {
      const supabase = await createSupabaseServerClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) path = safeAuthNext(request.nextUrl.searchParams.get("next"));
    }
  } catch {
    /* Never echo authorization codes or upstream exceptions. */
  }
  const response = NextResponse.redirect(new URL(path, requestOrigin(request)));
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
