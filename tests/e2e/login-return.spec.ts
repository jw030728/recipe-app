import { expect, test, type Page } from "@playwright/test";
import { newDraft } from "../../src/features/my-recipes/domain";
test.skip(!process.env.HANKKI_AUTH_E2E, "isolated fixture required");
const origin = "http://127.0.0.1:3101";
async function submit(
  page: Page,
  email = "a@hankki.test",
  password = "Test-password-123",
) {
  await page.getByLabel("이메일", { exact: true }).fill(email);
  await page.getByLabel("비밀번호", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "이메일로 로그인", exact: true })
    .click();
}
async function login(page: Page) {
  await page.goto("/auth");
  await submit(page);
  await expect(page).toHaveURL(/\/$/);
  return (await (await page.request.get("/api/user-data")).json()).user.id;
}
async function create(page: Page, owner: string) {
  const document = newDraft();
  document.title = "복귀 확인 달걀";
  document.ingredients[0].name = "달걀";
  document.ingredients[0].quantity = "2";
  document.steps[0].description = "충분히 익힌다";
  const r = await page.request.post("/api/my-recipes", {
    headers: { Origin: origin },
    data: {
      action: "save",
      id: crypto.randomUUID(),
      expectedUserId: owner,
      revision: null,
      document,
    },
  });
  expect(r.status()).toBe(200);
  return (await r.json()).recipe;
}
test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:54329/__test/reset");
});
test("샘플 AI 로그인·실패 재시도 후 원래 상세와 인분 복귀", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("button", {
      name: "반숙 달걀 김치볶음밥 레시피 보기",
      exact: true,
    })
    .click();
  await page.getByLabel("재료 분량", { exact: true }).selectOption("4");
  await page.getByRole("button", { name: /AI 조리 도우미/ }).click();
  await page.getByRole("link", { name: "로그인하기", exact: true }).click();
  await expect(page).toHaveURL(/auth\?returnTo=/);
  const authUrl = page.url();
  await submit(page, "a@hankki.test", "Wrong-password-123");
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "이메일 또는 비밀번호를 확인해 주세요" }),
  ).toBeVisible();
  expect(page.url()).toBe(authUrl);
  await submit(page);
  await expect(
    page.getByRole("dialog", { name: "반숙 달걀 김치볶음밥", exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("재료 분량", { exact: true })).toHaveValue("4");
  await page.getByRole("button", { name: "레시피 닫기" }).click();
  await page
    .getByRole("button", {
      name: "반숙 달걀 김치볶음밥 레시피 보기",
      exact: true,
    })
    .click();
  await expect(page.getByLabel("재료 분량", { exact: true })).toHaveValue("1");
});
test("공유 URL·공개 저장 로그인 복귀와 비공개 변경 후 접근 차단", async ({
  page,
  browser,
}) => {
  const owner = await login(page);
  let row = await create(page, owner);
  const visible = await page.request.post("/api/my-recipes/visibility", {
    headers: { Origin: origin },
    data: {
      id: row.id,
      revision: row.revision,
      expectedUserId: owner,
      visibility: "public",
    },
  });
  expect(visible.status()).toBe(200);
  row = (await visible.json()).recipe;
  const context = await browser.newContext();
  try {
    const guest = await context.newPage();
    await guest.goto(`${origin}/recipes/community/${row.id}`);
    await guest.getByLabel("재료 분량", { exact: true }).selectOption("2");
    await guest
      .getByRole("button", { name: "＋ 내 레시피에 저장", exact: true })
      .click();
    await guest.getByRole("link", { name: "로그인하기", exact: true }).click();
    await submit(guest, "b@hankki.test");
    await expect(guest).toHaveURL(new RegExp(`/recipes/community/${row.id}`));
    await expect(
      guest.getByRole("dialog", { name: "복귀 확인 달걀", exact: true }),
    ).toBeVisible();
    await expect(guest.getByLabel("재료 분량", { exact: true })).toHaveValue(
      "2",
    );
    await guest
      .getByRole("button", { name: "＋ 내 레시피에 저장", exact: true })
      .click();
    await expect(
      guest.getByRole("button", { name: "✓ 저장됨 · 저장 해제", exact: true }),
    ).toBeVisible();
    const hidden = await page.request.post("/api/my-recipes/visibility", {
      headers: { Origin: origin },
      data: {
        id: row.id,
        revision: row.revision,
        expectedUserId: owner,
        visibility: "private",
      },
    });
    expect(hidden.status()).toBe(200);
    await guest.goto(
      `${origin}/auth?returnTo=${encodeURIComponent(`/recipes/community/${row.id}?servings=4`)}`,
    );
    await submit(guest, "b@hankki.test");
    await expect(
      guest.getByRole("dialog", { name: "복귀 확인 달걀", exact: true }),
    ).toHaveCount(0);
    await expect(
      guest.getByText(/공개되지 않았거나|찾을 수 없/).first(),
    ).toBeVisible();
  } finally {
    await context.close();
  }
});
test("외부 복귀 주소는 로그인 성공 후 홈으로 제한", async ({ page }) => {
  await page.goto("/auth?returnTo=https%3A%2F%2Fevil.test");
  await submit(page);
  await expect(page).toHaveURL(`${origin}/`);
});
test("개인 검색 결과·초기화·빈 목록·로딩 오류 재시도", async ({ page }) => {
  const owner = await login(page);
  await page.goto("/my-recipes");
  await expect(
    page.getByText("아직 작성한 레시피가 없어요.", { exact: true }),
  ).toBeVisible();
  await create(page, owner);
  await page.reload();
  await expect(
    page.getByRole("status").filter({ hasText: "검색 결과 1개 / 전체 1개" }),
  ).toBeVisible();
  await page.getByLabel("내 레시피 검색", { exact: true }).fill("없는검색어");
  await expect(
    page.getByRole("heading", { name: "검색 결과가 없습니다", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("검색어: “없는검색어”", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("아직 작성한 레시피가 없어요.", { exact: true }),
  ).toHaveCount(0);
  for (const width of [320, 375, 390, 768]) {
    await page.setViewportSize({ width, height: 667 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(
      page.getByRole("button", { name: "검색 초기화", exact: true }),
    ).toBeVisible();
  }
  await page.getByRole("button", { name: "검색 초기화", exact: true }).click();
  await expect(page.getByLabel("내 레시피 검색", { exact: true })).toHaveValue(
    "",
  );
  await expect(
    page.getByRole("heading", { name: "복귀 확인 달걀", exact: true }),
  ).toBeVisible();
  await page.route("**/api/my-recipes", async (route) => {
    await new Promise((r) => setTimeout(r, 300));
    await route.fulfill({ status: 503, json: { message: "테스트 연결 실패" } });
  });
  await page.reload();
  await expect(page.getByText("불러오는 중…", { exact: true })).toBeVisible();
  await expect(
    page
      .getByRole("alert")
      .filter({ hasText: "레시피 목록을 불러오지 못했어요" }),
  ).toContainText("레시피 목록을 불러오지 못했어요");
  await expect(
    page.getByText("아직 작성한 레시피가 없어요.", { exact: true }),
  ).toHaveCount(0);
  await page.unroute("**/api/my-recipes");
  await page.getByRole("button", { name: "다시 시도", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "복귀 확인 달걀", exact: true }),
  ).toBeVisible();
});
