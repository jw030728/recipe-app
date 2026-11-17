import { test, expect, type Page } from "@playwright/test";
test.skip(!process.env.HANKKI_AUTH_E2E, "isolated fixture required");
async function login(p: Page, email = "a@hankki.test") {
  await p.goto("/auth");
  await p.getByLabel("이메일", { exact: true }).fill(email);
  await p.getByLabel("비밀번호", { exact: true }).fill("Test-password-123");
  await p.getByRole("button", { name: "이메일로 로그인", exact: true }).click();
  await expect(p).toHaveURL(/\/$/);
}
test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:54329/__test/reset");
});
for (const legacy of [false, true]) {
  test(`신규 초안 뒤로/앞으로 취소·이동·새로고침 복구와 폐기 (${legacy ? "popstate" : "Navigation API"})`, async ({
    page,
  }) => {
    if (legacy)
      await page.addInitScript(() =>
        Object.defineProperty(window, "navigation", {
          value: undefined,
          configurable: true,
        }),
      );
    await login(page);
    await page.goto("/account");
    await page.locator('a[href="/my-recipes"]').first().click();
    await page
      .getByRole("button", { name: "새 레시피 작성", exact: true })
      .click();
    await page
      .getByLabel("레시피 이름 *", { exact: true })
      .fill("돌아올 레시피");
    await expect(
      page.getByRole("status").filter({ hasText: "이 기기에 임시 저장했어요" }),
    ).toBeVisible();
    page.once("dialog", (d) => d.dismiss());
    await page.evaluate(() => history.back());
    await expect(page).toHaveURL(/my-recipes/);
    await expect(page.getByLabel("레시피 이름 *", { exact: true })).toHaveValue(
      "돌아올 레시피",
    );
    page.once("dialog", (d) => d.accept());
    await page.goBack();
    await expect(page).toHaveURL(/account/);
    await page.goForward();
    await expect(page).toHaveURL(/my-recipes/);
    await page
      .getByRole("button", { name: "새 레시피 작성", exact: true })
      .click();
    await page
      .getByRole("button", { name: "이어서 작성", exact: true })
      .click();
    await expect(page.getByLabel("레시피 이름 *", { exact: true })).toHaveValue(
      "돌아올 레시피",
    );
    page.once("dialog", (d) => d.accept());
    await page.reload();
    await page
      .getByRole("button", { name: "새 레시피 작성", exact: true })
      .click();
    await expect(
      page.getByRole("region", { name: "임시 초안 복구" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "이어서 작성", exact: true })
      .click();
    await expect(page.getByLabel("레시피 이름 *", { exact: true })).toHaveValue(
      "돌아올 레시피",
    );
    page.once("dialog", (d) => d.dismiss());
    await page
      .getByRole("link", { name: "← 레시피 탐색", exact: true })
      .click();
    await expect(page).toHaveURL(/my-recipes/);
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "초안 폐기", exact: true }).click();
    await page
      .getByRole("button", { name: "새 레시피 작성", exact: true })
      .click();
    await expect(page.getByLabel("레시피 이름 *", { exact: true })).toHaveValue(
      "",
    );
  });
}
test("수정 초안·저장 성공 삭제·다른 계정 격리·사진 재선택", async ({
  page,
}) => {
  await login(page);
  await page.goto("/my-recipes");
  await page
    .getByRole("button", { name: "새 레시피 작성", exact: true })
    .click();
  await page.getByLabel("레시피 이름 *", { exact: true }).fill("저장할 레시피");
  await page.getByLabel("사진 선택").setInputFiles({
    name: "photo.png",
    mimeType: "image/png",
    buffer: Buffer.from("invalid-but-local-selection"),
  });
  page.once("dialog", (d) => d.accept());
  await page.reload();
  await page
    .getByRole("button", { name: "새 레시피 작성", exact: true })
    .click();
  await expect(
    page.getByText(
      "사진 변경은 복구되지 않아요. 사진을 다시 선택하거나 삭제해 주세요.",
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "이어서 작성", exact: true }).click();
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await page.locator("#recipe-ingredient-0").fill("달걀");
  await page.getByRole("textbox", { name: "수량 *", exact: true }).fill("2");
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await page.getByLabel("조리 설명 *", { exact: true }).fill("충분히 익힌다");
  await page.getByRole("button", { name: "다음", exact: true }).click();
  await page.getByRole("button", { name: "비공개 저장", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "수정", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () =>
        Object.keys(localStorage).filter((k) =>
          k.startsWith("hankki:recipe-draft:"),
        ).length,
    ),
  ).toBe(0);
  await page.getByRole("button", { name: "수정", exact: true }).click();
  await page.getByLabel("레시피 이름 *", { exact: true }).fill("수정 중 초안");
  page.once("dialog", (d) => d.accept());
  await page.reload();
  await page.getByRole("button", { name: "수정", exact: true }).click();
  await page.getByRole("button", { name: "이어서 작성", exact: true }).click();
  await expect(page.getByLabel("레시피 이름 *", { exact: true })).toHaveValue(
    "수정 중 초안",
  );
  page.once("dialog", (d) => d.accept());
  await page.goto("/auth");
  await login(page, "b@hankki.test");
  await page.goto("/my-recipes");
  await page
    .getByRole("button", { name: "새 레시피 작성", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "임시 초안 복구" }),
  ).toHaveCount(0);
  await expect(page.getByLabel("레시피 이름 *", { exact: true })).toHaveValue(
    "",
  );
});

test("앞으로 이동 취소·탭 종료 후 복구·변경 없는 화면", async ({
  page,
  context,
}) => {
  await login(page);
  await page.goto("/my-recipes");
  await page.goto("/account");
  await page.goBack();
  await expect(page).toHaveURL(/my-recipes/);
  await page
    .getByRole("button", { name: "새 레시피 작성", exact: true })
    .click();
  // No modifications: close and reopen without any confirmation.
  await page.getByRole("button", { name: "← 목록으로", exact: true }).click();
  await page
    .getByRole("button", { name: "새 레시피 작성", exact: true })
    .click();
  await page.getByLabel("레시피 이름 *", { exact: true }).fill("탭 복구");
  page.once("dialog", (d) => d.dismiss());
  await page.evaluate(() => history.forward());
  await expect(page.getByLabel("레시피 이름 *", { exact: true })).toHaveValue(
    "탭 복구",
  );
  await expect(page).toHaveURL(/my-recipes/);
  page.once("dialog", (d) => d.accept());
  await page.close({ runBeforeUnload: true });
  const reopened = await context.newPage();
  await reopened.goto("/my-recipes");
  await reopened
    .getByRole("button", { name: "새 레시피 작성", exact: true })
    .click();
  await reopened
    .getByRole("button", { name: "이어서 작성", exact: true })
    .click();
  await expect(
    reopened.getByLabel("레시피 이름 *", { exact: true }),
  ).toHaveValue("탭 복구");
});
