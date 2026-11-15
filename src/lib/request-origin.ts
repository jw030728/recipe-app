import type { NextRequest } from "next/server";

export function requestOrigin(request: NextRequest) {
  // NextURL normalizes 127.0.0.1 to localhost; the actual Host preserves cookie origin.
  // Do not trust x-forwarded-host or a caller-supplied redirect destination.
  const url = new URL(request.url);
  const host = request.headers.get("host");
  if (host) url.host = host;
  return url.origin;
}
