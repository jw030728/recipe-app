"use client";

import { useCallback, useEffect, useState } from "react";

export function useLocalStorage<T>(
  key: string,
  initial: T,
  isValid: (value: unknown) => value is T,
  restore?: (value: T) => T,
  enabled = true,
) {
  const [value, setValue] = useState(initial);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    try {
      const stored = window.localStorage.getItem(key);
      if (stored) {
        const parsed: unknown = JSON.parse(stored);
        if (!isValid(parsed)) return;
        const restored = restore ? restore(parsed) : parsed;
        // 브라우저 저장소는 사용자 또는 확장 프로그램이 수정할 수 있습니다.
        // eslint-disable-next-line react-hooks/set-state-in-effect -- SSR과 첫 렌더를 맞춘 후 저장값을 복원합니다.
        setValue(restored);
        if (restore && JSON.stringify(restored) !== JSON.stringify(parsed)) {
          window.localStorage.setItem(key, JSON.stringify(restored));
        }
      }
    } catch {
      setStorageError(true);
    } finally {
      setReady(true);
    }
  }, [key, isValid, restore, enabled]);

  const update = useCallback(
    (next: T) => {
      setValue(next);
      try {
        window.localStorage.setItem(key, JSON.stringify(next));
      } catch {
        setStorageError(true);
      }
    },
    [key],
  );

  return { value, update, ready: ready && enabled, storageError };
}
