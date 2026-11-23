"use client";
import { Suspense, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  BookOpen,
  Refrigerator,
  Bookmark,
  UserRound,
} from "lucide-react";
import {
  navigateHome,
  useHomeLocation,
} from "@/features/navigation/home-location";
import { mobileSection } from "@/features/navigation/mobile";
import "./mobile-navigation.css";
const items = [
  { id: "home", label: "홈", href: "/", icon: Home },
  { id: "recipes", label: "레시피", href: "/?view=recipes", icon: BookOpen },
  { id: "pantry", label: "냉장고", href: "/?view=pantry", icon: Refrigerator },
  { id: "library", label: "보관함", href: "/?view=saved", icon: Bookmark },
  { id: "my", label: "MY", href: "/account", icon: UserRound },
] as const;
export function MobileNavigation() {
  return (
    <Suspense fallback={null}>
      <Navigation />
    </Suspense>
  );
}
function Navigation() {
  const path = usePathname();
  const locationKey = useHomeLocation();
  const search = new URLSearchParams(locationKey.split("?")[1]);
  const active = mobileSection(path, search.get("view"));
  const shell = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => {
      const focused = document.activeElement?.matches("input,textarea,select");
      shell.current?.setAttribute(
        "data-keyboard-open",
        String(
          !!focused && !!viewport && viewport.height < window.innerHeight - 120,
        ),
      );
    };
    const afterFocus = () => queueMicrotask(update);
    update();
    viewport?.addEventListener("resize", update);
    document.addEventListener("focusin", afterFocus);
    document.addEventListener("focusout", afterFocus);
    return () => {
      viewport?.removeEventListener("resize", update);
      document.removeEventListener("focusin", afterFocus);
      document.removeEventListener("focusout", afterFocus);
    };
  }, [active]);
  if (!active) return null;
  return (
    <div className="mobile-navigation-shell" ref={shell}>
      <nav className="mobile-navigation" aria-label="모바일 하단 메뉴">
        {items.map(({ id, label, href, icon: Icon }) => (
          <Link
            key={id}
            href={href}
            prefetch={false}
            onClick={(e) => {
              if (
                e.button === 0 &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.shiftKey &&
                !e.altKey &&
                navigateHome(href)
              ) {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: "instant" });
              }
            }}
            aria-current={active === id ? "page" : undefined}
          >
            <Icon size={22} aria-hidden="true" />
            <span>{label}</span>
          </Link>
        ))}
      </nav>
    </div>
  );
}
