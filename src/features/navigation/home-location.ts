"use client";
import { useSyncExternalStore } from "react";
import { homeViews } from "./mobile";
const changed = "hankki:home-location";
function subscribe(notify: () => void) {
  window.addEventListener(changed, notify);
  window.addEventListener("popstate", notify);
  return () => {
    window.removeEventListener(changed, notify);
    window.removeEventListener("popstate", notify);
  };
}
export function useHomeLocation() {
  return useSyncExternalStore(
    subscribe,
    () => location.pathname + location.search,
    () => "/",
  );
}
// Only existing, same-document home sections may bypass a server navigation.
// Commit the URL first; both menu and screen derive from the same snapshot.
export function navigateHome(href: string) {
  if (
    location.pathname !== "/" ||
    !(href === "/" || homeViews.some((v) => href === `/?view=${v}`))
  )
    return false;
  // Let Next.js copy its own router state; do not carry an editor-only history index into new home entries.
  if (location.pathname + location.search !== href)
    history.pushState(null, "", href);
  window.dispatchEvent(new Event(changed));
  return true;
}
