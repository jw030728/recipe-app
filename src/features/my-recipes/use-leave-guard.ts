"use client";
import { useEffect, useRef } from "react";
declare global {
  interface Window {
    __hankkiRecipeLeave?: (event: PopStateEvent) => void;
  }
}
export function useLeaveGuard(dirty: boolean) {
  const dirtyRef = useRef(dirty);
  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);
  useEffect(() => {
    const field = "hankkiHistoryIndex";
    const push = history.pushState.bind(history),
      replace = history.replaceState.bind(history);
    let index =
      typeof history.state?.[field] === "number" ? history.state[field] : 0;
    replace({ ...history.state, [field]: index }, "");
    history.pushState = (data, title, url) => {
      index++;
      push({ ...data, [field]: index }, title, url);
    };
    history.replaceState = (data, title, url) =>
      replace({ ...data, [field]: index }, title, url);
    let restoring = false;
    const prompt = () =>
      confirm(
        "저장하지 않은 내용이 있어요. 임시 저장 상태를 확인한 뒤 이동해 주세요. 이동할까요?",
      );
    const navigation = (window as unknown as { navigation?: EventTarget })
      .navigation;
    let allowedTraversal = false;
    const navigate = (event: Event) => {
      const e = event as Event & { navigationType?: string };
      if (e.navigationType !== "traverse" || !e.cancelable || !dirtyRef.current)
        return;
      if (!prompt()) e.preventDefault();
      else allowedTraversal = true;
    };
    navigation?.addEventListener("navigate", navigate);
    const pop = (e: PopStateEvent) => {
      if (allowedTraversal) {
        allowedTraversal = false;
        index = e.state?.[field] ?? index;
        return;
      }
      if (restoring) {
        restoring = false;
        return;
      }
      const next =
        typeof e.state?.[field] === "number" ? e.state[field] : index - 1;
      if (dirtyRef.current && !prompt()) {
        e.stopImmediatePropagation();
        restoring = true;
        history.go(index - next || 1);
      } else index = next;
    };
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.(
        "a[href]",
      ) as HTMLAnchorElement | null;
      if (
        !dirtyRef.current ||
        !a ||
        a.download ||
        a.target === "_blank" ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        e.altKey ||
        a.href === location.href
      )
        return;
      if (!prompt()) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    const unload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.__hankkiRecipeLeave = pop;
    document.addEventListener("click", click, true);
    window.addEventListener("beforeunload", unload);
    return () => {
      navigation?.removeEventListener("navigate", navigate);
      history.pushState = push;
      history.replaceState = replace;
      if (window.__hankkiRecipeLeave === pop) delete window.__hankkiRecipeLeave;
      document.removeEventListener("click", click, true);
      window.removeEventListener("beforeunload", unload);
    };
  }, []);
}
