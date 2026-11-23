import { chromium } from "@playwright/test";
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto(process.env.HANKKI_BENCHMARK_URL || "http://127.0.0.1:3100/");
await page.getByRole("navigation", { name: "모바일 하단 메뉴" }).waitFor();
await page.waitForTimeout(400);
const data = [];
let requests = 0;
const requestDetails = [];
page.on("request", (r) => {
  if (r.url().includes("_rsc=")) {
    requests++;
    const url = new URL(r.url());
    const h = r.headers();
    requestDetails.push({
      path: url.pathname,
      view: url.searchParams.get("view"),
      prefetch: !!(
        h["next-router-prefetch"] || h["next-router-segment-prefetch"]
      ),
    });
  }
});
for (let i = 0; i < 16; i++) {
  const target = ["recipes", "pantry", "saved", "home"][i % 4];
  const result = await page.evaluate(
    (target) =>
      new Promise((resolve) => {
        const href = target === "home" ? "/" : `/?view=${target}`;
        const a = [...document.querySelectorAll(".mobile-navigation a")].find(
          (a) => a.getAttribute("href") === href,
        );
        let active = null;
        const start = performance.now();
        a.click();
        const tick = () => {
          const url =
            (new URLSearchParams(location.search).get("view") || "home") ===
            target;
          if (
            url &&
            a.getAttribute("aria-current") === "page" &&
            active === null
          )
            active = performance.now() - start;
          const shown =
            target === "pantry"
              ? !!document.querySelector(".pantry-page")
              : target === "home"
                ? !!document.querySelector(".greeting")
                : target === "saved"
                  ? document
                      .querySelector("#recipe-heading")
                      ?.textContent.includes("저장한 레시피")
                  : !!document.querySelector("#recipes") &&
                    !document.querySelector(".greeting");
          if (url && active !== null && shown)
            return resolve({
              target,
              active,
              screen: performance.now() - start,
            });
          if (performance.now() - start > 5000)
            return resolve({ target, timeout: true });
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    target,
  );
  data.push(result);
  await page.waitForTimeout(50);
}
console.log(
  JSON.stringify({
    viewport: "390x844",
    samples: data,
    rscRequests: requests,
    requestDetails,
  }),
);
await browser.close();
