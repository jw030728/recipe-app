import { navigateSection } from "./navigation";
import { expect, test, type Page } from "@playwright/test";
import { newDraft } from "../../src/features/my-recipes/domain";
test.skip(!process.env.HANKKI_AUTH_E2E, "Use isolated Auth fixture");
const origin = "http://127.0.0.1:3101";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
  "base64",
);
async function login(page: Page, email = "a@hankki.test") {
  await page.goto("/auth");
  await page.getByLabel("이메일", { exact: true }).fill(email);
  await page.getByLabel("비밀번호", { exact: true }).fill("Test-password-123");
  await page
    .getByRole("button", { name: "이메일로 로그인", exact: true })
    .click();
  await expect(page).toHaveURL(/\/$/);
  return (await (await page.request.get("/api/user-data")).json()).user
    .id as string;
}
async function create(
  page: Page,
  owner: string,
  title = "공개 달걀 요리",
  category = "한식",
) {
  const document = newDraft();
  document.title = title;
  document.category = category;
  document.description = "내가 만든 맛있는 요리";
  document.base_servings = 2;
  document.ingredients[0] = {
    ...document.ingredients[0],
    name: "달걀",
    quantity: "2",
    unit: "개",
  };
  document.steps[0].description = "달걀을 충분히 익힌다";
  const r = await page.request.post("/api/my-recipes", {
    headers: { Origin: origin },
    data: {
      action: "save",
      expectedUserId: owner,
      id: crypto.randomUUID(),
      revision: null,
      document,
    },
  });
  expect(r.status()).toBe(200);
  return (await r.json()).recipe;
}
async function visibility(
  page: Page,
  owner: string,
  row: { id: string; revision: number },
  value = "public",
) {
  const r = await page.request.post("/api/my-recipes/visibility", {
    headers: { Origin: origin },
    data: {
      expectedUserId: owner,
      id: row.id,
      revision: row.revision,
      visibility: value,
    },
  });
  expect(r.status()).toBe(200);
  return (await r.json()).recipe;
}
async function photo(
  page: Page,
  owner: string,
  row: { id: string; revision: number },
  bytes = png,
) {
  const r = await page.request.post("/api/my-recipes/photo", {
    headers: { Origin: origin },
    multipart: {
      owner,
      id: row.id,
      revision: String(row.revision),
      photo: { name: "photo.png", mimeType: "image/png", buffer: bytes },
    },
  });
  expect(r.status()).toBe(200);
  return (await r.json()).recipe;
}
test.beforeEach(async ({ request }) => {
  await request.post("http://127.0.0.1:54329/__test/reset");
});
test("공개 확인·익명 링크·작성자·공유·인분·비공개 철회와 사진 차단", async ({
  page,
  browser,
}) => {
  const owner = await login(page);
  await page.request.post("/api/user-data", {
    headers: { Origin: origin },
    data: {
      action: "update-profile",
      expectedUserId: owner,
      displayName: "한끼 작성자",
    },
  });
  let row = await photo(page, owner, await create(page, owner));
  const guest = await browser.newContext();
  const visitor = await guest.newPage();
  try {
    expect(
      (await visitor.request.get(`/api/community/photo?id=${row.id}`)).status(),
    ).toBe(404);
    await page.goto("/my-recipes");
    page.once("dialog", (d) => d.dismiss());
    await page.getByRole("button", { name: "공개하기", exact: true }).click();
    await expect(page.getByText("공개 상태 · 비공개")).toBeVisible();
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "공개하기", exact: true }).click();
    await expect(
      page.getByText("공개 상태 · 공개", { exact: true }),
    ).toBeVisible();
    const response = await visitor.request.get(`/api/community?id=${row.id}`);
    const body = await response.json();
    expect(body.recipes).toHaveLength(1);
    expect(JSON.stringify(body)).not.toContain(owner);
    expect(JSON.stringify(body)).not.toContain("a@hankki.test");
    expect(JSON.stringify(body)).not.toContain(row.photo_path);
    expect(
      (await visitor.request.get(`/api/community/photo?id=${row.id}`)).status(),
    ).toBe(200);
    await visitor.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text: string) => {
            document.documentElement.dataset.copied = text;
          },
        },
      });
    });
    await visitor.goto(`/recipes/community/${row.id}`);
    await expect(visitor).toHaveTitle("공개 달걀 요리 | 한끼");
    const dialog = visitor.getByRole("dialog");
    await expect(dialog.getByText("작성자 · 한끼 작성자")).toBeVisible();
    await expect(dialog.locator(".measurement-value")).toHaveText("2개");
    for (const width of [320, 360, 390, 430, 768, 1280]) {
      await visitor.setViewportSize({ width, height: 844 });
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      const save = dialog.getByRole("button", {
        name: "＋ 내 레시피에 저장",
        exact: true,
      });
      const box = await save.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      if (width === 390)
        await visitor.screenshot({ path: "/tmp/pr23-public-390.png" });
    }
    await dialog.getByRole("combobox", { name: "재료 분량" }).selectOption("4");
    await expect(dialog.locator(".measurement-value")).toHaveText("4개");
    await dialog.getByRole("button", { name: "공유 링크 복사" }).click();
    await expect(
      dialog.getByText("링크를 복사했어요.", { exact: true }),
    ).toContainText("링크를 복사했어요");
    expect(await visitor.locator("html").getAttribute("data-copied")).toBe(
      `${origin}/recipes/community/${row.id}`,
    );
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "비공개로 변경" }).click();
    await expect(page.getByText("공개 상태 · 비공개")).toBeVisible();
    expect(
      (await visitor.request.get(`/api/community/photo?id=${row.id}`)).status(),
    ).toBe(404);
    expect(
      (await (await visitor.request.get(`/api/community?id=${row.id}`)).json())
        .recipes,
    ).toEqual([]);
    await visitor.goto(`/recipes/community/${row.id}`);
    await expect(
      visitor.getByRole("heading", { name: "레시피를 찾을 수 없어요" }),
    ).toBeVisible();
    row = (await (await page.request.get("/api/my-recipes")).json()).recipes[0];
    row = await visibility(page, owner, row);
    const deleted = await page.request.post("/api/my-recipes", {
      headers: { Origin: origin },
      data: {
        action: "delete",
        expectedUserId: owner,
        id: row.id,
        revision: row.revision,
      },
    });
    expect(deleted.status()).toBe(200);
    expect(
      (await visitor.request.get(`/api/community/photo?id=${row.id}`)).status(),
    ).toBe(404);
    await visitor.goto(`/recipes/community/${row.id}`);
    await expect(
      visitor.getByRole("heading", { name: "레시피를 찾을 수 없어요" }),
    ).toBeVisible();
  } finally {
    await guest.close();
  }
});
test("목록 제목 검색·카테고리·최근 수정순·빈 목록 및 좁은 화면", async ({
  page,
  browser,
}) => {
  const owner = await login(page);
  let first = await visibility(
    page,
    owner,
    await create(page, owner, "한식 달걀", "한식"),
  );
  await visibility(
    page,
    owner,
    await create(page, owner, "양식 토스트", "양식"),
  );
  const edited = await page.request.post("/api/my-recipes", {
    headers: { Origin: origin },
    data: {
      action: "save",
      expectedUserId: owner,
      id: first.id,
      revision: first.revision,
      document: { ...first.document, description: "최신 수정" },
    },
  });
  expect(edited.status()).toBe(200);
  first = (await edited.json()).recipe;
  const context = await browser.newContext();
  const guest = await context.newPage();
  try {
    await guest.goto("/recipes/community");
    await expect(guest.locator(".community-card")).toHaveCount(2);
    await expect(guest.locator(".community-card h2").first()).toHaveText(
      "양식 토스트",
    );
    await guest
      .getByRole("combobox", { name: "정렬", exact: true })
      .selectOption("updated");
    await guest.getByRole("button", { name: "검색", exact: true }).click();
    await expect(guest.locator(".community-card h2").first()).toHaveText(
      "한식 달걀",
    );
    await guest
      .getByRole("combobox", { name: "카테고리", exact: true })
      .selectOption("양식");
    await guest.getByRole("button", { name: "검색", exact: true }).click();
    await expect(guest.locator(".community-card")).toHaveCount(1);
    await guest
      .getByRole("searchbox", { name: "레시피 제목" })
      .fill("없는 요리");
    await guest.getByRole("button", { name: "검색", exact: true }).click();
    await expect(
      guest.getByText("조건에 맞는 공개 레시피가 없어요."),
    ).toBeVisible();
    for (const width of [320, 375, 768, 1280]) {
      await guest.setViewportSize({ width, height: 850 });
      expect(
        await guest.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  } finally {
    await context.close();
  }
});
test("B 수정·공개 전환 차단과 공개 사진 교체·삭제·업로드 실패 복구", async ({
  page,
  browser,
}) => {
  const owner = await login(page);
  let row = await photo(page, owner, await create(page, owner));
  await page.request.post("http://127.0.0.1:54329/__test/control", {
    data: { photoFailure: true },
  });
  const failed = await page.request.post("/api/my-recipes/visibility", {
    headers: { Origin: origin },
    data: {
      expectedUserId: owner,
      id: row.id,
      revision: row.revision,
      visibility: "public",
    },
  });
  expect(failed.status()).toBe(503);
  expect(
    (await (await page.request.get("/api/my-recipes")).json()).recipes[0]
      .visibility,
  ).toBe("private");
  await page.request.post("http://127.0.0.1:54329/__test/control", {
    data: { photoFailure: false },
  });
  row = await visibility(page, owner, row);
  const context = await browser.newContext();
  const b = await context.newPage();
  try {
    const bOwner = await login(b, "b@hankki.test");
    expect(
      (await (await b.request.get(`/api/community?id=${row.id}`)).json())
        .recipes,
    ).toHaveLength(1);
    expect(
      (
        await b.request.post("/api/my-recipes/visibility", {
          headers: { Origin: origin },
          data: {
            expectedUserId: bOwner,
            id: row.id,
            revision: row.revision,
            visibility: "private",
          },
        })
      ).status(),
    ).toBe(404);
    expect(
      (
        await b.request.post("/api/my-recipes", {
          headers: { Origin: origin },
          data: {
            expectedUserId: bOwner,
            action: "delete",
            id: row.id,
            revision: row.revision,
          },
        })
      ).status(),
    ).toBe(409);
    row = await photo(
      page,
      owner,
      row,
      Buffer.concat([png, Buffer.from("new")]),
    );
    expect(
      (await b.request.get(`/api/community/photo?id=${row.id}`)).status(),
    ).toBe(200);
    const removed = await page.request.post("/api/my-recipes/photo", {
      headers: { Origin: origin },
      multipart: {
        owner,
        id: row.id,
        revision: String(row.revision),
        remove: "true",
      },
    });
    expect(removed.status()).toBe(200);
    expect(
      (await b.request.get(`/api/community/photo?id=${row.id}`)).status(),
    ).toBe(404);
    expect(
      (await (await b.request.get(`/api/community?id=${row.id}`)).json())
        .recipes,
    ).toHaveLength(1);
    row = (await removed.json()).recipe;
    await visibility(page, owner, row, "private");
    expect(
      (await (await b.request.get(`/api/community?id=${row.id}`)).json())
        .recipes,
    ).toEqual([]);
  } finally {
    await context.close();
  }
});

test("좋아요·댓글·저장과 익명 읽기 및 비공개 차단", async ({
  page,
  browser,
}) => {
  const a = await login(page);
  let row = await visibility(page, a, await create(page, a));
  const context = await browser.newContext();
  const bpage = await context.newPage();
  try {
    await login(bpage, "b@hankki.test");
    await bpage.goto(`/recipes/community/${row.id}`);
    const dialog = bpage.getByRole("dialog");
    await dialog.getByRole("button", { name: "좋아요", exact: true }).click();
    await expect(
      dialog.getByRole("button", { name: "좋아요 취소" }),
    ).toBeVisible();
    await dialog
      .getByRole("button", { name: "＋ 내 레시피에 저장", exact: true })
      .click();
    await expect(
      dialog.getByRole("button", { name: "✓ 저장됨 · 저장 해제", exact: true }),
    ).toBeVisible();
    await dialog.getByLabel("댓글 내용").fill("<script>alert('test')</script>");
    await dialog
      .getByRole("button", { name: "댓글 등록", exact: true })
      .click();
    await expect(
      dialog.getByText("<script>alert('test')</script>", { exact: true }),
    ).toBeVisible();
    await bpage.reload();
    await expect(
      bpage.getByRole("button", { name: "좋아요 취소" }),
    ).toBeVisible();
    await bpage.goto("/");
    await navigateSection(bpage, "saved");
    await expect(
      bpage.getByRole("button", { name: "공개 달걀 요리", exact: true }),
    ).toBeVisible();
    await expect(bpage.locator(".heading-count")).toHaveText("1");
    await expect(
      bpage.getByText("아직 저장한 레시피가 없어요", { exact: true }),
    ).toHaveCount(0);
    await bpage.getByRole("searchbox").fill("달걀");
    await expect(bpage.getByRole("article")).toHaveCount(1);
    await bpage.getByRole("searchbox").fill("없는요리");
    await expect(bpage.getByRole("article")).toHaveCount(0);
    await bpage.getByRole("searchbox").fill("");
    await bpage.getByRole("button", { name: "양식", exact: true }).click();
    await expect(bpage.getByRole("article")).toHaveCount(0);
    await bpage.getByRole("button", { name: "전체", exact: true }).click();
    await bpage
      .getByRole("button", { name: "공개 달걀 요리 저장 해제", exact: true })
      .click();
    await expect(bpage.locator(".heading-count")).toHaveText("0");
    await expect(
      bpage.getByText("아직 저장한 레시피가 없어요", { exact: true }),
    ).toBeVisible();
    await bpage.goto(`/recipes/community/${row.id}`);
    await bpage
      .getByRole("button", { name: "＋ 내 레시피에 저장", exact: true })
      .click();
    await expect(
      bpage.getByRole("button", { name: "✓ 저장됨 · 저장 해제", exact: true }),
    ).toBeVisible();
    const anon = await browser.newContext();
    try {
      const guest = await anon.newPage();
      await guest.goto(`/recipes/community/${row.id}`);
      await guest
        .getByRole("button", { name: "＋ 내 레시피에 저장", exact: true })
        .click();
      await expect(
        guest.getByRole("link", { name: "로그인하기", exact: true }),
      ).toBeVisible();
      await expect(
        guest.getByText("좋아요 1개", { exact: true }),
      ).toBeVisible();
      await expect(
        guest.getByRole("link", { name: "로그인하고 좋아요·저장·댓글 남기기" }),
      ).toBeVisible();
      await expect(
        guest.getByRole("button", { name: "댓글 삭제" }),
      ).toHaveCount(0);
    } finally {
      await anon.close();
    }
    await bpage.goto(`/recipes/community/${row.id}`);
    await bpage.getByRole("button", { name: "댓글 삭제" }).click();
    await expect(bpage.getByText("아직 댓글이 없어요.")).toBeVisible();
    await bpage.getByRole("button", { name: "좋아요 취소" }).click();
    await expect(bpage.getByText("좋아요 0개", { exact: true })).toBeVisible();
    await bpage
      .getByRole("button", { name: "✓ 저장됨 · 저장 해제", exact: true })
      .click();
    await expect(
      bpage.getByRole("button", { name: "＋ 내 레시피에 저장", exact: true }),
    ).toBeVisible();
    await bpage
      .getByRole("button", { name: "＋ 내 레시피에 저장", exact: true })
      .click();
    row = await visibility(page, a, row, "private");
    expect(
      (
        await bpage.request.get(`/api/community/interactions?id=${row.id}`)
      ).status(),
    ).toBe(404);
    expect(
      (
        await (
          await bpage.request.get("/api/community/interactions?saved=true")
        ).json()
      ).recipes,
    ).toEqual([]);
  } finally {
    await context.close();
  }
});

test("반응 지연 읽기·포커스 중복·연속 쓰기·실패 재시도", async ({ page }) => {
  const a = await login(page);
  const row = await visibility(page, a, await create(page, a));
  await login(page, "b@hankki.test");
  await page.goto(`/recipes/community/${row.id}`);
  const panel = page.getByRole("region", { name: "레시피 반응과 댓글" });
  await expect(
    panel.getByRole("button", { name: "좋아요", exact: true }),
  ).toBeVisible();
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  let reads = 0,
    posts = 0;
  await page.route("**/api/community/interactions?*", async (route) => {
    reads++;
    if (reads === 1) {
      const old = await route.fetch();
      await gate;
      try {
        await route.fulfill({ response: old });
      } catch {}
    } else await route.continue();
  });
  page.on("request", (r) => {
    if (
      new URL(r.url()).pathname === "/api/community/interactions" &&
      r.method() === "POST"
    )
      posts++;
  });
  await page.evaluate(() => {
    for (let i = 0; i < 5; i++) window.dispatchEvent(new Event("focus"));
  });
  await expect.poll(() => reads).toBe(1);
  await panel
    .getByRole("button", { name: "좋아요", exact: true })
    .evaluate((el: HTMLButtonElement) => {
      el.click();
    });
  await expect(
    panel.getByRole("button", { name: "좋아요 취소", exact: true }),
  ).toBeEnabled();
  await expect(panel).toHaveAttribute("aria-busy", "false");
  expect(posts).toBe(1);
  release();
  await expect(panel).toHaveAttribute("aria-busy", "false");
  await expect(panel.getByText("좋아요 1개", { exact: true })).toBeVisible();
  await panel.getByRole("button", { name: "좋아요 취소", exact: true }).click();
  await expect(
    panel.getByRole("button", { name: "좋아요", exact: true }),
  ).toBeEnabled();
  await expect(panel).toHaveAttribute("aria-busy", "false");
  await panel
    .getByRole("button", { name: "＋ 내 레시피에 저장", exact: true })
    .evaluate((el: HTMLButtonElement) => {
      el.click();
    });
  await expect(
    panel.getByRole("button", { name: "✓ 저장됨 · 저장 해제", exact: true }),
  ).toBeEnabled();
  await expect(panel).toHaveAttribute("aria-busy", "false");
  await panel
    .getByRole("button", { name: "✓ 저장됨 · 저장 해제", exact: true })
    .click();
  await expect(
    panel.getByRole("button", { name: "＋ 내 레시피에 저장", exact: true }),
  ).toBeEnabled();
  await expect(panel).toHaveAttribute("aria-busy", "false");
  expect(posts).toBe(4);
  await page.unroute("**/api/community/interactions?*");
  await page.route("**/api/community/interactions?*", (r) =>
    r.fulfill({ status: 503, json: {} }),
  );
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(
    panel.getByRole("button", { name: "다시 시도", exact: true }),
  ).toBeVisible();
  await page.unroute("**/api/community/interactions?*");
  await panel.getByRole("button", { name: "다시 시도", exact: true }).click();
  await expect(
    panel.getByRole("button", { name: "좋아요", exact: true }),
  ).toBeEnabled();
  await expect(panel).toHaveAttribute("aria-busy", "false");
});

test("댓글 페이지를 바꾸면 이전 페이지의 늦은 응답을 버린다", async ({
  page,
}) => {
  const a = await login(page);
  const row = await visibility(page, a, await create(page, a));
  let phase = 0;
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  await page.route("**/api/community/interactions?*", async (route) => {
    const offset = Number(
      new URL(route.request().url()).searchParams.get("offset"),
    );
    const delayed = phase === 1 && offset === 0;
    if (delayed) await gate;
    const comments = Array.from({ length: offset === 0 ? 20 : 1 }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(offset + i).padStart(12, "0")}`,
      author: "테스트 작성자",
      body: offset === 0 ? `첫 페이지 ${i}` : "두 번째 페이지 댓글",
      createdAt: new Date().toISOString(),
      mine: false,
    }));
    try {
      await route.fulfill({
        json: {
          likes: 0,
          liked: false,
          saved: false,
          ownRecipe: true,
          comments,
        },
      });
    } catch {}
  });
  await page.goto(`/recipes/community/${row.id}`);
  const panel = page.getByRole("region", { name: "레시피 반응과 댓글" });
  await expect(panel.getByText("첫 페이지 0", { exact: true })).toBeVisible();
  phase = 1;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await panel.getByRole("button", { name: "다음 댓글", exact: true }).click();
  await expect(
    panel.getByText("두 번째 페이지 댓글", { exact: true }),
  ).toBeVisible();
  release();
  await expect(panel.getByText("첫 페이지 0", { exact: true })).toHaveCount(0);
  phase = 2;
  await panel.getByRole("button", { name: "이전 댓글", exact: true }).click();
  await expect(panel.getByText("첫 페이지 0", { exact: true })).toBeVisible();
});

test("24개 카드 요약은 배치 조회하고 겹치는 포커스 요청을 합친다", async ({
  page,
}) => {
  const owner = await login(page);
  await Promise.all(
    Array.from({ length: 24 }, async (_, i) => {
      const r = await create(page, owner, `배치 요리 ${i}`);
      await visibility(page, owner, r);
    }),
  );
  let batches = 0,
    details = 0;
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  await page.route("**/api/community/summary?*", async (route) => {
    batches++;
    if (batches === 2) await gate;
    await route.continue();
  });
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (
      u.pathname === "/api/community/interactions" &&
      u.searchParams.has("id")
    )
      details++;
  });
  await page.goto("/recipes/community");
  await expect(page.locator('[aria-label="좋아요 수"]')).toHaveCount(24);
  await expect
    .poll(
      async () =>
        await page.locator('[aria-label="좋아요 수"]').allTextContents(),
    )
    .toEqual(Array(24).fill("♡ 0"));
  expect(batches).toBe(1);
  expect(details).toBe(0);
  await page.evaluate(() => {
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("focus"));
  });
  await expect.poll(() => batches).toBe(2);
  expect(details).toBe(0);
  release();
  console.log(
    `PR26 24 cards: initial=1; overlapping two focus total=${batches}; detail reads=${details}`,
  );
  batches = 0;
  await page.reload();
  await expect
    .poll(
      async () =>
        await page.locator('[aria-label="좋아요 수"]').allTextContents(),
    )
    .toEqual(Array(24).fill("♡ 0"));
  expect(batches).toBe(1);
  for (let i = 0; i < 2; i++) {
    const response = page.waitForResponse(
      (r) => new URL(r.url()).pathname === "/api/community/summary",
    );
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await (await response).finished();
    await page.waitForTimeout(100); // Separate completed focus checks in the measurement.
  }
  expect(batches).toBe(3);
  expect(details).toBe(0);
  console.log(`PR26 24 cards: separate completed two focus total=${batches}`);
});

test("좋아요·저장은 지연 중 즉시 표시하고 실패 시 복원한다", async ({
  page,
}) => {
  const a = await login(page);
  const row = await visibility(page, a, await create(page, a));
  await login(page, "b@hankki.test");
  await page.goto(`/recipes/community/${row.id}`);
  const panel = page.getByRole("region", { name: "레시피 반응과 댓글" });
  await expect(
    panel.getByRole("button", { name: "좋아요", exact: true }),
  ).toBeEnabled();
  let release!: () => void;
  let gate = new Promise<void>((r) => {
    release = r;
  });
  let fail = false,
    posts = 0;
  await page.route("**/api/community/interactions", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    posts++;
    await gate;
    if (fail) await route.fulfill({ status: 503, json: {} });
    else await route.continue();
  });
  const start = Date.now();
  await panel
    .getByRole("button", { name: "좋아요", exact: true })
    .evaluate((el: HTMLButtonElement) => {
      el.click();
    });
  await expect(
    panel.getByRole("button", { name: "좋아요 취소", exact: true }),
  ).toBeEnabled();
  await expect(panel.getByText("좋아요 1개", { exact: true })).toBeVisible();
  await expect(
    panel.getByText("서버에 반영 중이에요. 아직 완료되지 않았어요."),
  ).toBeVisible();
  console.log(
    `PR26 like optimistic visible=${Date.now() - start}ms; server held`,
  );
  release();
  await expect(panel).toHaveAttribute("aria-busy", "false");
  await expect(
    panel.getByRole("button", { name: "좋아요 취소", exact: true }),
  ).toBeEnabled();
  expect(posts).toBe(1);
  gate = new Promise<void>((r) => {
    release = r;
  });
  fail = true;
  const saveStart = Date.now();
  await panel
    .getByRole("button", { name: "＋ 내 레시피에 저장", exact: true })
    .click();
  await expect(
    panel.getByRole("button", { name: "저장 선택 · 확인 중", exact: true }),
  ).toBeEnabled();
  console.log(
    `PR26 save optimistic visible=${Date.now() - saveStart}ms; server held`,
  );
  release();
  await expect(panel).toHaveAttribute("aria-busy", "false");
  await expect(
    panel.getByRole("button", { name: "＋ 내 레시피에 저장", exact: true }),
  ).toBeEnabled();
  await expect(
    panel.getByRole("button", { name: "다시 시도", exact: true }),
  ).toBeVisible();
  expect(posts).toBe(2);
});

test("버튼 반응 측정: POST 500ms·재조회 200ms 지연", async ({ page }) => {
  const a = await login(page);
  const row = await visibility(page, a, await create(page, a));
  await login(page, "b@hankki.test");
  await page.goto(`/recipes/community/${row.id}`);
  const panel = page.getByRole("region", { name: "레시피 반응과 댓글" });
  await expect(
    panel.getByRole("button", { name: "좋아요", exact: true }),
  ).toBeEnabled();
  await page.route("**/api/community/interactions*", async (route) => {
    await new Promise((r) =>
      setTimeout(r, route.request().method() === "POST" ? 500 : 200),
    );
    await route.continue();
  });
  for (const name of ["좋아요", "＋ 내 레시피에 저장"]) {
    const result = await panel
      .getByRole("button", { name, exact: true })
      .evaluate(
        (el: HTMLButtonElement) =>
          new Promise<{ visible: number; settled: number }>(
            (resolve, reject) => {
              const start = performance.now();
              let visible = 0;
              el.click();
              const check = () => {
                const now = performance.now();
                if (!visible && el.getAttribute("aria-pressed") === "true")
                  visible = now - start;
                if (
                  visible &&
                  el
                    .closest(".community-reactions")
                    ?.getAttribute("aria-busy") !== "true" &&
                  !el.disabled
                )
                  return resolve({ visible, settled: now - start });
                if (now - start > 10000) return reject(Error("sync timeout"));
                requestAnimationFrame(check);
              };
              requestAnimationFrame(check);
            },
          ),
      );
    console.log(
      `PR26 timing ${name}: ${JSON.stringify(result)} (local delayed fixture, rAF DOM observation)`,
    );
  }
});

test("PR27 버튼별 500ms·2초 지연 반응 및 비활성 시간 측정", async ({
  page,
}) => {
  const a = await login(page);
  const row = await visibility(page, a, await create(page, a));
  await login(page, "b@hankki.test");
  await page.goto(`/recipes/community/${row.id}`);
  const panel = page.getByRole("region", { name: "레시피 반응과 댓글" });
  await expect(
    panel.getByRole("button", { name: "좋아요", exact: true }),
  ).toBeEnabled();
  let delay = 500;
  await page.route("**/api/community/interactions*", async (route) => {
    await new Promise((r) =>
      setTimeout(r, route.request().method() === "POST" ? delay : 200),
    );
    await route.continue();
  });
  for (delay of [500, 2000])
    for (const kind of ["like", "save"]) {
      const button =
        kind === "like"
          ? panel.getByRole("button", { name: /^좋아요( 취소)?$/ })
          : panel.locator(".public-save-button");
      const result = await button.evaluate(
        (el: HTMLButtonElement) =>
          new Promise<{ visible: number; settled: number; disabled: number }>(
            (resolve, reject) => {
              const start = performance.now(),
                target = el.getAttribute("aria-pressed") !== "true";
              let visible = 0,
                disabled = 0,
                last = start;
              el.click();
              const check = () => {
                const now = performance.now();
                if (el.disabled) disabled += now - last;
                last = now;
                if (
                  !visible &&
                  el.getAttribute("aria-pressed") === String(target)
                )
                  visible = now - start;
                const region = el.closest(".community-reactions")!;
                const pending = region.hasAttribute("aria-busy")
                  ? region.getAttribute("aria-busy") === "true"
                  : el.disabled;
                if (visible && !pending)
                  return resolve({ visible, settled: now - start, disabled });
                if (now - start > 15000) return reject(Error("sync timeout"));
                requestAnimationFrame(check);
              };
              requestAnimationFrame(check);
            },
          ),
      );
      console.log(`PR27 ${delay}ms ${kind}: ${JSON.stringify(result)}`);
    }
});

for (const delay of [500, 2000])
  test(`PR27 연속 의도·독립 처리 ${delay}ms`, async ({ page }) => {
    const a = await login(page);
    const row = await visibility(page, a, await create(page, a));
    await login(page, "b@hankki.test");
    await page.goto(`/recipes/community/${row.id}`);
    const panel = page.getByRole("region", { name: "레시피 반응과 댓글" });
    await expect(
      panel.getByRole("button", { name: "좋아요", exact: true }),
    ).toBeEnabled();
    const actions: string[] = [];
    await page.route("**/api/community/interactions", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      const action = route.request().postDataJSON().action;
      actions.push(action);
      await new Promise((r) => setTimeout(r, delay));
      if (delay === 2000 && action === "save")
        await route.fulfill({ status: 503, json: {} });
      else await route.continue();
    });
    await panel
      .getByRole("button", { name: "좋아요", exact: true })
      .evaluate((el: HTMLButtonElement) => {
        el.click();
        el.click();
        el.click();
      });
    await panel
      .locator(".public-save-button")
      .evaluate((el: HTMLButtonElement) => {
        el.click();
        el.click();
      });
    await expect(
      panel.getByRole("button", { name: "좋아요 취소", exact: true }),
    ).toBeEnabled();
    await expect(panel.locator(".public-save-button")).toBeEnabled();
    await expect(panel.locator(".public-save-button")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    await expect(panel).toHaveAttribute("aria-busy", "false", {
      timeout: 15000,
    });
    const state = await (
      await page.request.get(`/api/community/interactions?id=${row.id}`)
    ).json();
    expect(state.liked).toBe(true);
    expect(state.saved).toBe(false);
    expect(actions.filter((a) => a === "like" || a === "unlike")).toEqual([
      "like",
    ]);
    expect(actions.filter((a) => a === "save" || a === "unsave")).toEqual([
      "save",
      "unsave",
    ]);
  });

test("PR27 재조회 중 새 취소 의도는 이전 결과에 덮이지 않는다", async ({
  page,
}) => {
  const a = await login(page);
  const row = await visibility(page, a, await create(page, a));
  await login(page, "b@hankki.test");
  await page.goto(`/recipes/community/${row.id}`);
  const panel = page.getByRole("region", { name: "레시피 반응과 댓글" });
  await expect(
    panel.getByRole("button", { name: "좋아요", exact: true }),
  ).toBeEnabled();
  let reads = 0,
    release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  await page.route("**/api/community/interactions?*", async (route) => {
    reads++;
    if (reads === 1) {
      const old = await route.fetch();
      await gate;
      try {
        await route.fulfill({ response: old });
      } catch {}
    } else await route.continue();
  });
  await panel.getByRole("button", { name: "좋아요", exact: true }).click();
  await expect.poll(() => reads).toBe(1);
  await panel.getByRole("button", { name: "좋아요 취소", exact: true }).click();
  await expect(panel).toHaveAttribute("aria-busy", "false");
  release();
  await expect(panel.getByText("좋아요 0개", { exact: true })).toBeVisible();
});

test("PR27 계정 변경은 미전송 의도를 폐기하고 이전 사용자 결과를 표시하지 않는다", async ({
  page,
  context,
}) => {
  const a = await login(page);
  const row = await visibility(page, a, await create(page, a));
  await login(page, "b@hankki.test");
  await page.goto(`/recipes/community/${row.id}`);
  const panel = page.getByRole("region", { name: "레시피 반응과 댓글" });
  await expect(
    panel.getByRole("button", { name: "좋아요", exact: true }),
  ).toBeEnabled();
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  let acknowledged!: () => void;
  const ack = new Promise<void>((r) => {
    acknowledged = r;
  });
  let writes = 0;
  let committed = false;
  await page.route("**/api/community/interactions", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    writes++;
    const response = await route.fetch();
    committed = true;
    await gate;
    try {
      await route.fulfill({ response });
    } catch {
    } finally {
      acknowledged();
    }
  });
  await panel
    .getByRole("button", { name: "좋아요", exact: true })
    .evaluate((el: HTMLButtonElement) => {
      el.click();
      el.click();
    });
  await expect.poll(() => writes).toBe(1);
  await expect.poll(() => committed).toBe(true);
  const other = await context.newPage();
  await login(other, "a@hankki.test");
  await page.bringToFront();
  await expect(panel.locator(".public-save-button")).toHaveCount(0);
  release();
  await ack; // A committed write can outlive an aborted browser response after identity changes.
  await page.goto(`/recipes/community/${row.id}`);
  await expect(
    page.getByRole("button", { name: "좋아요", exact: true }),
  ).toBeVisible();
  const state = await (
    await page.request.get(`/api/community/interactions?id=${row.id}`)
  ).json();
  expect(state.liked).toBe(false);
  expect(state.likes).toBe(1);
  expect(writes).toBe(1);
  await other.close();
});

test("PR27 저장의 새 의도가 좋아요 실패 안내를 지우지 않는다", async ({
  page,
}) => {
  const a = await login(page);
  const row = await visibility(page, a, await create(page, a));
  await login(page, "b@hankki.test");
  await page.goto(`/recipes/community/${row.id}`);
  const panel = page.getByRole("region", { name: "레시피 반응과 댓글" });
  await expect(
    panel.getByRole("button", { name: "좋아요", exact: true }),
  ).toBeEnabled();
  let release!: () => void;
  const gate = new Promise<void>((r) => {
    release = r;
  });
  await page.route("**/api/community/interactions", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    if (route.request().postDataJSON().action === "like")
      await route.fulfill({ status: 503, json: {} });
    else {
      await gate;
      await route.continue();
    }
  });
  await panel.getByRole("button", { name: "좋아요", exact: true }).click();
  await panel.locator(".public-save-button").click();
  await expect(
    panel.getByRole("status").filter({ hasText: "좋아요 처리 결과" }),
  ).toBeVisible();
  await panel.locator(".public-save-button").click();
  release();
  await expect(panel).toHaveAttribute("aria-busy", "false");
  await expect(
    panel.getByRole("status").filter({ hasText: "좋아요 처리 결과" }),
  ).toBeVisible();
  const state = await (
    await page.request.get(`/api/community/interactions?id=${row.id}`)
  ).json();
  expect(state.liked).toBe(false);
  expect(state.saved).toBe(false);
});
