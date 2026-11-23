import { ImportError } from "./error";
import { load } from "cheerio";
import {
  newDraft,
  newIngredient,
  newStep,
  type RecipeDraft,
} from "../my-recipes/domain";
import { createIngredientDictionary } from "../ingredients/dictionary";
import { localIngredients } from "../ingredients/data/local-ingredients";
const dictionary = createIngredientDictionary(localIngredients);
const fractions: Record<string, string> = {
  "½": " 1/2",
  "¼": " 1/4",
  "¾": " 3/4",
  "⅓": " 1/3",
  "⅔": " 2/3",
  "⅛": " 1/8",
  "⅜": " 3/8",
  "⅝": " 5/8",
  "⅞": " 7/8",
};
export function text(value: unknown, max = 4000) {
  return typeof value === "string"
    ? load(`<body>${value.slice(0, max * 4)}</body>`)
        .text()
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max)
    : "";
}
function amount(s: string) {
  s = s.trim();
  const mixed = s.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/);
  if (mixed) {
    if (Number(mixed[3]) === 0) return "";
    return String(Number(mixed[1] ?? 0) + Number(mixed[2]) / Number(mixed[3]));
  }
  return /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(s) ? String(Number(s)) : "";
}
export function ingredient(raw: string) {
  raw = text(raw, 500);
  const result = newIngredient();
  result.unit = "";
  result.cupMl = "";
  result.preparation = `원문: ${raw}`.slice(0, 500);
  const normalized = raw
    .replace(/[½¼¾⅓⅔⅛⅜⅝⅞]/g, (c) => fractions[c])
    .replace(/(\d)\s*[-–~]\s*(\d)/g, "$1~$2")
    .replace(/\s*~\s*/g, "~")
    .trim();
  const unitPattern =
    "US\\s*cups?|tablespoons?|tbsp\\.?|teaspoons?|tsp\\.?|cups?|grams?|kilograms?|kg|g|millilit(?:er|re)s?|ml|l|lit(?:er|re)s?|큰술|작은술|숟가락|컵|그램|개|쪽|장|대";
  const scalar = String.raw`(?:\d+(?:\.\d+)?|\.\d+)(?:\s+\d+/\d+|/\d+)?`;
  const m = normalized.match(
    new RegExp(
      `^(.*?)(${scalar}(?:~${scalar})?)\\s*(?:(${unitPattern})(?![A-Za-z]))?(?:\\s+of\\s+|\\s*)(.*)$`,
      "i",
    ),
  );
  let name = raw;
  if (m) {
    let q = m[2].includes("~")
      ? m[2].split("~").map(amount).join("~")
      : amount(m[2]);
    const u = (m[3] ?? "").toLowerCase();
    let unit = "",
      scale = 1;
    if (/^(g|grams?|그램)$/.test(u)) unit = "g";
    else if (/^(kg|kilograms?)$/.test(u)) {
      unit = "g";
      scale = 1000;
    } else if (/^(ml|millilit(?:er|re)s?)$/.test(u)) unit = "mL";
    else if (/^(l|lit(?:er|re)s?)$/.test(u)) {
      unit = "mL";
      scale = 1000;
    } else if (/^(tbsp\.?|tablespoons?|큰술)$/.test(u)) unit = "큰술";
    else if (/^(tsp\.?|teaspoons?|작은술)$/.test(u)) unit = "작은술";
    else if (/^(cups?|us\s*cups?|컵)$/.test(u)) {
      unit = "컵";
      if (/^us/i.test(u)) result.cupMl = "236.5882";
    } else if (["개", "쪽", "장", "대"].includes(u)) unit = u;
    if (q && scale !== 1)
      q = q
        .split("~")
        .map((v) => String(Number(v) * scale))
        .join("~");
    name = [m[1], m[4]]
      .filter(Boolean)
      .join(" ")
      .replace(/\([^)]*optional[^)]*\)|\(선택\)/gi, "")
      .trim();
    if (name) {
      result.quantity = q;
      result.unit = unit;
    }
  }
  if (
    (m && (/[A-Za-z]$/.test(m[1]) || /^%/.test(m[4]))) ||
    /(?:^|\s)-\s*(?:\d|\.\d)/.test(normalized) ||
    /(?:^|\s)(?:oz|ounces?|lb|pounds?|bunch(?:es)?|cans?|pinch(?:es)?|dash(?:es)?)(?:\s|$)/i.test(
      normalized,
    )
  ) {
    name = raw;
    result.quantity = "";
    result.unit = "";
  }
  if (
    result.quantity &&
    result.quantity
      .split("~")
      .some(
        (q) => !Number.isFinite(Number(q)) || Number(q) <= 0 || Number(q) > 1e6,
      )
  ) {
    name = raw;
    result.quantity = "";
    result.unit = "";
  }
  const qualitative = raw.match(/^(.*?)\s*(약간|적당량|취향껏)$/);
  if (qualitative) {
    name = qualitative[1];
    result.quantity = qualitative[2];
    result.unit = "";
  }
  result.name = dictionary.canonicalize(text(name, 80));
  result.optional = /\(\s*(optional|선택)\s*\)/i.test(raw);
  return result;
}
export function duration(value: unknown) {
  if (typeof value !== "string") return "";
  const m = value.match(
    /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i,
  );
  if (!m) return "";
  const n =
    Number(m[1] ?? 0) * 1440 +
    Number(m[2] ?? 0) * 60 +
    Number(m[3] ?? 0) +
    Number(m[4] ?? 0) / 60;
  return Number.isInteger(n) && n > 0 && n <= 1440 ? String(n) : "";
}
function steps(value: unknown, depth = 0): string[] {
  if (depth > 8) return [];
  if (typeof value === "string") return [text(value)];
  if (Array.isArray(value))
    return value.slice(0, 50).flatMap((v) => steps(v, depth + 1));
  if (value && typeof value === "object") {
    const x = value as Record<string, unknown>;
    if (x.itemListElement) return steps(x.itemListElement, depth + 1);
    if (x.text) return steps(x.text, depth + 1);
    if (x["@type"] === "HowToStep" && x.name) return steps(x.name, depth + 1);
  }
  return [];
}
function recipeNodes(value: unknown, depth = 0): Record<string, unknown>[] {
  if (depth > 8) return [];
  if (Array.isArray(value))
    return value.slice(0, 100).flatMap((v) => recipeNodes(v, depth + 1));
  if (!value || typeof value !== "object") return [];
  const x = value as Record<string, unknown>,
    types = Array.isArray(x["@type"]) ? x["@type"] : [x["@type"]];
  if (
    types.some(
      (t) =>
        typeof t === "string" && /^(https?:\/\/schema.org\/)?Recipe$/.test(t),
    )
  )
    return [x];
  return Object.values(x)
    .slice(0, 100)
    .flatMap((v) => recipeNodes(v, depth + 1));
}
export function extractRecipe(html: string, url: string) {
  const $ = load(html);
  let found: Record<string, unknown> | undefined;
  $('script[type="application/ld+json"]')
    .slice(0, 30)
    .each((_i, el) => {
      if (found) return;
      try {
        found = recipeNodes(JSON.parse($(el).text()))[0];
      } catch {}
    });
  const warnings: string[] = [];
  let rawIngredients: string[] = [],
    rawSteps: string[] = [];
  const draft: RecipeDraft = {
    ...newDraft(),
    category: "",
    difficulty: "",
  };
  if (found) {
    const category = text(found.recipeCategory, 100);
    const cuisine = text(found.recipeCuisine, 100);
    const knownCategories = [
      "한식",
      "일식",
      "중식",
      "양식",
      "동남아",
      "간단요리",
      "기타",
    ];
    if (knownCategories.includes(category)) draft.category = category;
    else if (knownCategories.includes(cuisine)) draft.category = cuisine;
    const difficulty = text(found.difficulty, 100);
    if (["초보", "보통", "숙련"].includes(difficulty))
      draft.difficulty = difficulty;
    draft.title = text(found.name, 100);
    draft.description = text(found.description, 2000);
    rawIngredients = Array.isArray(found.recipeIngredient)
      ? found.recipeIngredient.filter((v): v is string => typeof v === "string")
      : [];
    rawSteps = steps(found.recipeInstructions).filter(Boolean);
    draft.minutes = duration(found.totalTime);
  } else {
    $(
      'script,style,nav,footer,aside,form,[role="navigation"],.comments,#comments,.advertisement',
    ).remove();
    const root = $("article").first().length
      ? $("article").first()
      : $("main").first();
    if (!root.length)
      throw new ImportError(
        "레시피 구조를 찾지 못했어요. 원문을 확인하거나 직접 작성해 주세요.",
      );
    draft.description = text(
      $('meta[name="description"]').attr("content"),
      2000,
    );
    draft.title = text(
      root.find("h1").first().text() || $("title").text(),
      100,
    );
    const headings = root.find("h2,h3");
    headings.each((_i, el) => {
      const label = $(el).text().trim(),
        list = $(el).next();
      if (!list.is("ul,ol")) return;
      if (/^(재료|ingredients)(\s|$|\(|:|：)/i.test(label))
        rawIngredients.push(
          ...list
            .children("li")
            .map((_j, li) => text($(li).text(), 500))
            .get(),
        );
      if (
        /^(조리\s*(과정|방법|순서)|만드는\s*(법|방법)|instructions|directions|method)(\s|$|:)/i.test(
          label,
        )
      )
        rawSteps.push(
          ...list
            .children("li")
            .map((_j, li) => text($(li).text()))
            .get(),
        );
    });
    warnings.push(
      "일반 HTML에서 제목 바로 아래 목록만 추출했어요. 광고·본문 누락 여부를 확인하세요.",
    );
  }
  if (!draft.title || (!rawIngredients.length && !rawSteps.length))
    throw new ImportError(
      "충분한 레시피 정보를 찾지 못했어요. 로그인·동적 렌더링·접근 제한 페이지는 지원하지 않을 수 있어요.",
    );
  const yieldValue = found?.recipeYield;
  const yieldText = text(
    Array.isArray(yieldValue)
      ? yieldValue.map((v) => String(v)).join(" · ")
      : typeof yieldValue === "number"
        ? String(yieldValue)
        : yieldValue,
    100,
  );
  const servings = yieldText.match(
    /^(\d+(?:\.\d+)?)(?:\s*(?:인분|servings?|people|portions?))?$/i,
  );
  if (servings && Number(servings[1]) > 0 && Number(servings[1]) <= 1000)
    draft.base_servings = Number(servings[1]);
  else
    warnings.push(
      "원본 기준 인분을 확인하지 못해 임시로 1인분을 선택했어요. 저장 전 확인하세요.",
    );
  const author = found?.author ?? $('meta[name="author"]').attr("content");
  const authorName = (v: unknown): string =>
    typeof v === "string"
      ? v
      : v && typeof v === "object"
        ? text((v as Record<string, unknown>).name, 300)
        : "";
  draft.source = {
    url,
    site: text(
      $('meta[property="og:site_name"]').attr("content") ||
        new URL(url).hostname,
      200,
    ),
    author: text(
      Array.isArray(author)
        ? author.map(authorName).filter(Boolean).join(", ")
        : authorName(author),
      300,
    ),
    yield: yieldText,
    prepTime: text(found?.prepTime, 80),
    cookTime: text(found?.cookTime, 80),
  };
  if (rawIngredients.length > 50 || rawSteps.length > 30)
    warnings.push(
      "최대 재료 50개·단계 30개까지만 가져왔어요. 원문 누락을 확인하세요.",
    );
  rawIngredients = rawIngredients.slice(0, 50).map((v) => text(v, 500));
  rawSteps = rawSteps.slice(0, 30);
  draft.ingredients = rawIngredients.slice(0, 50).map(ingredient);
  if (!draft.ingredients.length)
    draft.ingredients = [{ ...newIngredient(), quantity: "", cupMl: "" }];
  draft.steps = rawSteps
    .slice(0, 30)
    .map((description) => ({ ...newStep(), description }));
  if (!draft.steps.length) draft.steps = [newStep()];
  if (!draft.category || !draft.difficulty)
    warnings.push(
      "추출되지 않은 요리 종류·난이도는 비워 두었어요. 편집기에서 확인 후 선택하세요.",
    );
  warnings.push(
    "원본에 없는 시간·불 세기·주의사항은 만들지 않았어요.",
    "컵 기준이 명시되지 않으면 용량을 추정하지 않아요. 수량이 빈 재료는 직접 계량을 입력하세요.",
    "원본 이미지는 자동 다운로드·복제하지 않아요. 가져온 레시피는 비공개로만 저장해요.",
  );
  if (Buffer.byteLength(JSON.stringify(draft), "utf8") > 160000)
    throw new ImportError(
      "레시피가 너무 길어요. 원문을 보며 나누어 직접 작성해 주세요.",
    );
  const image = found?.image;
  const firstImage = Array.isArray(image) ? image[0] : image;
  const imageUrl =
    typeof firstImage === "string"
      ? firstImage
      : firstImage && typeof firstImage === "object"
        ? ((firstImage as Record<string, unknown>).url ??
          (firstImage as Record<string, unknown>).contentUrl)
        : undefined;
  return {
    draft,
    rawIngredients,
    rawSteps,
    warnings,
    image: text(
      imageUrl || $('meta[property="og:image"]').attr("content"),
      2048,
    ),
    method: found ? "json-ld" : "html",
  };
}
