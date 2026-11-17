import { afterEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { cookingProvider } from "./service";
import { parseAssistantInput } from "./contracts";
import { sampleRecipes } from "@/features/recipes/data/recipes";
const input = {
  recipeId: "kimchi-rice",
  servings: 1 as const,
  question: "현재 인분",
  history: [],
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("defaults to mock without a key and makes no network calls for every supported rule", async () => {
  const network = vi.fn(() => {
    throw new Error("Network forbidden");
  });
  vi.stubGlobal("fetch", network);
  vi.stubEnv("COOKING_ASSISTANT_MODE", "");
  const before = JSON.stringify(sampleRecipes);
  for (const question of [
    "중불과 약불",
    "볶는 시간",
    "익힘",
    "1단계 주의",
    "버터 대체",
    "우유 대체",
    "간장 대체",
    "설탕 대신",
    "생크림 대신",
    "채 썰기",
    "탔어요",
    "알레르기",
    "재료 목록",
    "우주 여행",
  ]) {
    const result = await cookingProvider().respond({
      ...input,
      question,
      recipe: sampleRecipes[0],
    });
    expect(result.mode).toBe("mock");
    expect(result.answer.length).toBeGreaterThan(20);
    expect(result.usage.costMicros).toBe(0);
  }
  expect(network).not.toHaveBeenCalled();
  expect(JSON.stringify(sampleRecipes)).toBe(before);
});
it.each([1, 2, 4] as const)(
  "uses %i servings and authoritative ingredients",
  async (servings) => {
    const result = await cookingProvider().respond({
      ...input,
      servings,
      question: "재료 목록",
      recipe: sampleRecipes[0],
    });
    expect(result.answer).toContain(`${servings}인분`);
    expect(result.answer).toContain("김치");
  },
);
it("never activates a real provider even with a key", () => {
  vi.stubEnv("COOKING_ASSISTANT_MODE", "openai");
  vi.stubEnv("OPENAI_API_KEY", "unused-test");
  expect(() => cookingProvider()).toThrow();
});
it.each(["", " ", "가".repeat(301)])(
  "rejects invalid questions",
  (question) => {
    expect(() => parseAssistantInput({ ...input, question })).toThrow();
  },
);
it("validates history, servings and limits", () => {
  expect(
    parseAssistantInput({ ...input, question: "가".repeat(300) }).question
      .length,
  ).toBe(300);
  for (const bad of [
    { servings: 3 },
    { history: Array(5).fill({ question: "q", answer: "a" }) },
    { history: [null] },
    { history: [{ question: "q", answer: "a".repeat(12001) }] },
  ])
    expect(() => parseAssistantInput({ ...input, ...bad })).toThrow();
});
