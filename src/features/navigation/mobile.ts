export const homeViews = ["home", "recipes", "pantry", "saved"] as const;
export type HomeView = (typeof homeViews)[number];
export function homeView(value: string | null): HomeView {
  return homeViews.includes(value as HomeView) ? (value as HomeView) : "home";
}
export function mobileSection(path: string, view: string | null) {
  if (path === "/")
    return (
      {
        home: "home",
        recipes: "recipes",
        pantry: "pantry",
        saved: "library",
      } as const
    )[homeView(view)];
  if (path === "/my-recipes") return "library";
  if (path === "/account") return "my";
  if (path === "/recipes/community" || path.startsWith("/recipes/community/"))
    return "recipes";
  return null; // Authentication, onboarding and preference editing are focused flows.
}
