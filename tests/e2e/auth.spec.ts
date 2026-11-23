import { navigateSection } from "./navigation";
import { expect, test, type Page } from "@playwright/test";

test.skip(
  !process.env.HANKKI_AUTH_E2E,
  "Run npm run test:auth:e2e for the isolated SDK/cookie HTTP fixture.",
);
const fixture = "http://127.0.0.1:54329";
async function login(
  page: Page,
  email = "a@hankki.test",
  password = "Test-password-123",
) {
  await page.goto("/auth");
  await page.getByLabel("이메일", { exact: true }).fill(email);
  await page.getByLabel("비밀번호", { exact: true }).fill(password);
  await page
    .getByRole("button", { name: "이메일로 로그인", exact: true })
    .click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByText("샘플 레시피 · 내 계정에 저장돼요"),
  ).toBeVisible();
}
async function add(page: Page, name: string) {
  await navigateSection(page, "pantry");
  await page.getByRole("combobox", { name: "재료 추가" }).fill(name);
  await page.getByRole("button", { name: "추가", exact: true }).click();
}
test.beforeEach(async ({ request }) => {
  await request.post(`${fixture}/__test/reset`);
});

test("로그인·프로필·냉장고·저장·새로고침·로그아웃과 다른 계정 격리", async ({
  page,
}) => {
  await login(page);
  await add(page, "계란");
  await expect(page.getByRole("button", { name: "달걀 삭제" })).toBeVisible();
  await add(page, "달걀");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "이미 냉장고",
  );
  await add(page, "İ식재료");
  await expect(
    page.getByRole("button", { name: "İ식재료 삭제" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "İ식재료 삭제" }).click();
  await expect(page.getByRole("button", { name: "İ식재료 삭제" })).toHaveCount(
    0,
  );
  await navigateSection(page, "home");
  await page
    .getByRole("button", { name: "반숙 달걀 김치볶음밥 저장", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "반숙 달걀 김치볶음밥 저장 해제",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await navigateSection(page, "saved");
  await expect(page.getByRole("article")).toHaveCount(1);
  await page.getByRole("link", { name: "내 계정", exact: true }).click();
  await page.getByLabel("표시 이름").fill("나의 주방");
  await page.getByRole("button", { name: "프로필 저장", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "프로필을 저장했어요" }),
  ).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("표시 이름")).toHaveValue("나의 주방");
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await expect(
    page.getByRole("banner").getByRole("link", { name: "로그인", exact: true }),
  ).toBeVisible();
  await login(page, "b@hankki.test");
  await navigateSection(page, "pantry");
  await expect(page.getByRole("button", { name: "달걀 삭제" })).toHaveCount(0);
  await navigateSection(page, "saved");
  await expect(page.getByRole("article")).toHaveCount(0);
  await page.getByRole("link", { name: "내 계정", exact: true }).click();
  await expect(page.getByLabel("표시 이름")).toHaveValue("");
});

test("회원가입 확인·인증 메일 재요청·이메일 토큰 확인과 쿠키 세션", async ({
  page,
  context,
}) => {
  await page.goto("/auth");
  await page.getByRole("button", { name: "회원가입", exact: true }).click();
  await page.getByLabel("이메일", { exact: true }).fill("new@hankki.test");
  await page.getByLabel("비밀번호", { exact: true }).fill("Test-password-123");
  await page
    .getByLabel("비밀번호 확인", { exact: true })
    .fill("different-password");
  await page.getByRole("button", { name: "인증 메일 받고 가입" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "일치하지",
  );
  await page
    .getByLabel("비밀번호 확인", { exact: true })
    .fill("Test-password-123");
  await page.getByRole("button", { name: "인증 메일 받고 가입" }).click();
  await expect(page.getByRole("status")).toContainText("이메일의 인증 링크");
  await page.getByRole("button", { name: "가입 인증 메일 다시 받기" }).click();
  await expect(page.getByRole("status")).toContainText("이메일을 보냈어요");
  await page.goto("/auth/confirm?token_hash=signup-new&type=signup");
  await expect(page).toHaveURL(/\/account$/);
  await expect(
    page.getByText("new@hankki.test", { exact: true }),
  ).toBeVisible();
  const cookies = (await context.cookies()).filter((cookie) =>
    cookie.name.includes("auth-token"),
  );
  expect(cookies.length).toBeGreaterThan(0);
  for (const cookie of cookies) {
    expect(cookie.path).toBe("/");
    expect(cookie.sameSite).toBe("Lax");
  }
  const response = await page.request.get("/api/user-data");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
});

test("비밀번호 재설정 이메일→PKCE 서버 콜백→새 비밀번호로 로그인", async ({
  page,
}) => {
  await page.goto("/auth");
  await page
    .getByRole("button", { name: "비밀번호 재설정", exact: true })
    .click();
  await page.getByLabel("이메일", { exact: true }).fill("a@hankki.test");
  await page.getByRole("button", { name: "재설정 메일 받기" }).click();
  await expect(page.getByRole("status")).toContainText("재설정 링크");
  await page.goto(
    "/auth/callback?code=valid-code&next=%2Fauth%2Fupdate-password",
  );
  await expect(page).toHaveURL(/\/auth\/update-password$/);
  await page
    .getByLabel("새 비밀번호", { exact: true })
    .fill("Changed-password-456");
  await page
    .getByLabel("비밀번호 확인", { exact: true })
    .fill("Changed-password-456");
  await page
    .getByRole("button", { name: "비밀번호 변경", exact: true })
    .click();
  await expect(
    page.getByRole("status").filter({ hasText: "비밀번호를 변경했어요" }),
  ).toBeVisible();
  await page.goto("/account");
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await expect(
    page.getByRole("banner").getByRole("link", { name: "로그인", exact: true }),
  ).toBeVisible();
  await login(page, "a@hankki.test", "Changed-password-456");
});

test("실패·미인증 이메일·만료 링크와 모바일 인증 화면", async ({ page }) => {
  await page.goto("/auth");
  for (const width of [320, 375, 430, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.getByLabel("이메일", { exact: true }).fill("a@hankki.test");
  await page.getByLabel("비밀번호", { exact: true }).fill("wrong-password");
  await page
    .getByRole("button", { name: "이메일로 로그인", exact: true })
    .click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "이메일 또는 비밀번호",
  );
  await page
    .getByLabel("이메일", { exact: true })
    .fill("unconfirmed@hankki.test");
  await page.getByLabel("비밀번호", { exact: true }).fill("Test-password-123");
  await page
    .getByRole("button", { name: "이메일로 로그인", exact: true })
    .click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "이메일 인증 후",
  );
  await page.goto("/auth/confirm?token_hash=expired&type=recovery");
  await expect(page).toHaveURL(/\/auth\?error=callback$/);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "인증 링크가 만료",
  );
  await page.goto("/auth/update-password");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "유효한 인증 세션",
  );
  await expect(page.getByLabel("새 비밀번호", { exact: true })).toHaveCount(0);
});

test("가져오기는 명시적 동의·원본 보존·중복 방지·다른 계정 차단", async ({
  page,
}) => {
  await page.goto("/auth");
  const original = {
    pantry: JSON.stringify(["계란", "달걀", "돈육", "내재료"]),
    saved: JSON.stringify(["egg-toast", "old-recipe-id", "egg-toast"]),
  };
  await page.evaluate((values) => {
    localStorage.setItem("hankki:pantry:v1", values.pantry);
    localStorage.setItem("hankki:saved:v1", values.saved);
  }, original);
  // Stay on Auth so the guest pantry normalizer does not modify the test source.
  await page.getByLabel("이메일", { exact: true }).fill("a@hankki.test");
  await page.getByLabel("비밀번호", { exact: true }).fill("Test-password-123");
  await page
    .getByRole("button", { name: "이메일로 로그인", exact: true })
    .click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByText("샘플 레시피 · 내 계정에 저장돼요"),
  ).toBeVisible();
  await navigateSection(page, "pantry");
  await expect(page.getByRole("button", { name: "달걀 삭제" })).toHaveCount(0);
  await page.getByRole("link", { name: "내 계정", exact: true }).click();
  const button = page.getByRole("button", {
    name: "내 계정으로 가져오기",
    exact: true,
  });
  await expect(button).toBeDisabled();
  await page.getByRole("checkbox").check();
  await button.click();
  await expect(
    page.getByText("이 자료는 이미 가져왔어요.", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => ({
      pantry: localStorage.getItem("hankki:pantry:v1"),
      saved: localStorage.getItem("hankki:saved:v1"),
    })),
  ).toEqual(original);
  await page.reload();
  await expect(
    page.getByText("이 자료는 이미 가져왔어요.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "← 한끼로 돌아가기" }).click();
  await navigateSection(page, "pantry");
  await expect(page.getByRole("button", { name: "달걀 삭제" })).toHaveCount(1);
  await expect(page.getByRole("button", { name: "돼지고기 삭제" })).toHaveCount(
    1,
  );
  await page.getByRole("link", { name: "내 계정", exact: true }).click();
  await page.getByRole("button", { name: "로그아웃", exact: true }).click();
  await expect(
    page.getByRole("banner").getByRole("link", { name: "로그인", exact: true }),
  ).toBeVisible();
  await login(page, "b@hankki.test");
  await page.getByRole("link", { name: "내 계정", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "다른 계정",
  );
  await expect(
    page.getByRole("button", { name: "내 계정으로 가져오기", exact: true }),
  ).toHaveCount(0);
});

test("DB 실패 후 가져오기 재시도와 원본 유지", async ({ page, request }) => {
  await login(page);
  await page.evaluate(() => {
    localStorage.setItem("hankki:pantry:v1", JSON.stringify(["계란"]));
  });
  await page.getByRole("link", { name: "내 계정", exact: true }).click();
  await page.getByRole("checkbox").check();
  await request.post(`${fixture}/__test/control`, {
    data: { schemaMissing: true },
  });
  await page
    .getByRole("button", { name: "내 계정으로 가져오기", exact: true })
    .click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "SQL 마이그레이션",
  );
  expect(
    await page.evaluate(() => localStorage.getItem("hankki:pantry:v1")),
  ).toBe(JSON.stringify(["계란"]));
  await request.post(`${fixture}/__test/control`, {
    data: { schemaMissing: false },
  });
  await page
    .getByRole("button", { name: "내 계정으로 가져오기", exact: true })
    .click();
  await expect(
    page.getByText("이 자료는 이미 가져왔어요.", { exact: true }),
  ).toBeVisible();
});

test("세션 무효화 후 비공개 데이터 제거·API 접근 차단", async ({
  page,
  request,
}) => {
  await login(page);
  await add(page, "단독재료");
  await expect(
    page.getByRole("button", { name: "단독재료 삭제" }),
  ).toBeVisible();
  await request.post(`${fixture}/__test/control`, { data: { expired: true } });
  await page.reload();
  await expect(
    page.getByRole("banner").getByRole("link", { name: "로그인", exact: true }),
  ).toBeVisible();
  await navigateSection(page, "pantry");
  await expect(page.getByRole("button", { name: "단독재료 삭제" })).toHaveCount(
    0,
  );
  const response = await page.request.get("/api/user-data");
  expect(response.status()).toBe(401);
});

test("만료된 쿠키의 서버 갱신과 응답 쿠키 전달", async ({ page, context }) => {
  await login(page);
  const cookies = (await context.cookies())
    .filter((cookie) => cookie.name.includes("auth-token"))
    .sort((a, b) => a.name.localeCompare(b.name));
  const combined = cookies.map((cookie) => cookie.value).join("");
  const session = JSON.parse(
    Buffer.from(combined.replace(/^base64-/, ""), "base64url").toString("utf8"),
  );
  session.expires_at = Math.floor(Date.now() / 1000) - 60;
  const expired = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
  await context.clearCookies({ name: /auth-token/ });
  await context.addCookies([
    {
      name: cookies[0].name.replace(/\.\d+$/, ""),
      value: expired,
      url: "http://127.0.0.1:3101",
      sameSite: "Lax",
    },
  ]);
  const response = await page.request.get("/api/user-data");
  expect(response.status()).toBe(200);
  expect(response.headers()["cache-control"]).toContain("no-store");
  const updated = (await context.cookies())
    .filter((cookie) => cookie.name.includes("auth-token"))
    .sort((a, b) => a.name.localeCompare(b.name));
  const fresh = JSON.parse(
    Buffer.from(
      updated
        .map((cookie) => cookie.value)
        .join("")
        .replace(/^base64-/, ""),
      "base64url",
    ).toString("utf8"),
  );
  expect(fresh.expires_at).toBeGreaterThan(Math.floor(Date.now() / 1000));
});

test("인증 요청 중 중복 제출 차단과 로딩 표시", async ({ page }) => {
  await page.goto("/auth");
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/auth/v1/token?grant_type=password", async (route) => {
    await gate;
    await route.continue();
  });
  await page.getByLabel("이메일", { exact: true }).fill("a@hankki.test");
  await page.getByLabel("비밀번호", { exact: true }).fill("wrong-password");
  await page
    .getByRole("button", { name: "이메일로 로그인", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "처리 중…", exact: true }),
  ).toBeDisabled();
  release();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "이메일 또는 비밀번호",
  );
  await expect(
    page.getByRole("button", { name: "이메일로 로그인", exact: true }),
  ).toBeEnabled();
});

test("다른 탭에서 계정이 바뀌면 이전 냉장고와 입력 초안을 비운다", async ({
  page,
  context,
}) => {
  await login(page);
  await add(page, "A전용재료");
  await expect(
    page.getByRole("button", { name: "A전용재료 삭제" }),
  ).toBeVisible();
  await page.getByRole("combobox", { name: "재료 추가" }).fill("A의미등록초안");
  const other = await context.newPage();
  await login(other, "b@hankki.test");
  await page.bringToFront();
  await expect
    .poll(async () => {
      const response = await page.request.get("/api/user-data");
      return (await response.json()).user?.email;
    })
    .toBe("b@hankki.test");
  await expect(
    page.getByText("샘플 레시피 · 내 계정에 저장돼요"),
  ).toBeVisible();
  await navigateSection(page, "pantry");
  await expect(
    page.getByRole("button", { name: "A전용재료 삭제" }),
  ).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "재료 추가" })).toHaveValue(
    "",
  );
  await other.close();
});

test("같은 계정의 포커스 재검증 후에도 열어 둔 조리 화면을 유지한다", async ({
  page,
}) => {
  await login(page);
  await page
    .getByRole("button", { name: "마늘 오일 파스타 레시피 보기", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(
    page.getByText("샘플 레시피 · 내 계정에 저장돼요"),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(
    page
      .getByRole("dialog")
      .getByRole("heading", { name: "마늘 오일 파스타", exact: true }),
  ).toBeVisible();
});

test("계정 카드 메뉴와 프로필·백업·페이지 이동 및 공개 탐색 버튼", async ({
  page,
}) => {
  await login(page);
  const explore = page.getByRole("link", { name: "공개 레시피 둘러보기" });
  await expect(explore).toHaveCount(1);
  await expect(explore).toBeVisible();
  const greeting = page.locator(".home-quick-links");
  await expect(
    greeting.getByRole("link", { name: "공개 레시피 둘러보기" }),
  ).toBeVisible();
  await explore.click();
  await expect(page).toHaveURL(/\/recipes\/community$/);
  await page.goto("/account");
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
  await page.getByRole("link", { name: /프로필 관리/ }).click();
  await expect(page).toHaveURL(/#profile-settings$/);
  await page.getByLabel("표시 이름").fill("새로운 요리사");
  await page.getByRole("button", { name: "프로필 저장" }).click();
  await expect(page.getByText("프로필을 저장했어요.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("표시 이름")).toHaveValue("새로운 요리사");
  await page.getByRole("link", { name: /브라우저 데이터 가져오기/ }).click();
  await expect(page).toHaveURL(/#import-settings$/);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /브라우저 자료 백업/ }).click();
  expect((await download).suggestedFilename()).toBe(
    "hankki-browser-backup.json",
  );
  await page.getByRole("link", { name: /개인 맞춤 설정/ }).click();
  await expect(page).toHaveURL(/\/account\/preferences$/);
  await page.goto("/account");
  await page.getByRole("link", { name: /나만의 레시피/ }).click();
  await page.getByRole("button", { name: "새 레시피 작성" }).click();
  await expect(page.getByLabel("레시피 이름 *")).toBeVisible();
  await page.goto("/account");
  await page.getByRole("link", { name: /비밀번호 변경/ }).click();
  await expect(page).toHaveURL(/\/auth\/update-password$/);
  await page.goto("/account");
  await page.getByRole("button", { name: /로그아웃/ }).click();
  await expect(
    page.getByRole("banner").getByRole("link", { name: "로그인", exact: true }),
  ).toBeVisible();
});

test("동일 계정 느린 재검증은 단일 요청이며 입력·화면을 유지하고 만료는 비운다", async ({
  page,
}) => {
  await login(page);
  await add(page, "유지재료");
  const input = page.getByRole("combobox", { name: "재료 추가" });
  await input.fill("작성중입력");
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let calls = 0;
  await page.route("**/api/user-data", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    calls++;
    await gate;
    await route.continue();
  });
  await page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("focus"));
  });
  await expect.poll(() => calls).toBe(1);
  await expect(input).toHaveValue("작성중입력");
  await expect(
    page.getByRole("button", { name: "유지재료 삭제" }),
  ).toBeVisible();
  await expect(page.getByText("계정 확인 중", { exact: false })).toHaveCount(0);
  await expect(page.getByText("로그인 확인 중", { exact: false })).toHaveCount(
    0,
  );
  release();
  await expect(
    page.getByText("샘플 레시피 · 내 계정에 저장돼요"),
  ).toBeVisible();
  await page.unroute("**/api/user-data");
  await page.route("**/api/user-data", (route) =>
    route.fulfill({ status: 401, json: { message: "expired" } }),
  );
  // The first response may still be parsing: a focus during that flight is intentionally coalesced.
  // Once it settles, a subsequent focus must verify the now-expired session.
  await expect
    .poll(async () => {
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      return page
        .getByText("세션이 만료되었어요. 다시 로그인해 주세요.")
        .count();
    })
    .toBe(1);
  await expect(page.getByRole("button", { name: "유지재료 삭제" })).toHaveCount(
    0,
  );
});

test("나머지 화면의 여섯 너비와 보관함 세그먼트·일반 이동의 계정 조회 횟수", async ({
  page,
}) => {
  await page.goto("/auth");
  for (const width of [320, 360, 390, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    const box = await page
      .getByRole("button", { name: "이메일로 로그인", exact: true })
      .boundingBox();
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  await login(page);
  for (const path of [
    "/account",
    "/my-recipes",
    "/recipes/community",
    "/account/preferences",
    "/onboarding",
  ]) {
    await page.goto(path);
    for (const width of [320, 360, 390, 430, 768, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        `${path} at ${width}`,
      ).toBe(true);
      if (width === 390)
        await page.screenshot({
          path: `/tmp/pr24-${path.replaceAll("/", "-")}.png`,
        });
    }
  }
  await page.goto("/?view=saved");
  await expect(
    page.getByText("샘플 레시피 · 내 계정에 저장돼요"),
  ).toBeVisible();
  let calls = 0;
  page.on("request", (request) => {
    if (
      new URL(request.url()).pathname === "/api/user-data" &&
      request.method() === "GET"
    )
      calls++;
  });
  const started = Date.now();
  await page
    .getByRole("navigation", { name: "보관함 메뉴" })
    .getByRole("link", { name: /내가 작성한 레시피/ })
    .click();
  await expect(
    page.getByRole("button", { name: "새 레시피 작성" }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "보관함 메뉴" })
    .getByRole("link", { name: /저장한 레시피/ })
    .click();
  await expect(
    page
      .getByRole("navigation", { name: "보관함 메뉴" })
      .getByRole("link", { name: /저장한 레시피/ }),
  ).toHaveAttribute("aria-current", "page");
  expect(calls).toBe(0);
  console.log(
    `PR24 internal library roundtrip: ${Date.now() - started}ms; account GET=${calls} (local fixture/Playwright, not device latency)`,
  );
});
