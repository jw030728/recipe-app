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
test("작성·수정·인분·새로고침·삭제 확인과 사진 오류 복구", async ({ page }) => {
  await login(page);
  await page.goto("/my-recipes");
  await page.getByRole("button", { name: "새 레시피 작성" }).click();
  await page
    .getByRole("textbox", { name: "레시피 이름 *", exact: true })
    .fill("내 달걀 요리");
  await page.locator("#recipe-ingredient-0").fill("계란");
  await page.getByRole("textbox", { name: "수량 *", exact: true }).fill("1.5");
  await page
    .getByRole("combobox", { name: "단위", exact: true })
    .selectOption("개");
  await page
    .getByRole("textbox", { name: "조리 설명 *", exact: true })
    .fill("달걀을 고르게 익힌다");
  await page.getByRole("button", { name: "재료 추가", exact: true }).click();
  await expect(page.locator("#recipe-ingredient-1")).toBeVisible();
  await page
    .getByRole("button", { name: "재료 삭제", exact: true })
    .last()
    .click();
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
  await page.getByRole("button", { name: "비공개 저장", exact: true }).click();
  await expect(page.locator(".my-notice")).toContainText("레시피를 저장했어요");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
    "base64",
  );
  await page
    .getByLabel("사진 선택")
    .setInputFiles({ name: "a.png", mimeType: "image/png", buffer: png });
  await expect(page.locator(".my-notice")).toContainText("사진을 변경했어요");
  await expect(page.getByAltText("대표 사진")).toBeVisible();
  await page.request.post("http://127.0.0.1:54329/__test/control", {
    data: { photoFailure: true },
  });
  await page
    .getByLabel("사진 선택")
    .setInputFiles({ name: "retry.png", mimeType: "image/png", buffer: png });
  await expect(page.locator(".my-notice")).toContainText(
    "사진을 저장하지 못했어요",
  );
  await expect(page.getByAltText("대표 사진")).toBeVisible();
  await page.request.post("http://127.0.0.1:54329/__test/control", {
    data: { photoFailure: false },
  });
  await page
    .getByLabel("사진 선택")
    .setInputFiles({ name: "replace.png", mimeType: "image/png", buffer: png });
  await expect(page.locator(".my-notice")).toContainText("사진을 변경했어요");
  await page.getByLabel("사진 선택").setInputFiles({
    name: "bad.png",
    mimeType: "image/png",
    buffer: Buffer.from("bad"),
  });
  await expect(page.locator(".my-notice")).toContainText("JPEG");
  await expect(page.getByAltText("대표 사진")).toBeVisible();
  await page.getByRole("button", { name: "사진 삭제", exact: true }).click();
  await expect(page.getByAltText("대표 사진")).toHaveCount(0);
  await page.getByRole("button", { name: "← 목록으로" }).click();
  await page.getByRole("button", { name: "상세 보기", exact: true }).click();
  await expect(
    page.getByRole("dialog").locator(".measurement-value"),
  ).toHaveText("1개 반");
  await page.getByRole("combobox", { name: "재료 분량" }).selectOption("4");
  await expect(
    page.getByRole("dialog").locator(".measurement-value"),
  ).toHaveText("6개");
  await page.getByRole("button", { name: "레시피 닫기" }).click();
  await page.getByRole("button", { name: "수정", exact: true }).click();
  await page
    .getByRole("textbox", { name: "레시피 이름 *", exact: true })
    .fill("수정된 내 요리");
  await page.getByRole("button", { name: "비공개 저장", exact: true }).click();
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
  await page.locator("#recipe-ingredient-0").fill("돈육");
  await page.getByRole("textbox", { name: "수량 *", exact: true }).fill("100");
  await page
    .getByRole("textbox", { name: "조리 설명 *", exact: true })
    .fill("충분히 익힌다");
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
