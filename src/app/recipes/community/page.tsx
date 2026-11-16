import { CommunityRecipes } from "@/components/community-recipes";
export const metadata = {
  title: "공개 레시피 | 한끼",
  description: "한끼 요리사들이 직접 공개한 레시피를 찾아보세요.",
};
export default function Page() {
  return <CommunityRecipes />;
}
