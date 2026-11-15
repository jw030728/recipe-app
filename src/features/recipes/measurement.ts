// Display-only policy. Never feed these labels back into serving calculations.
export const MEASUREMENT_POLICY = {
  fractionRelativeError: 0.002,
  fractionAbsoluteError: 0.001,
  decimalRelativeError: 0.0005,
  volumeRelativeError: 0.02,
  volumeAbsoluteErrorMl: 0.5,
  // Below a quarter cup, mL avoids awkward 1/6-cup readings after scaling.
  smallCupThreshold: 1 / 4,
} as const;

// NIST SP 811 B.9: US customary cup, NOT the 240 mL nutrition-label cup.
export const CUP_MILLILITERS = {
  usCustomary: 236.5882,
  koreanMeasure: 200,
} as const;
export type MeasurementBasis = { cupMilliliters?: number };
export type MeasurementDisplay = {
  text: string;
  equivalent?: string;
  approximate: boolean;
};
type Amount = { text: string; value: number; approximate: boolean };
const fractions = [
  [1 / 8, "⅛"],
  [1 / 4, "¼"],
  [1 / 3, "⅓"],
  [3 / 8, "⅜"],
  [1 / 2, "½"],
  [5 / 8, "⅝"],
  [2 / 3, "⅔"],
  [3 / 4, "¾"],
  [7 / 8, "⅞"],
] as const;
const countUnits = new Set(["개", "쪽", "장", "대"]);
const cupUnits = new Map([
  ["미국컵", CUP_MILLILITERS.usCustomary],
  ["US cup", CUP_MILLILITERS.usCustomary],
  ["한국 계량컵", CUP_MILLILITERS.koreanMeasure],
  ["한국식 계량컵", CUP_MILLILITERS.koreanMeasure],
]);
const isCup = (unit: string) =>
  cupUnits.has(unit) || unit === "컵" || unit === "cup";
const visibleUnit = (unit: string) =>
  isCup(unit) ? "컵" : unit === "ml" ? "mL" : unit;
const positive = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

export function sameMeasurement(a: number, b: number): boolean {
  return (
    a === b ||
    Math.abs(a - b) <= Number.EPSILON * 8 * Math.max(Math.abs(a), Math.abs(b))
  );
}
export function withinMeasurementError(
  original: number,
  displayed: number,
  relative: number,
  absolute = Infinity,
): boolean {
  return (
    positive(original) &&
    positive(displayed) &&
    (sameMeasurement(original, displayed) ||
      (Math.abs(original - displayed) <= absolute &&
        Math.abs(original - displayed) / original <= relative))
  );
}

function decimal(value: number, volume = false): Amount {
  // Whole mL only under BOTH limits. Tiny positive amounts can never become zero.
  const whole = Math.round(value);
  if (
    volume &&
    withinMeasurementError(
      value,
      whole,
      MEASUREMENT_POLICY.volumeRelativeError,
      MEASUREMENT_POLICY.volumeAbsoluteErrorMl,
    )
  )
    return {
      text: String(whole),
      value: whole,
      approximate: !sameMeasurement(value, whole),
    };
  const rounded = Math.round(value * 1000) / 1000;
  const significant = Number(value.toPrecision(6));
  const result = withinMeasurementError(
    value,
    rounded,
    MEASUREMENT_POLICY.decimalRelativeError,
  )
    ? rounded
    : withinMeasurementError(
          value,
          significant,
          MEASUREMENT_POLICY.decimalRelativeError,
        )
      ? significant
      : value;
  return {
    text: String(result),
    value: result,
    approximate: !sameMeasurement(value, result),
  };
}

function kitchenNumber(value: number, allowFractions: boolean): Amount {
  if (!allowFractions || !Number.isSafeInteger(Math.floor(value)))
    return decimal(value);
  const whole = Math.floor(value);
  // Include the next integer but never snap a small positive amount to zero.
  const candidates = [
    ...fractions.map(([part, glyph]) => ({
      value: whole + part,
      text: `${whole || ""}${glyph}`,
    })),
    { value: whole, text: String(whole) },
    { value: whole + 1, text: String(whole + 1) },
  ]
    .filter((candidate) =>
      withinMeasurementError(
        value,
        candidate.value,
        MEASUREMENT_POLICY.fractionRelativeError,
        MEASUREMENT_POLICY.fractionAbsoluteError,
      ),
    )
    .sort((a, b) => Math.abs(a.value - value) - Math.abs(b.value - value));
  const candidate = candidates[0];
  return candidate
    ? { ...candidate, approximate: !sameMeasurement(value, candidate.value) }
    : decimal(value);
}

function label(amount: Amount, unit: string, naturalCount = true): string {
  if (
    naturalCount &&
    countUnits.has(unit) &&
    amount.text.endsWith("½") &&
    Math.floor(amount.value) > 0
  )
    return `${Math.floor(amount.value)}${unit} 반`;
  return `${amount.text}${unit}`;
}
function prefixed(text: string, approximate: boolean): string {
  return `${approximate ? "약 " : ""}${text}`;
}

function cupBasis(unit: string, basis?: MeasurementBasis): number | undefined {
  // Explicit provenance overrides defaults. Invalid explicit metadata must NOT be guessed.
  if (basis && "cupMilliliters" in basis)
    return positive(basis.cupMilliliters) ? basis.cupMilliliters : undefined;
  return cupUnits.get(unit);
}

export function formatMeasurement(
  quantity: unknown,
  originalUnit: string,
  basis?: MeasurementBasis,
): MeasurementDisplay {
  const unit = visibleUnit(originalUnit);
  if (typeof quantity === "string")
    return { text: `${quantity}${unit ? ` ${unit}` : ""}`, approximate: false };
  if (quantity === null || quantity === undefined)
    return {
      text: `수량 미기재${unit ? ` · ${unit}` : ""}`,
      approximate: false,
    };
  const range =
    quantity &&
    typeof quantity === "object" &&
    "min" in quantity &&
    "max" in quantity &&
    positive(quantity.min) &&
    positive(quantity.max) &&
    quantity.min <= quantity.max
      ? quantity
      : null;
  if (!positive(quantity) && !range) {
    // Malformed data is visible as source data, never presented as a usable zero/negative dose.
    let raw: string;
    try {
      raw =
        typeof quantity === "object"
          ? JSON.stringify(quantity)
          : String(quantity);
    } catch {
      raw = "원문 수량";
    }
    return {
      text: `수량 확인 필요${unit ? ` · ${unit}` : ""}`,
      equivalent: `원문: ${raw}`,
      approximate: false,
    };
  }
  const values = range
    ? ([range.min, range.max] as number[])
    : [quantity as number];
  const capacity = isCup(originalUnit)
    ? cupBasis(originalUnit, basis)
    : undefined;
  const volumes = capacity ? values.map((value) => value * capacity) : [];
  const convertible = volumes.length > 0 && volumes.every(positive);
  const approximateCupBasis =
    !(basis && "cupMilliliters" in basis) &&
    cupUnits.get(originalUnit) === CUP_MILLILITERS.usCustomary;
  if (
    convertible &&
    values.some((value) => value < MEASUREMENT_POLICY.smallCupThreshold)
  ) {
    const amounts = volumes.map((value) => decimal(value, true));
    const approximate =
      approximateCupBasis || amounts.some((amount) => amount.approximate);
    return {
      text: prefixed(
        `${amounts.map((amount) => amount.text).join("~")}mL`,
        approximate,
      ),
      approximate,
    };
  }
  const amounts = values.map((value) =>
    kitchenNumber(value, unit !== "g" && unit !== "mL"),
  );
  const approximate = amounts.some((amount) => amount.approximate);
  const text = range
    ? `${amounts.map((amount) => amount.text).join("~")}${unit}`
    : label(amounts[0], unit);
  let equivalent: string | undefined;
  let equivalentApproximate = false;
  if (convertible) {
    // Each bound uses the ACTUAL scaled input, never the displayed fraction.
    const ml = volumes.map((value) => decimal(value, true));
    equivalentApproximate =
      approximateCupBasis || ml.some((amount) => amount.approximate);
    equivalent = prefixed(
      `${ml.map((amount) => amount.text).join("~")}mL`,
      equivalentApproximate,
    );
  }
  return {
    text: prefixed(text, approximate),
    equivalent,
    approximate: approximate || equivalentApproximate,
  };
}

export function formatIngredientQuantity(
  quantity: unknown,
  unit: string,
  basis?: MeasurementBasis,
): string {
  const display = formatMeasurement(quantity, unit, basis);
  return `${display.text}${display.equivalent ? `(${display.equivalent})` : ""}`;
}

// Presentation adapter for existing audited prose/equipment/source titles only.
// Source data and cooking instructions are never rewritten.
export function measurementProse(text: string): string {
  return text
    .replace(/미국식 계량컵|한국식 계량컵|한국 계량컵/g, "계량컵")
    .replace(/미국컵|US cup/g, "컵")
    .replace(/(\d)ml\b/g, "$1mL");
}
