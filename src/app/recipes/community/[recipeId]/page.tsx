import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { publicRecipe } from "@/features/community/server";
import { CommunityRecipeDetail } from "@/components/community-recipes";
export const dynamic = "force-dynamic";
export const revalidate = 0;
type Props = { params: Promise<{ recipeId: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { recipeId } = await params;
  try {
    const r = await publicRecipe(recipeId);
    if (!r)
      return {
        title: "레시피를 찾을 수 없어요 | 한끼",
        robots: { index: false, follow: false },
      };
    const title = `${r.document.title} | 한끼`,
      description =
        r.document.description.slice(0, 180) ||
        `${r.author_name}님의 공개 레시피`;
    return {
      title,
      description,
      openGraph: { title, description, type: "article" },
    };
  } catch {
    return {
      title: "레시피 확인 | 한끼",
      robots: { index: false, follow: false },
    };
  }
}
export default async function Page({ params }: Props) {
  const { recipeId } = await params;
  const row = await publicRecipe(recipeId);
  if (!row) notFound();
  return <CommunityRecipeDetail id={recipeId} />;
}
