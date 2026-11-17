import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig } from "@/lib/supabase/env";
import { authCookieOptions } from "@/lib/supabase/cookie-options";
import type { Database } from "@/lib/supabase/database.types";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  response.headers.set("Cache-Control", "private, no-store");
  let config;
  try {
    config = getSupabasePublicConfig();
  } catch {
    return response;
  } // Guest recipe browsing works without configuration.

  const supabase = createServerClient<Database>(
    config.url,
    config.publishableKey,
    {
      cookieOptions: authCookieOptions(),
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (values, headers) => {
          values.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          values.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers).forEach(([name, value]) =>
            response.headers.set(name, value),
          );
          response.headers.set("Cache-Control", "private, no-store");
        },
      },
    },
  );
  // getSession().user is not an authorization check. The Auth server verifies identity.
  // Protected Route Handlers perform their own getUser() check as well.
  try {
    await supabase.auth.getUser();
  } catch {
    /* Handlers fail closed on Auth outages. */
  }
  return response;
}

export const config = {
  matcher: [
    "/",
    "/account/:path*",
    "/onboarding",
    "/auth/:path*",
    "/api/user-data",
    "/my-recipes",
    "/recipes/community/:path*",
    "/api/community/:path*",
    "/api/my-recipes/:path*",
  ],
};
