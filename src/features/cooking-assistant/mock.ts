import type { CookingProvider } from "./contracts";
import { scaledRecipeIngredients } from "@/features/recipes/servings";
import { formatMeasurement } from "@/features/recipes/measurement";
import { formatStepTime, heatLabels } from "@/features/recipes/presentation";
export const mockProvider: CookingProvider = {
  mode: "mock",
  async respond({ question, recipe, servings }) {
    let answer: string;
    if (/알레르|알러지|알러젠/.test(question))
      answer =
        "알레르기 대체재의 안전성을 이 체험 모드에서는 판단할 수 없어요. 제품의 알레르기 표시와 교차 접촉 가능성을 확인하고, 알레르기 유발 재료는 사용하지 마세요. 호흡곤란 등 심한 반응이 있으면 즉시 응급 도움을 요청하세요.";
    else if (/닭|육류|고기|해산물|생선|익힘|익었|익은/.test(question))
      answer =
        "색이나 육즙만으로 안전하게 익었는지 판단하지 마세요. 식품용 온도계로 가장 두꺼운 부분의 중심 온도를 확인하세요. USDA 기준 가금류 74°C, 다진 육류 71°C, 생선 63°C, 소·돼지·양의 통고기 63°C 후 3분 휴식입니다. 조리 시간은 두께·기기에 따라 달라요. 출처: https://www.foodsafety.gov/food-safety-charts/safe-minimum-internal-temperatures";
    else if (/인분|레시피 이름|무슨 요리/.test(question))
      answer = `현재 레시피는 ‘${recipe.title}’, 선택한 분량은 ${servings}인분이에요. 인분을 바꿔도 조리 시간과 불 세기는 자동 환산하지 않아요.`;
    else if (/대체|대신/.test(question)) {
      if (/버터/.test(question))
        answer =
          "볶음용 버터는 향이 약한 식물성 기름을 고려할 수 있지만 풍미가 달라져요. 제과·제빵은 수분과 지방 비율이 달라 같은 양으로 바꿀 수 있다고 보장할 수 없어요.";
      else if (/우유/.test(question))
        answer =
          "무가당 식물성 음료를 고려할 수 있지만 당도·지방·농도가 달라 결과가 달라져요. 콩·견과 등 새로운 알레르기 유발 성분도 확인하세요. 동일 비율 대체는 보장하지 않아요.";
      else if (/간장|설탕/.test(question))
        answer =
          "간장은 제품별 염도, 설탕 대체재는 단맛·수분·가열 특성이 달라요. 동일 비율로 바꾸지 말고 해당 대체재를 사용하는 검증된 레시피를 참고하세요. 장기 보존·제과용 설탕은 단맛 외 역할도 있어요.";
      else
        answer =
          "이 재료의 안전한 대체 비율은 체험 모드에서 안내하지 않아요. 원 레시피나 검증된 대체 레시피를 확인해 주세요.";
    } else if (/재료|목록/.test(question))
      answer =
        `${recipe.title} · ${servings}인분 재료\n` +
        scaledRecipeIngredients(recipe, servings)
          .map((i) => {
            const m = formatMeasurement(i.quantity, i.unit, i.measurement);
            return `${i.name}: ${m.text}${m.equivalent ? ` (${m.equivalent})` : ""}`;
          })
          .join("\n");
    else if (/단계|주의|볶|시간/.test(question)) {
      const number = question.match(/(\d+)\s*단계/);
      const steps = number
        ? recipe.steps.filter((_, i) => i === Number(number[1]) - 1)
        : recipe.steps;
      answer = steps.length
        ? "레시피에 기재된 안내입니다. 작성자 입력은 별도 검증되지 않았으며 상태를 함께 확인하세요.\n" +
          steps
            .map(
              (s) =>
                `${s.title} · ${heatLabels[s.heat.level]} · ${formatStepTime(s)}\n${s.instructions.join(" ")}\n완료 기준: ${s.doneness}\n${s.cautions.join(" ")}`,
            )
            .join("\n\n")
        : "해당 단계가 없어요. 레시피의 단계 번호를 확인해 주세요.";
    } else if (/중불|약불|불 세기/.test(question))
      answer =
        "약불은 부드럽게 천천히 가열할 때, 중불은 그보다 활발하게 가열할 때 사용해요. 기기마다 세기가 달라 손잡이 위치만으로 단정할 수 없어요. 연기가 나거나 재료가 빠르게 타면 불을 낮추고 레시피의 색·질감 기준을 확인하세요.";
    else if (/용어|채 썰|다지|데치/.test(question))
      answer =
        "채 썰기는 가늘고 긴 모양으로, 다지기는 작은 조각으로 써는 뜻이에요. 데치기는 끓는 물에 짧게 익히는 방법이며 시간은 재료와 레시피에 따라 달라요. 칼을 쥐지 않은 손가락을 안으로 접고 안정된 도마를 사용하세요.";
    else if (/탔|타버|실패|짜요|짠맛/.test(question))
      answer =
        "타는 냄새가 나면 우선 불을 끄고 안전을 확인하세요. 탄 부분을 긁어 섞지 마세요. 짠맛은 되돌리기 어려우니 간을 조금씩 추가하세요. 기름에 불이 붙으면 물을 붓지 말고 안전하게 대피해 도움을 요청하세요.";
    else
      answer =
        "체험 모드는 미리 준비한 답변만 제공해요. ‘중불과 약불의 차이’, ‘버터 대체재’, ‘재료 목록’, ‘현재 인분’, ‘1단계 주의사항’, ‘다지기란?’을 질문해 보세요.";
    return {
      answer: answer.slice(0, 12000),
      mode: "mock",
      usage: { inputTokens: 0, outputTokens: 0, costMicros: 0 },
    };
  },
};
