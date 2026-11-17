import type { Recipe } from "@/features/recipes/types";
import type { ServingSelection } from "@/features/recipes/servings";
export type Turn = { question: string; answer: string };
export type AssistantInput = {
  recipeId: string;
  servings: ServingSelection;
  question: string;
  history: Turn[];
};
export type AssistantContext = AssistantInput & { recipe: Recipe };
export type AssistantResult = {
  answer: string;
  mode: "mock" | "live";
  usage: { inputTokens: number; outputTokens: number; costMicros: number };
};
export interface CookingProvider {
  readonly mode: AssistantResult["mode"];
  respond(context: AssistantContext): Promise<AssistantResult>;
}
// A live provider must atomically reserve a per-user UTC-day slot in shared storage,
// then record actual usage. In-memory counters cannot enforce cross-device limits.
export interface UsageLedger {
  reserve(
    userId: string,
    requestId: string,
    dailyLimit: number,
  ): Promise<{ allowed: boolean; reservationId: string }>;
  complete(
    reservationId: string,
    usage: AssistantResult["usage"],
  ): Promise<void>;
}
export function parseAssistantInput(value: unknown): AssistantInput {
  if (!value || typeof value !== "object")
    throw new Error("질문을 확인해 주세요.");
  const v = value as Record<string, unknown>;
  if (
    typeof v.recipeId !== "string" ||
    v.recipeId.length > 100 ||
    ![1, 2, 4].includes(v.servings as number) ||
    typeof v.question !== "string" ||
    !v.question.trim() ||
    v.question.length > 300 ||
    !Array.isArray(v.history) ||
    v.history.length > 4
  )
    throw new Error("질문은 1~300자, 인분은 1·2·4 중 선택해 주세요.");
  const history = v.history.map((t: unknown) => {
    if (!t || typeof t !== "object")
      throw new Error("대화 형식을 확인해 주세요.");
    const turn = t as Record<string, unknown>;
    if (
      typeof turn.question !== "string" ||
      turn.question.length > 300 ||
      typeof turn.answer !== "string" ||
      turn.answer.length > 12000
    )
      throw new Error("대화 길이를 확인해 주세요.");
    return { question: turn.question, answer: turn.answer };
  });
  return {
    recipeId: v.recipeId,
    servings: v.servings as ServingSelection,
    question: v.question.trim(),
    history,
  };
}
