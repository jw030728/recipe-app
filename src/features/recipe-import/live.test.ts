import { readFileSync, writeFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { fetchRecipePage } from "./fetch-page";
import { extractRecipe } from "./extract";
it.runIf(process.env.HANKKI_IMPORT_SMOKE === "1")(
  "read-only live site observations",
  async () => {
    const observations: unknown[] = [];
    for (const url of [
      "https://www.allrecipes.com/recipe/23600/worlds-best-lasagna/",
      "https://www.10000recipe.com/recipe/6833433",
    ])
      try {
        const page = await fetchRecipePage(url);
        const r = extractRecipe(page.html, page.url);
        observations.push({
          url,
          ok: true,
          title: r.draft.title,
          method: r.method,
          ingredients: r.rawIngredients.length,
          steps: r.rawSteps.length,
        });
      } catch (e) {
        observations.push({ url, ok: false, message: (e as Error).message });
      }
    writeFileSync(
      "/tmp/hankki-import-live.json",
      JSON.stringify(observations, null, 2),
    );
  },
  25000,
);

// Manual offline inspection, e.g. an allowed public HTML response collected via the Cloud proxy.
// This tests parsing only, never the production SSRF-pinned network path.
it.runIf(!!process.env.HANKKI_IMPORT_HTML)(
  "inspect manually collected HTML (parser only)",
  () => {
    const r = extractRecipe(
      readFileSync(process.env.HANKKI_IMPORT_HTML!, "utf8"),
      process.env.HANKKI_IMPORT_URL!,
    );
    expect(r.draft.title).not.toBe("");
    writeFileSync(
      "/tmp/hankki-import-parser.json",
      JSON.stringify(
        {
          title: r.draft.title,
          method: r.method,
          ingredients: r.rawIngredients.length,
          steps: r.rawSteps.length,
          baseServings: r.draft.base_servings,
          source: r.draft.source,
          sampleIngredients: r.draft.ingredients.slice(0, 3),
          warnings: r.warnings,
        },
        null,
        2,
      ),
    );
  },
);
