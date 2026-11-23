import { MobileNavigation } from "@/components/mobile-navigation";
import Script from "next/script";
import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./mobile-completion.css";
import { AccountProvider } from "@/components/account-provider";

export const metadata: Metadata = {
  title: "한끼 | 오늘의 작은 요리 생활",
  description:
    "내 냉장고 재료로 찾는 오늘의 한 끼. 레시피를 살펴보고 나만의 요리 생활을 시작하세요.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#faf9f5",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko">
      <body>
        <Script
          id="recipe-leave-guard"
          strategy="beforeInteractive"
        >{`window.addEventListener('popstate',function(event){window.__hankkiRecipeLeave?.(event)},true);`}</Script>
        <AccountProvider>
          {children}
          <MobileNavigation />
        </AccountProvider>
      </body>
    </html>
  );
}
