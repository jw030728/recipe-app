import "server-only";
import { mockProvider } from "./mock";
import type { CookingProvider } from "./contracts";
export function cookingProvider(): CookingProvider {
  // Fail closed: setting a key or changing this flag never activates paid calls.
  if ((process.env.COOKING_ASSISTANT_MODE || "mock") !== "mock")
    throw new Error("현재는 체험 모드만 사용할 수 있어요.");
  return mockProvider;
}
