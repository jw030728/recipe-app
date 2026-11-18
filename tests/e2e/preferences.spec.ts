import { navigateSection } from "./navigation";
import { expect, test, type Page } from "@playwright/test";

test.skip(
  !process.env.HANKKI_AUTH_E2E,
  "Use the isolated SDK/HTTP fixture via npm run test:auth:e2e.",
);
const fixture = "http://127.0.0.1:54329";
const origin = "http://127.0.0.1:3101";
const consentLabel = "알레르기 정보의 저장과 안내된 사용 범위에 동의해요.";
const emptyPreferences = {
  schemaVersion: 1,
  cuisines: [],
  skill: null,
  foods: [],
  avoidedIngredients: [],
  allergies: [],
  allergyConsent: false,
  onboardingStatus: "incomplete",
};
async function login(page: Page, email = "a@hankki.test") {
  await page.goto("/auth");
  await page.getByLabel("이메일", { exact: true }).fill(email);
  await page.getByLabel("비밀번호", { exact: true }).fill("Test-password-123");
  await page
    .getByRole("button", { name: "이메일로 로그인", exact: true })
    .click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByText("샘플 레시피 · 내 계정에 저장돼요"),
  ).toBeVisible();
}
async function accountData(page: Page) {
  const response = await page.request.get("/api/user-data");
  expect(response.status()).toBe(200);
  return response.json();
}
async function saveAction(page: Page, action: object) {
  const current = await accountData(page);
  return page.request.post("/api/user-data", {
    headers: { Origin: origin },
    data: { ...action, expectedUserId: current.user.id },
  });
}
async function next(page: Page, count = 1) {
  for (let i = 0; i < count; i++)
    await page.getByRole("button", { name: "다음", exact: true }).click();
}
async function openEdit(page: Page) {
  await page.goto("/account/preferences");
  await expect(
    page.getByRole("heading", { name: "선호 국가별 요리", exact: true }),
  ).toBeVisible();
}
test.beforeEach(async ({ request }) => {
  await request.post(`${fixture}/__test/reset`);
});

test("신규 가입자 첫 설정 안내·건너뛰기 저장·다음 로그인에서 반복하지 않음", async ({
  page,
}) => {
  await page.goto("/auth");
  await page.getByRole("button", { name: "회원가입", exact: true }).click();
  await page.getByLabel("이메일", { exact: true }).fill("new@hankki.test");
  await page.getByLabel("비밀번호", { exact: true }).fill("Test-password-123");
  await page
    .getByLabel("비밀번호 확인", { exact: true })
    .fill("Test-password-123");
  await page
    .getByRole("button", { name: "인증 메일 받고 가입", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("이메일의 인증 링크");
  await page.goto("/auth/confirm?token_hash=signup-new&type=signup");
  await expect(page).toHaveURL(/\/account$/);
  await page.goto("/");
  await page
    .getByRole("link", { name: "취향 설정 시작하기", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "선호 국가별 요리", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "건너뛰기", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("link", { name: "취향 설정 시작하기", exact: true }),
  ).toHaveCount(0);
  expect((await accountData(page)).preferences.onboardingStatus).toBe(
    "skipped",
  );
  await page.goto("/account");
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await expect(
    page.getByRole("banner").getByRole("link", { name: "로그인", exact: true }),
  ).toBeVisible();
  await login(page, "new@hankki.test");
  await expect(
    page.getByRole("link", { name: "취향 설정 시작하기", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "내 계정", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "개인 맞춤 설정", exact: true }),
  ).toBeVisible();
});

test("기존 미완료 사용자 5단계 선택·동의·표준 명칭·다른 브라우저 동기화", async ({
  page,
  browser,
}) => {
  await login(page);
  expect((await accountData(page)).preferences).toBeNull();
  await page
    .getByRole("link", { name: "취향 설정 시작하기", exact: true })
    .click();
  for (const width of [320, 375, 430, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.getByRole("button", { name: "한식", exact: true }).click();
  await page.getByRole("button", { name: "일식", exact: true }).click();
  await next(page);
  await page.getByRole("button", { name: "초보", exact: true }).click();
  await page.getByRole("button", { name: "이전", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "한식", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await next(page, 2);
  await page.getByRole("button", { name: "면 요리", exact: true }).click();
  await next(page);
  await page.getByLabel("기피 재료 검색", { exact: true }).fill("계란");
  await page.getByRole("button", { name: "달걀", exact: true }).click();
  await next(page);
  await expect(
    page.getByRole("heading", { name: "알레르기 정보", exact: true }),
  ).toBeVisible();
  await page.getByLabel("알레르기 재료 검색", { exact: true }).fill("우유");
  await page.getByRole("button", { name: "우유", exact: true }).click();
  await page.getByRole("button", { name: "설정 완료", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("동의");
  await page.getByRole("checkbox", { name: consentLabel, exact: true }).check();
  await page.getByRole("button", { name: "설정 완료", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("link", { name: "취향 설정 시작하기", exact: true }),
  ).toHaveCount(0);
  const prefs = (await accountData(page)).preferences;
  expect(prefs).toMatchObject({
    schemaVersion: 1,
    cuisines: ["korean", "japanese"],
    skill: "beginner",
    foods: ["noodles"],
    avoidedIngredients: ["달걀"],
    allergies: ["우유"],
    allergyConsent: true,
    onboardingStatus: "completed",
    allergyNoticeVersion: 1,
  });
  expect(prefs.completedAt).toBeTruthy();
  expect(prefs.allergyConsentAt).toBeTruthy();
  expect(JSON.stringify(prefs)).not.toMatch(/household|servings/i);
  await page.reload();
  await expect(
    page.getByRole("link", { name: "취향 설정 시작하기", exact: true }),
  ).toHaveCount(0);
  const other = await browser.newContext({ baseURL: origin });
  try {
    const second = await other.newPage();
    await login(second);
    expect((await accountData(second)).preferences).toEqual(prefs);
    await openEdit(second);
    await expect(
      second.getByRole("button", { name: "한식", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  } finally {
    await other.close();
  }
});

test("저장된 알레르기 수정·삭제와 모든 설정 삭제가 기존 자료를 보존한다", async ({
  page,
}) => {
  await login(page);
  expect(
    (
      await saveAction(page, {
        action: "save-preferences",
        preferences: {
          ...emptyPreferences,
          cuisines: ["korean"],
          allergies: ["계란"],
          allergyConsent: true,
          onboardingStatus: "completed",
        },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await saveAction(page, { action: "add-ingredient", name: "토마토" })
    ).status(),
  ).toBe(200);
  expect(
    (
      await saveAction(page, { action: "save-recipe", recipeId: "egg-toast" })
    ).status(),
  ).toBe(200);
  await openEdit(page);
  await next(page, 4);
  await page
    .getByRole("button", { name: "알레르기 정보 지우기", exact: true })
    .click();
  await expect(
    page.getByRole("checkbox", { name: consentLabel, exact: true }),
  ).not.toBeChecked();
  await page.getByRole("button", { name: "설정 저장", exact: true }).click();
  await expect
    .poll(async () => (await accountData(page)).preferences.allergies)
    .toEqual([]);
  const prefs = (await accountData(page)).preferences;
  expect(prefs.allergyConsent).toBe(false);
  expect(prefs.allergyConsentAt).toBeNull();
  expect(prefs.allergyNoticeVersion).toBeNull();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "선호 국가별 요리", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("checkbox", {
      name: "모든 개인 맞춤 설정을 삭제하는 데 동의해요.",
      exact: true,
    })
    .check();
  await page
    .getByRole("button", { name: "모든 개인 맞춤 설정 삭제", exact: true })
    .click();
  await expect
    .poll(async () => (await accountData(page)).preferences)
    .toBeNull();
  const data = await accountData(page);
  expect(data.pantry).toContain("토마토");
  expect(data.saved).toContain("egg-toast");
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: "취향 설정 시작하기", exact: true }),
  ).toBeVisible();
});

test("미완료 설정 재안내와 계정 A/B 분리·탭 전환 시 민감한 초안 제거", async ({
  page,
  context,
}) => {
  await login(page);
  expect(
    (
      await saveAction(page, {
        action: "save-preferences",
        preferences: {
          ...emptyPreferences,
          cuisines: ["korean"],
          allergies: ["우유"],
          allergyConsent: true,
        },
      })
    ).status(),
  ).toBe(200);
  await page.reload();
  await expect(
    page.getByRole("link", { name: "취향 설정 시작하기", exact: true }),
  ).toBeVisible();
  await openEdit(page);
  await next(page, 4);
  await page
    .getByLabel("알레르기 재료 검색", { exact: true })
    .fill("A의민감한초안");
  const other = await context.newPage();
  await login(other, "b@hankki.test");
  expect((await accountData(other)).preferences).toBeNull();
  await page.bringToFront();
  await expect
    .poll(async () => (await accountData(page)).user.email)
    .toBe("b@hankki.test");
  await expect(
    page.getByRole("heading", { name: "선호 국가별 요리", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "한식", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  await next(page, 4);
  await expect(
    page.getByLabel("알레르기 재료 검색", { exact: true }),
  ).toHaveValue("");
  await expect(
    page.getByRole("checkbox", { name: consentLabel, exact: true }),
  ).not.toBeChecked();
  expect((await accountData(page)).preferences).toBeNull();
  await other.close();
});

test("개인 설정 테이블 미적용·비로그인 상태에서도 기존 검색과 냉장고를 유지한다", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await page
    .getByRole("searchbox", { name: "레시피 또는 재료 검색" })
    .fill("토마토");
  await expect(page.getByRole("article")).toHaveCount(2);
  expect((await page.request.get("/api/user-data")).status()).toBe(401);
  await request.post(`${fixture}/__test/control`, {
    data: { schemaMissingPreferences: true },
  });
  await login(page);
  const data = await accountData(page);
  expect(data.preferencesAvailable).toBe(false);
  expect(data.preferences).toBeNull();
  await expect(
    page.getByRole("link", { name: "취향 설정 시작하기", exact: true }),
  ).toHaveCount(0);
  await navigateSection(page, "pantry");
  await page.getByRole("combobox", { name: "재료 추가" }).fill("토마토");
  await page.getByRole("button", { name: "추가", exact: true }).click();
  await expect(page.getByRole("button", { name: "토마토 삭제" })).toBeVisible();
  await page.goto("/account/preferences");
  await expect(page.getByRole("main")).toContainText(/저장소|마이그레이션/);
  await expect(
    page.getByRole("button", { name: "설정 완료", exact: true }),
  ).toHaveCount(0);
});

test("상단 표시 이름은 변경 즉시 반영되고 계정 전환·실패 시 내 계정으로 대체한다", async ({
  page,
  request,
}) => {
  await login(page);
  const nav = page
    .getByRole("banner")
    .getByRole("link", { name: "내 계정", exact: true });
  await expect(nav).toHaveText("내 계정");
  await nav.click();
  await page.getByLabel("표시 이름").fill("juwon");
  await page.getByRole("button", { name: "프로필 저장", exact: true }).click();
  await expect
    .poll(async () => (await accountData(page)).profile.displayName)
    .toBe("juwon");
  await page.getByRole("link", { name: "← 한끼로 돌아가기" }).click();
  await expect(nav).toHaveText("juwon");
  await page.reload();
  await expect(nav).toHaveText("juwon");
  const longName = "한끼요리사".repeat(8);
  await nav.click();
  await page.getByLabel("표시 이름").fill(longName);
  await page.getByRole("button", { name: "프로필 저장", exact: true }).click();
  await expect
    .poll(async () => (await accountData(page)).profile.displayName)
    .toBe(longName);
  await page.getByRole("link", { name: "← 한끼로 돌아가기" }).click();
  await expect(nav).toHaveText(longName);
  for (const width of [320, 375, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await login(page, "b@hankki.test");
  await expect(nav).toHaveText("내 계정");
  await expect(page.getByRole("banner")).not.toContainText("juwon");
  await expect(page.getByRole("banner")).not.toContainText(longName);
  await request.post(`${fixture}/__test/control`, {
    data: { schemaMissing: true },
  });
  await page.reload();
  await expect(nav).toHaveText("내 계정");
  await expect(page.getByRole("banner")).not.toContainText("juwon");
});
