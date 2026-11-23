import { afterEach, expect, it, vi } from "vitest";
import { navigateHome } from "./home-location";
afterEach(() => vi.unstubAllGlobals());
it("commits only existing same-document tabs before notifying subscribers", () => {
  const order: string[] = [];
  vi.stubGlobal("location", { pathname: "/", search: "" });
  vi.stubGlobal("history", {
    state: { __NA: true, hankkiHistoryIndex: 9 },
    pushState: vi.fn((_state, _title, url) => order.push(`url:${url}`)),
  });
  vi.stubGlobal("window", {
    dispatchEvent: vi.fn(() => {
      order.push("notify");
      return true;
    }),
  });
  expect(navigateHome("/?view=pantry")).toBe(true);
  expect(order).toEqual(["url:/?view=pantry", "notify"]);
  expect(history.pushState).toHaveBeenCalledWith(null, "", "/?view=pantry");
  for (const path of [
    "//evil.test",
    "/account",
    "/?view=unknown",
    "/?view=saved&user=x",
  ]) {
    expect(navigateHome(path)).toBe(false);
  }
  expect(order).toHaveLength(2);
});
it("never intercepts a cross-page navigation", () => {
  vi.stubGlobal("location", { pathname: "/my-recipes" });
  expect(navigateHome("/?view=pantry")).toBe(false);
});
