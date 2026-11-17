import { defineConfig } from "@playwright/test";
import original from "./playwright.config";

export default defineConfig({
  ...original,
  testMatch: [
    "auth.spec.ts",
    "login-return.spec.ts",
    "preferences.spec.ts",
    "my-recipes.spec.ts",
    "recipe-drafts.spec.ts",
    "community.spec.ts",
    "cooking-assistant.spec.ts",
  ],
  testIgnore: [],
  workers: 1,
  retries: 0,
  use: { ...original.use, baseURL: "http://127.0.0.1:3101" },
  webServer: {
    command: "npm run start -- --port 3101",
    url: "http://127.0.0.1:3101",
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
