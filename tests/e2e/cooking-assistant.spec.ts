import { expect, test } from "@playwright/test";
test.skip(!process.env.HANKKI_AUTH_E2E, "isolated Auth fixture required");
test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:54329/__test/reset");
});
test("체험 패널 로그인 안내 및 실제 서버 채팅·인분·초기화·재시도", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page
    .getByRole("button", {
      name: "반숙 달걀 김치볶음밥 레시피 보기",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: /AI 조리 도우미/ }).click();
  await expect(
    page.getByRole("link", { name: "로그인하기", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "도우미 닫기" }).click();
  await expect(page.getByRole("button", { name: "레시피 닫기" })).toBeVisible();
  await page.goto("/auth");
  await page.getByLabel("이메일", { exact: true }).fill("a@hankki.test");
  await page.getByLabel("비밀번호", { exact: true }).fill("Test-password-123");
  await page
    .getByRole("button", { name: "이메일로 로그인", exact: true })
    .click();
  await expect(page).toHaveURL(/\/$/);
  await page
    .getByRole("button", {
      name: "반숙 달걀 김치볶음밥 레시피 보기",
      exact: true,
    })
    .click();
  await page.getByLabel("재료 분량", { exact: true }).selectOption("4");
  await page.getByRole("button", { name: /AI 조리 도우미/ }).click();
  const panel = page.getByRole("dialog", {
    name: "AI 조리 도우미",
    exact: true,
  });
  await expect(panel).toBeVisible();
  await expect(
    panel.getByText("체험 모드 · 외부 AI 호출 없음", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: `/tmp/hankki-assistant-${testInfo.project.name}.png`,
  });
  for (const width of [320, 375, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    const box = await panel.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(width);
    expect(box!.x).toBeGreaterThanOrEqual(0);
  }
  await page.getByLabel("질문 (최대 300자)").fill("현재 인분");
  await page.route("**/api/cooking-assistant", async (route) => {
    await new Promise((r) => setTimeout(r, 300));
    await route.continue();
  });
  await page.getByRole("button", { name: "전송", exact: true }).click();
  await expect(page.getByRole("button", { name: "전송 중…" })).toBeDisabled();
  await expect(panel.locator(".assistant-answer")).toContainText("4인분");
  for (let i = 0; i < 5; i++) {
    await page
      .getByLabel("질문 (최대 300자)")
      .fill(i === 4 ? "우주 여행" : "재료 목록");
    await page.getByRole("button", { name: "전송", exact: true }).click();
    await expect(page.getByRole("button", { name: "전송 중…" })).toHaveCount(0);
  }
  await expect(panel.locator(".assistant-answer")).toHaveCount(5);
  await expect(panel.locator(".assistant-answer").last()).toContainText(
    "체험 모드는",
  );
  await page.getByRole("button", { name: "대화 초기화" }).click();
  await expect(panel.locator(".assistant-answer")).toHaveCount(0);
  await page.unroute("**/api/cooking-assistant");
  await page.route("**/api/cooking-assistant", (route) =>
    route.fulfill({ status: 503, json: { message: "잠시 후 재시도" } }),
  );
  await page.getByLabel("질문 (최대 300자)").fill("중불과 약불");
  await page.getByRole("button", { name: "전송", exact: true }).click();
  await expect(panel.getByRole("alert")).toHaveText("잠시 후 재시도");
  await expect(page.getByLabel("질문 (최대 300자)")).toHaveValue("중불과 약불");
  await page.unroute("**/api/cooking-assistant");
  await page.getByRole("button", { name: "전송", exact: true }).click();
  await expect(panel.locator(".assistant-answer")).toContainText("약불");
  await page.keyboard.press("Escape");
  await expect(panel).not.toBeVisible();
  await expect(page.getByRole("button", { name: "레시피 닫기" })).toBeVisible();
});

test("API 로그인·계정 A/B·공개 전환·삭제 접근 경계", async ({
  page,
  browser,
  request,
}) => {
  const origin = "http://127.0.0.1:3101";
  const headers = { Origin: origin };
  const ask = {
    recipeId: "kimchi-rice",
    servings: 1,
    question: "현재 인분",
    history: [],
  };
  expect(
    (
      await request.post(`${origin}/api/cooking-assistant`, {
        headers,
        data: ask,
      })
    ).status(),
  ).toBe(401);
  async function login(target: typeof page, email: string) {
    await target.goto(`${origin}/auth`);
    await target.getByLabel("이메일", { exact: true }).fill(email);
    await target
      .getByLabel("비밀번호", { exact: true })
      .fill("Test-password-123");
    await target
      .getByRole("button", { name: "이메일로 로그인", exact: true })
      .click();
    await expect(target).toHaveURL(/\/$/);
    return (await (await target.request.get(`${origin}/api/user-data`)).json())
      .user.id;
  }
  const owner = await login(page, "a@hankki.test");
  const { newDraft } = await import("../../src/features/my-recipes/domain");
  const document = newDraft();
  document.title = "비공개 조리 테스트";
  document.ingredients[0].name = "달걀";
  document.ingredients[0].quantity = "1";
  document.steps[0].description = "안전하게 익힌다";
  const saved = await page.request.post(`${origin}/api/my-recipes`, {
    headers,
    data: {
      action: "save",
      expectedUserId: owner,
      id: crypto.randomUUID(),
      revision: null,
      document,
    },
  });
  expect(saved.status()).toBe(200);
  let row = (await saved.json()).recipe;
  ask.recipeId = `user:${row.id}`;
  expect(
    (
      await page.request.post(`${origin}/api/cooking-assistant`, {
        headers,
        data: ask,
      })
    ).status(),
  ).toBe(200);
  const otherContext = await browser.newContext();
  try {
    const other = await otherContext.newPage();
    await login(other, "b@hankki.test");
    expect(
      (
        await other.request.post(`${origin}/api/cooking-assistant`, {
          headers,
          data: ask,
        })
      ).status(),
    ).toBe(404);
    for (const visibility of ["public", "private"]) {
      const changed = await page.request.post(
        `${origin}/api/my-recipes/visibility`,
        {
          headers,
          data: {
            id: row.id,
            revision: row.revision,
            expectedUserId: owner,
            visibility,
          },
        },
      );
      expect(changed.status()).toBe(200);
      row = (await changed.json()).recipe;
      expect(
        (
          await other.request.post(`${origin}/api/cooking-assistant`, {
            headers,
            data: ask,
          })
        ).status(),
      ).toBe(visibility === "public" ? 200 : 404);
    }
    expect(
      (
        await page.request.post(`${origin}/api/my-recipes`, {
          headers,
          data: {
            action: "delete",
            id: row.id,
            revision: row.revision,
            expectedUserId: owner,
          },
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await page.request.post(`${origin}/api/cooking-assistant`, {
          headers,
          data: ask,
        })
      ).status(),
    ).toBe(404);
  } finally {
    await otherContext.close();
  }
});

async function assistantLogin(
  page: import("@playwright/test").Page,
  email = "a@hankki.test",
) {
  await page.goto("/auth");
  await page.getByLabel("이메일", { exact: true }).fill(email);
  await page.getByLabel("비밀번호", { exact: true }).fill("Test-password-123");
  await page
    .getByRole("button", { name: "이메일로 로그인", exact: true })
    .click();
  await expect(page).toHaveURL(/\/$/);
}
async function openAssistant(
  page: import("@playwright/test").Page,
  recipe = "반숙 달걀 김치볶음밥",
) {
  await page
    .getByRole("button", { name: `${recipe} 레시피 보기`, exact: true })
    .click();
  await page.getByRole("button", { name: /AI 조리 도우미/ }).click();
  await expect(page.getByLabel("질문 (최대 300자)")).toBeVisible();
}
test("같은 계정 재검증·탭 복귀·생성 중 포커스에서도 대화와 패널 유지", async ({
  page,
  context,
}) => {
  await assistantLogin(page);
  await openAssistant(page);
  await page.getByLabel("질문 (최대 300자)").fill("현재 인분");
  await page.getByRole("button", { name: "전송", exact: true }).click();
  await expect(page.locator(".assistant-answer")).toHaveCount(1);
  await page.route("**/api/user-data", async (route) => {
    await new Promise((r) => setTimeout(r, 350));
    await route.continue();
  });
  await page.getByLabel("질문 (최대 300자)").fill("남길 입력");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(
    page.getByRole("button", { name: "전송", exact: true }),
  ).toBeEnabled(); // Background validation retains the verified UI; the chat API still checks each request.
  await expect(page.getByLabel("질문 (최대 300자)")).toHaveValue("남길 입력");
  await expect(page.locator(".assistant-answer")).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "전송", exact: true }),
  ).toBeEnabled();
  const other = await context.newPage();
  await other.goto("about:blank");
  await page.bringToFront();
  await expect(page.locator(".assistant-answer")).toHaveCount(1);
  await other.close();
  let calls = 0;
  await page.route("**/api/cooking-assistant", async (route) => {
    if (route.request().method() === "POST") {
      calls++;
      await new Promise((r) => setTimeout(r, 700));
    }
    await route.continue();
  });
  await page.getByLabel("질문 (최대 300자)").fill("버터 대체재");
  await page.getByRole("button", { name: "전송", exact: true }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".assistant-answer")).toHaveCount(2);
  expect(calls).toBe(1);
  await page.getByRole("button", { name: "도우미 닫기" }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".assistant-panel")).not.toBeVisible();
  await page.getByRole("button", { name: /AI 조리 도우미/ }).click();
  await expect(page.locator(".assistant-answer")).toHaveCount(2);
  await page.getByRole("button", { name: "대화 초기화", exact: true }).click();
  await expect(page.locator(".assistant-answer")).toHaveCount(0);
});
test("화면 크기·회전·키보드 표시 영역과 safe area에서 입력 및 전송 노출", async ({
  page,
}, testInfo) => {
  await assistantLogin(page);
  await openAssistant(page);
  await page.getByLabel("질문 (최대 300자)").fill("중불과 약불");
  for (const [width, height] of [
    [320, 450],
    [375, 450],
    [320, 568],
    [375, 667],
    [390, 844],
    [768, 1024],
    [667, 375],
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(async () =>
        page.locator(".assistant-panel").evaluate((e) => {
          const p = e.getBoundingClientRect();
          const b = e
            .querySelector('button[type="submit"]')!
            .getBoundingClientRect();
          const t = e.querySelector("textarea")!.getBoundingClientRect();
          return (
            p.top >= -1 &&
            p.bottom <= innerHeight + 1 &&
            b.bottom <= innerHeight &&
            b.top >= p.top &&
            t.top >= p.top &&
            t.bottom <= innerHeight &&
            e.scrollHeight <= e.clientHeight + 1
          );
        }),
      )
      .toBe(true);
    await page.screenshot({
      path: `/tmp/pr19-${testInfo.project.name}-${width}x${height}.png`,
    });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    const v = window.visualViewport!;
    Object.defineProperty(v, "height", { configurable: true, get: () => 340 });
    Object.defineProperty(v, "offsetTop", {
      configurable: true,
      get: () => 70,
    });
    v.dispatchEvent(new Event("resize"));
    document.querySelector<HTMLElement>(
      ".assistant-panel",
    )!.style.paddingBottom = "32px";
  });
  await expect
    .poll(async () =>
      page
        .getByRole("button", { name: "전송", exact: true })
        .evaluate((e) => e.getBoundingClientRect().bottom),
    )
    .toBeLessThanOrEqual(410);
  await page.getByRole("button", { name: "전송", exact: true }).click();
  await expect(page.locator(".assistant-answer")).toContainText("약불");
});
test("계정 변경·로그아웃·레시피 전환에서 이전 대화 제거", async ({
  page,
  context,
  request,
}) => {
  await assistantLogin(page);
  await openAssistant(page);
  await page.getByLabel("질문 (최대 300자)").fill("현재 인분");
  await page.getByRole("button", { name: "전송", exact: true }).click();
  await expect(page.locator(".assistant-answer")).toHaveCount(1);
  await page.getByRole("button", { name: "도우미 닫기" }).click();
  await page.getByRole("button", { name: "레시피 닫기" }).click();
  await openAssistant(page, "마늘 오일 파스타");
  await expect(page.locator(".assistant-answer")).toHaveCount(0);
  await page.getByLabel("질문 (최대 300자)").fill("현재 인분");
  await page.getByRole("button", { name: "전송", exact: true }).click();
  await expect(page.locator(".assistant-answer")).toHaveCount(1);
  const other = await context.newPage();
  await assistantLogin(other, "b@hankki.test");
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".assistant-answer")).toHaveCount(0);
  await expect(page.locator(".assistant-panel")).not.toBeVisible();
  await openAssistant(page);
  await page.getByLabel("질문 (최대 300자)").fill("현재 인분");
  await page.getByRole("button", { name: "전송", exact: true }).click();
  await expect(page.locator(".assistant-answer")).toHaveCount(1);
  await request.post("http://127.0.0.1:54329/__test/control", {
    data: { expired: true },
  });
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page.locator(".assistant-answer")).toHaveCount(0);
  await expect(page.locator(".assistant-panel")).not.toBeVisible();
  await other.close();
});
