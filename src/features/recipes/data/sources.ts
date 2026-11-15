import type { CookingSource } from "../types";

export const cookingSources: CookingSource[] = [
  {
    id: "nist-cup",
    publisher: "NIST",
    title: "미국컵의 부피 환산 기준",
    url: "https://www.nist.gov/pml/special-publication-811/nist-guide-si-appendix-b-conversion-factors/nist-guide-si-appendix-b9",
  },
  {
    id: "maangchi-kimchi",
    publisher: "Maangchi",
    title: "Kimchi-bokkeumbap",
    url: "https://www.maangchi.com/recipe/kimchi-bokkeumbap",
  },
  {
    id: "maangchi-egg",
    publisher: "Maangchi",
    title: "Gyeranbap · 달걀 프라이 방법",
    url: "https://www.maangchi.com/recipe/gyeranbap",
  },
  {
    id: "barilla-tomato",
    publisher: "Barilla",
    title: "Spaghetti with a Fresh Tomato & Basil Sauce",
    url: "https://www.barilla.com/en-us/recipe/all/barilla-spaghetti-fresh-tomato-basil-sauce",
  },
  {
    id: "barilla-gf",
    publisher: "Barilla",
    title: "Gluten Free Spaghetti With Tomatoes & Basil · 오일 비율",
    url: "https://www.barilla.com/en-gb/recipe/all/spaghetti-with-tomatoes-e-basil",
  },
  {
    id: "goodfood-garlic",
    publisher: "Good Food",
    title: "Spaghetti aglio e olio",
    url: "https://www.bbcgoodfood.com/recipes/spaghetti-aglio-e-olio",
  },
  {
    id: "pasta-pack",
    publisher: "Barilla 제품 표시 · Ocado",
    title: "파스타 100g · 물 1L · 소금 7g 기준",
    url: "https://www.ocado.com/products/barilla-pasta-spaghetti/301674011",
  },
  {
    id: "maangchi-tofu",
    publisher: "Maangchi",
    title: "Dububuchim-yangnyeomjang · 두부 굽기",
    url: "https://www.maangchi.com/recipe/dububuchim-yangnyeomjang",
  },
  {
    id: "kurumi-salad",
    publisher: "Kurumi Hayter",
    title: "Fried Tofu Salad · 채소 분량",
    url: "https://www.kurumicooks.co.uk/recipes-9/fried-tofu-salad",
  },
  {
    id: "kikkoman-dressing",
    publisher: "Kikkoman",
    title: "Soy Sauce Tofu Salad · 드레싱 분량",
    url: "https://www.kikkoman.com/en/cookbook/recipe/00000740.html",
  },
  {
    id: "schwartz-toast",
    publisher: "Schwartz",
    title: "Scrambled Eggs on Toast",
    url: "https://www.schwartz.co.uk/blogs/recipes/scrambled-eggs-on-toast",
  },
  {
    id: "bapsang-rice",
    publisher: "Korean Bapsang · Hyosun Ro",
    title: "Egg Fried Rice (Gyeran Bokkeumbap)",
    url: "https://www.koreanbapsang.com/egg-fried-rice-gyeran-bokkeumbap/",
  },
  {
    id: "fda-eggs",
    publisher: "FDA",
    title: "달걀의 안전한 조리와 살균란",
    url: "https://www.fda.gov/food/buy-store-serve-safe-food/what-you-need-know-about-egg-safety",
  },
  {
    id: "fsa-rice",
    publisher: "Food Standards Agency",
    title: "밥의 보관과 재가열",
    url: "https://www.gov.uk/government/publications/home-food-fact-checker/home-food-fact-checker",
  },
];

export const cookingSourceById = new Map(
  cookingSources.map((source) => [source.id, source]),
);
