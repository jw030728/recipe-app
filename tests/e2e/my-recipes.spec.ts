import { expect, test, type Page } from "@playwright/test";
import { newDraft } from "../../src/features/my-recipes/domain";
test.skip(!process.env.HANKKI_AUTH_E2E, "isolated Auth fixture required");
const origin = "http://127.0.0.1:3101";
async function login(page: Page, email = "a@hankki.test") {
  await page.goto("/auth");
  await page.getByLabel("이메일", { exact: true }).fill(email);
  await page.getByLabel("비밀번호", { exact: true }).fill("Test-password-123");
  await page
    .getByRole("button", { name: "이메일로 로그인", exact: true })
    .click();
  await expect(page).toHaveURL(/\/$/);
}
test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:54329/__test/reset");
});
async function next(page: Page) {
  await page.getByRole("button", { name: "다음", exact: true }).click();
}
async function step(page: Page, n: number) {
  await page
    .getByRole("navigation", { name: "레시피 작성 단계" })
    .getByRole("button", {
      name: `${n}. ${["기본 정보", "재료 입력", "조리 과정", "최종 확인"][n - 1]}`,
      exact: true,
    })
    .click();
}
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
  "base64",
);
async function choosePhoto(page: Page, name = "a.png") {
  await page
    .getByLabel("사진 선택")
    .setInputFiles({ name, mimeType: "image/png", buffer: png });
}
async function finish(page: Page) {
  await step(page, 4);
  await page.getByRole("button", { name: "비공개 저장", exact: true }).click();
}
test("4단계 작성·수정·인분·사진 등록 교체 삭제와 실패 복구", async ({
  page,
}) => {
  await login(page);
  await page.goto("/my-recipes");
  await page.getByRole("button", { name: "새 레시피 작성" }).click();
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await next(page);
  await expect(
    page.getByText("레시피 이름을 입력해 주세요.", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("레시피 이름 *", { exact: true }).fill("내 달걀 요리");
  await choosePhoto(page);
  await next(page);
  await next(page);
  await expect(
    page.getByText("식재료 이름을 입력해 주세요.", { exact: true }),
  ).toBeVisible();
  await page.locator("#recipe-ingredient-0").fill("계란");
  await page.getByRole("textbox", { name: "수량 *", exact: true }).fill("1.5");
  await page
    .getByRole("combobox", { name: "단위", exact: true })
    .selectOption("개");
  await page.getByRole("button", { name: "재료 추가", exact: true }).click();
  await page.locator("#recipe-ingredient-1").fill("소금");
  await page
    .getByRole("textbox", { name: "수량 *", exact: true })
    .last()
    .fill("약간");
  await page
    .getByRole("button", { name: "재료 위로", exact: true })
    .last()
    .click();
  await expect(page.locator("#recipe-ingredient-0")).toHaveValue("소금");
  await page
    .getByRole("button", { name: "재료 삭제", exact: true })
    .first()
    .click();
  await next(page);
  await next(page);
  await expect(
    page.getByText("이 단계의 조리 설명을 입력해 주세요.", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "조리 설명 *", exact: true })
    .fill("달걀을 고르게 익힌다");
  await page.getByRole("button", { name: "단계 추가", exact: true }).click();
  await page
    .getByRole("textbox", { name: "조리 설명 *", exact: true })
    .last()
    .fill("접시에 담는다");
  await page
    .getByRole("button", { name: "단계 위로", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("textbox", { name: "조리 설명 *", exact: true }).first(),
  ).toHaveValue("접시에 담는다");
  await page
    .getByRole("button", { name: "단계 아래로", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "단계 추가", exact: true }).click();
  await page
    .getByRole("button", { name: "단계 삭제", exact: true })
    .last()
    .click();
  await next(page);
  await expect(
    page.getByRole("region", { name: "레시피 최종 미리보기" }),
  ).toContainText("달걀을 고르게 익힌다");
  await expect(page.getByAltText("최종 대표 사진")).toBeVisible();
  await page.route("**/api/my-recipes/photo", async (route) => {
    await new Promise((r) => setTimeout(r, 300));
    await route.continue();
  });
  await page.getByRole("button", { name: "비공개 저장", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "저장 중…", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("region", { name: "레시피 최종 미리보기" }),
  ).toBeVisible();

  await expect(page.locator(".my-notice")).toContainText("레시피를 저장했어요");
  await expect(
    page.getByRole("button", { name: "새 레시피 작성" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "수정", exact: true }).click();
  await expect(page.getByLabel("레시피 이름 *", { exact: true })).toHaveValue(
    "내 달걀 요리",
  );
  await expect(page.getByAltText("대표 사진", { exact: true })).toBeVisible();
  await page.request.post("http://127.0.0.1:54329/__test/control", {
    data: { photoFailure: true },
  });
  await choosePhoto(page, "retry.png");
  await finish(page);
  await expect(page.locator(".my-notice")).toContainText(
    "레시피 본문은 저장했어요",
  );
  await expect(page.locator(".my-notice")).toContainText(
    "사진을 저장하지 못했어요",
  );
  await page.request.post("http://127.0.0.1:54329/__test/control", {
    data: { photoFailure: false },
  });
  await page.getByRole("button", { name: "비공개 저장", exact: true }).click();
  await expect(page.locator(".my-notice")).toContainText("사진도 반영했어요");
  await page.getByRole("button", { name: "수정", exact: true }).click();
  await choosePhoto(page, "replace.png");
  await finish(page);
  await expect(page.locator(".my-notice")).toContainText("사진도 반영했어요");
  await page.getByRole("button", { name: "수정", exact: true }).click();
  await page.getByRole("button", { name: "사진 삭제", exact: true }).click();
  await expect(page.getByAltText("대표 사진", { exact: true })).toHaveCount(0);
  await finish(page);
  await expect(page.locator(".my-notice")).toContainText("레시피를 저장했어요");
  await expect(
    page.getByRole("button", { name: "새 레시피 작성" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "상세 보기", exact: true }).click();
  await expect(
    page.getByRole("dialog").locator(".measurement-value"),
  ).toHaveText("1개 반");
  for (const width of [320, 360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page
        .locator(".recipe-dialog")
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await expect(
      page.getByRole("link", { name: "재료 보기", exact: true }),
    ).toBeVisible();
    if (width === 390)
      await page.screenshot({ path: "/tmp/pr23-private-390.png" });
  }
  await page.getByRole("combobox", { name: "재료 분량" }).selectOption("4");
  await expect(
    page.getByRole("dialog").locator(".measurement-value"),
  ).toHaveText("6개");
  await page.getByRole("button", { name: "레시피 닫기" }).click();
  await page.getByRole("button", { name: "수정", exact: true }).click();
  await expect(page.getByLabel("레시피 이름 *", { exact: true })).toHaveValue(
    "내 달걀 요리",
  );
  await page
    .getByLabel("레시피 이름 *", { exact: true })
    .fill("수정된 내 요리");
  await finish(page);
  await expect(page.locator(".my-notice")).toContainText("레시피를 저장했어요");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "수정된 내 요리" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "삭제", exact: true }).click();
  await page.getByRole("button", { name: "취소", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "수정된 내 요리" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "삭제", exact: true }).click();
  await page.getByRole("button", { name: "삭제 확인", exact: true }).click();
  await expect(page.getByText("아직 작성한 레시피가 없어요.")).toBeVisible();
});
test("비로그인·계정 A/B·잘못된 입력·동시 수정 차단", async ({
  page,
  browser,
}) => {
  expect((await page.request.get("/api/my-recipes")).status()).toBe(401);
  await login(page);
  const account = await (await page.request.get("/api/user-data")).json();
  const draft = newDraft();
  draft.title = "A 전용";
  draft.ingredients[0].name = "달걀";
  draft.ingredients[0].quantity = "2";
  draft.steps[0].description = "익힌다";
  const id = crypto.randomUUID();
  const write = (data: object) =>
    page.request.post("/api/my-recipes", {
      headers: { Origin: origin },
      data: { expectedUserId: account.user.id, id, ...data },
    });
  expect(
    (
      await write({
        action: "save",
        revision: null,
        document: { ...draft, title: "" },
      })
    ).status(),
  ).toBe(400);
  const created = await (
    await write({ action: "save", revision: null, document: draft })
  ).json();
  expect(created.recipe.revision).toBe(1);
  expect(
    (await write({ action: "save", revision: 1, document: draft })).status(),
  ).toBe(200);
  expect(
    (await write({ action: "save", revision: 1, document: draft })).status(),
  ).toBe(409);
  const context = await browser.newContext();
  const b = await context.newPage();
  try {
    await login(b, "b@hankki.test");
    const data = await (await b.request.get("/api/my-recipes")).json();
    expect(data.recipes).toEqual([]);
    const other = await (await b.request.get("/api/user-data")).json();
    expect(
      (
        await b.request.post("/api/my-recipes", {
          headers: { Origin: origin },
          data: {
            action: "delete",
            id,
            revision: 2,
            expectedUserId: other.user.id,
          },
        })
      ).status(),
    ).toBe(409);
    expect(
      (await b.request.get(`/api/my-recipes/photo?id=${id}`)).status(),
    ).toBe(404);
  } finally {
    await context.close();
  }
  await page.goto("/my-recipes");
  await expect(page.getByRole("heading", { name: "A 전용" })).toBeVisible();
});

test("동일 계정 다른 브라우저 동기화·검색과 미저장 경고", async ({
  page,
  browser,
}) => {
  await login(page);
  await page.goto("/my-recipes");
  await page.getByRole("button", { name: "새 레시피 작성" }).click();
  await page
    .getByRole("textbox", { name: "레시피 이름 *", exact: true })
    .fill("공유하지 않는 내 초안");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(
    page.getByRole("textbox", { name: "레시피 이름 *", exact: true }),
  ).toHaveValue("공유하지 않는 내 초안");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("button", { name: "← 목록으로" }).click();
  await expect(
    page.getByRole("textbox", { name: "레시피 이름 *", exact: true }),
  ).toHaveValue("공유하지 않는 내 초안");
  await next(page);
  await page.locator("#recipe-ingredient-0").fill("돈육");
  await page.getByRole("textbox", { name: "수량 *", exact: true }).fill("100");
  await next(page);
  await page
    .getByRole("textbox", { name: "조리 설명 *", exact: true })
    .fill("충분히 익힌다");
  await next(page);
  await page.getByRole("button", { name: "비공개 저장", exact: true }).click();
  await expect(page.locator(".my-notice")).toContainText("레시피를 저장했어요");
  const context = await browser.newContext();
  try {
    const second = await context.newPage();
    await login(second);
    await second.goto("/my-recipes");
    await expect(
      second.getByRole("heading", { name: "공유하지 않는 내 초안" }),
    ).toBeVisible();
    await second.getByLabel("내 레시피 검색").fill("돼지고기");
    await expect(
      second.getByRole("heading", { name: "공유하지 않는 내 초안" }),
    ).toBeVisible();
    await second.getByLabel("내 레시피 검색").fill("없는 요리");
    await expect(second.getByRole("button", { name: "상세 보기" })).toHaveCount(
      0,
    );
  } finally {
    await context.close();
  }
});

test("단계 이동·선택 옵션·컵 기준·저장 실패와 중복 제출·공개 수정 상태", async ({
  page,
}, testInfo) => {
  await login(page);
  await page.goto("/my-recipes");
  await page.getByRole("button", { name: "새 레시피 작성" }).click();
  const layout = async () => {
    for (const width of [320, 375, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  };
  await layout();
  await page
    .getByLabel("레시피 이름 *", { exact: true })
    .fill("컵으로 만든 요리");
  await page.getByLabel("요리 소개 (선택)").fill("단계 이동 중에도 소개 유지");
  await next(page);
  await layout();
  await page.locator("#recipe-ingredient-0").fill("우유");
  await page.getByRole("textbox", { name: "수량 *", exact: true }).fill("0");
  await next(page);
  await expect(
    page.getByRole("textbox", { name: "수량 *", exact: true }),
  ).toHaveAttribute("aria-invalid", "true");
  await page.getByRole("textbox", { name: "수량 *", exact: true }).fill("0.5");
  await page
    .getByRole("combobox", { name: "단위", exact: true })
    .selectOption("컵");
  await page
    .getByRole("combobox", { name: "컵 용량 기준" })
    .selectOption("236.5882");
  await page.getByText("손질 방법·선택 재료 (선택)", { exact: true }).click();
  await page.getByLabel("손질 방법 (선택)").fill("차갑게 준비");
  await page.getByLabel("선택 재료", { exact: true }).check();
  await next(page);
  await layout();
  await page.getByLabel("조리 설명 *", { exact: true }).fill("천천히 데운다");
  await page
    .getByText("시간·불 세기·완료 기준·주의사항 (선택)", { exact: true })
    .click();
  await page.getByLabel("단계 시간 (분, 선택)").fill("2");
  await page.getByLabel("불 세기 (선택)").selectOption("medium-low");
  await page.getByLabel("완료 기준 (선택)").fill("김이 오르면 완료");
  await page.getByLabel("주의사항 (선택)").fill("넘치지 않게 관찰");
  await next(page);
  await layout();
  await expect(
    page.getByRole("region", { name: "레시피 최종 미리보기" }),
  ).toContainText("차갑게 준비");
  await expect(
    page.getByRole("region", { name: "레시피 최종 미리보기" }),
  ).toContainText("½컵(약 118mL)");
  await page.setViewportSize({
    width: testInfo.project.name.startsWith("mobile") ? 375 : 1280,
    height: 900,
  });
  await page.screenshot({
    path: `/tmp/hankki-wizard-${testInfo.project.name}.png`,
    fullPage: true,
  });
  await step(page, 1);
  await expect(page.getByLabel("요리 소개 (선택)")).toHaveValue(
    "단계 이동 중에도 소개 유지",
  );
  await step(page, 4);
  let attempts = 0;
  await page.route("**/api/my-recipes", async (route) => {
    if (route.request().method() === "POST") {
      attempts++;
      await new Promise((r) => setTimeout(r, 250));
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          message: "테스트 연결 실패: 다시 시도해 주세요.",
        }),
      });
    } else await route.continue();
  });
  await page.getByRole("button", { name: "비공개 저장", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "저장 중…", exact: true }),
  ).toBeDisabled();
  await expect(page.locator(".my-notice")).toContainText("테스트 연결 실패");
  expect(attempts).toBe(1);
  await step(page, 1);
  await expect(page.getByLabel("레시피 이름 *", { exact: true })).toHaveValue(
    "컵으로 만든 요리",
  );
  await page.unroute("**/api/my-recipes");
  await finish(page);
  await expect(page.locator(".my-notice")).toContainText("레시피를 저장했어요");
  await expect(
    page.getByRole("button", { name: "새 레시피 작성" }),
  ).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "공개하기", exact: true }).click();
  await expect(
    page.getByText("공개 상태 · 공개", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "수정", exact: true }).click();
  await page
    .getByLabel("레시피 이름 *", { exact: true })
    .fill("공개 수정 유지");
  await step(page, 4);
  await expect(
    page.getByText("기존 공개 상태가 유지돼요. 수정한 내용도 공개돼요."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "변경사항 저장", exact: true })
    .click();
  await expect(page.locator(".my-notice")).toContainText("레시피를 저장했어요");
  await expect(
    page.getByRole("button", { name: "새 레시피 작성" }),
  ).toBeVisible();
  await expect(
    page.getByText("공개 상태 · 공개", { exact: true }),
  ).toBeVisible();
});

test("모바일 메뉴는 작성·수정 중 숨기고 목록에서 복원한다", async ({
  page,
}) => {
  await login(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/my-recipes");
  const nav = page.getByRole("navigation", {
    name: "모바일 하단 메뉴",
    exact: true,
  });
  await expect(nav).toBeVisible();
  await page
    .getByRole("button", { name: "새 레시피 작성", exact: true })
    .click();
  await expect(nav).not.toBeVisible();
  await page.getByRole("button", { name: "← 목록으로", exact: true }).click();
  await expect(nav).toBeVisible();
});

test("홈 탭 이력 뒤 작성 화면의 뒤로가기 취소와 초안 보호", async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, "navigation", {
      value: undefined,
      configurable: true,
    }),
  );
  await login(page);
  await page.goto("/my-recipes");
  await page.getByRole("link", { name: "← 레시피 탐색", exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  const nav = page.getByRole("navigation", { name: "모바일 하단 메뉴" });
  await nav.getByRole("link", { name: "레시피", exact: true }).click();
  await nav.getByRole("link", { name: "보관함", exact: true }).click();
  await page
    .getByRole("navigation", { name: "보관함 메뉴" })
    .getByRole("link", { name: /내가 작성한 레시피/ })
    .click();
  await page
    .getByRole("button", { name: "새 레시피 작성", exact: true })
    .click();
  await page
    .getByLabel("레시피 이름 *", { exact: true })
    .fill("탭 이동 후 초안");
  const cancelled = page.waitForEvent("dialog");
  page.once("dialog", (d) => d.dismiss());
  await page.evaluate(() => history.back());
  await cancelled;
  await expect(page).toHaveURL(/my-recipes/);
  await expect(page.getByLabel("레시피 이름 *", { exact: true })).toHaveValue(
    "탭 이동 후 초안",
  );
});

test("URL 가져오기 미리보기·편집·초안 복구·실패 재시도·비공개 저장·원문과 인분 보존", async ({
  page,
  browser,
}) => {
  // External HTTP is mocked here; real parser + editor/save/auth fixture are used.
  const { extractRecipe } =
    await import("../../src/features/recipe-import/extract");
  const url = "https://example.com/egg";
  const result = extractRecipe(
    `<script type="application/ld+json">${JSON.stringify({
      "@type": "Recipe",
      name: "가져온 계란 요리",
      recipeYield: "3 servings",
      author: { name: "원작자" },
      recipeIngredient: ["계란 3개"],
      recipeInstructions: [{ "@type": "HowToStep", text: "달걀을 익혀요." }],
    })}</script>`,
    url,
  );
  await login(page);
  const user = (await (await page.request.get("/api/user-data")).json()).user;
  expect(
    (
      await page.request.post("/api/recipe-import", {
        headers: { Origin: origin },
        data: { url: "http://127.0.0.1", expectedUserId: user.id },
      })
    ).status(),
  ).toBe(400);
  let attempts = 0;
  await page.route("**/api/recipe-import", async (route) => {
    attempts++;
    await route.fulfill({
      status: attempts === 1 ? 422 : 200,
      json: attempts === 1 ? { message: "테스트 가져오기 실패" } : result,
    });
  });
  await page.goto("/my-recipes");
  await page
    .getByRole("button", { name: "링크로 레시피 가져오기", exact: true })
    .click();
  await page.getByLabel("레시피 URL", { exact: true }).fill(url);
  await page.getByRole("button", { name: "가져오기", exact: true }).click();
  await expect(page.locator(".recipe-import").getByRole("alert")).toContainText(
    "테스트 가져오기 실패",
  );
  await page.getByRole("button", { name: "가져오기", exact: true }).click();
  const preview = page.getByRole("region", { name: "가져온 레시피 미리보기" });
  await expect(preview).toContainText("3인분");
  await expect(preview).toContainText("계란 3개 → 달걀 / 3 개");
  for (const width of [320, 360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    if (width === 390)
      await page.screenshot({
        path: "/tmp/pr28-import-preview-390.png",
        fullPage: true,
      });
  }
  const before = await (await page.request.get("/api/my-recipes")).json();
  expect(before.recipes).toHaveLength(0); // Preview must not save anything.
  await page
    .getByRole("button", { name: "확인하고 편집하기", exact: true })
    .click();
  await expect(
    page.getByRole("combobox", { name: "기준 인분 *", exact: true }),
  ).toHaveValue("3");
  await expect(
    page.getByRole("status").filter({ hasText: "이 기기에 임시 저장했어요" }),
  ).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.reload();
  await page
    .getByRole("button", { name: "새 레시피 작성", exact: true })
    .click();
  await page.getByRole("button", { name: "이어서 작성", exact: true }).click();
  await expect(page.getByLabel("레시피 이름 *", { exact: true })).toHaveValue(
    "가져온 계란 요리",
  );
  await page
    .getByLabel("레시피 이름 *", { exact: true })
    .fill("수정한 가져온 요리");
  await expect(page.getByLabel("원본 URL", { exact: true })).toHaveValue(url);
  await next(page);
  await expect(
    page.getByText("요리 종류를 선택해 주세요.", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("combobox", { name: "요리 종류 *", exact: true })
    .selectOption("한식");
  await page
    .getByRole("combobox", { name: "난이도 *", exact: true })
    .selectOption("초보");
  await page.route("**/api/my-recipes", async (route) => {
    if (route.request().method() === "POST")
      await route.fulfill({
        status: 503,
        json: { message: "저장 실패 테스트" },
      });
    else await route.continue();
  });
  await finish(page);
  await expect(page.locator(".my-notice")).toContainText("저장 실패 테스트");
  await step(page, 1);
  await expect(page.getByLabel("레시피 이름 *", { exact: true })).toHaveValue(
    "수정한 가져온 요리",
  );
  await page.unroute("**/api/my-recipes");
  await finish(page);
  await expect(page.locator(".my-notice")).toContainText("레시피를 저장했어요");
  const { recipes } = await (await page.request.get("/api/my-recipes")).json();
  expect(recipes).toHaveLength(1);
  expect(recipes[0].document.source.url).toBe(url);
  expect(recipes[0].document.base_servings).toBe(3);
  expect(
    (
      await page.request.post("/api/my-recipes/visibility", {
        headers: { Origin: origin },
        data: {
          expectedUserId: user.id,
          id: recipes[0].id,
          revision: recipes[0].revision,
          visibility: "public",
        },
      })
    ).status(),
  ).toBe(403);
  await expect(
    page.getByRole("button", {
      name: "가져온 레시피 · 비공개 전용",
      exact: true,
    }),
  ).toBeDisabled();
  await page.reload();
  await page.getByRole("button", { name: "상세 보기", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("link", { name: "원본 레시피 열기" }),
  ).toHaveAttribute("href", url);
  for (const n of [1, 2, 4]) {
    await dialog
      .getByRole("combobox", { name: "재료 분량" })
      .selectOption(String(n));
    await expect(dialog.locator(".measurement-value")).toHaveText(`${n}개`);
  }
  await page.getByRole("button", { name: "레시피 닫기" }).click();
  await page
    .getByRole("button", { name: "링크로 레시피 가져오기", exact: true })
    .click();
  await page.getByLabel("레시피 URL", { exact: true }).fill(url);
  await expect(
    page.getByRole("status").filter({ hasText: "같은 출처 URL" }),
  ).toBeVisible();
  const other = await browser.newContext();
  try {
    const b = await other.newPage();
    await login(b, "b@hankki.test");
    expect(
      (await (await b.request.get(`${origin}/api/my-recipes`)).json()).recipes,
    ).toHaveLength(0);
  } finally {
    await other.close();
  }
});
