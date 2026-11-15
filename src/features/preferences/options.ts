export const PREFERENCES_VERSION = 1 as const;
export const ALLERGY_NOTICE_VERSION = 1 as const;
export const cuisineOptions = [
  { id: "korean", label: "한식" },
  { id: "japanese", label: "일식" },
  { id: "chinese", label: "중식" },
  { id: "western", label: "양식" },
  { id: "southeast-asian", label: "동남아" },
  { id: "other", label: "기타" },
] as const;
export const skillOptions = [
  { id: "beginner", label: "초보" },
  { id: "intermediate", label: "보통" },
  { id: "advanced", label: "숙련" },
] as const;
export const foodOptions = [
  { id: "rice", label: "밥 요리" },
  { id: "noodles", label: "면 요리" },
  { id: "soup", label: "국·찌개" },
  { id: "salad", label: "샐러드" },
  { id: "meat", label: "고기 요리" },
  { id: "seafood", label: "해산물 요리" },
  { id: "vegetarian", label: "채소 요리" },
  { id: "snack", label: "간식" },
] as const;
