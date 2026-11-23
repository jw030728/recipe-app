"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import type { AccountSnapshot, UserAction } from "@/features/account/types";

type State = {
  status: "loading" | "guest" | "authenticated" | "error";
  data: AccountSnapshot | null;
  message: string;
};
type AccountContext = State & {
  identity: string | null;
  busy: boolean;
  refresh(): Promise<void>;
  mutate(action: UserAction): Promise<boolean>;
  logout(): Promise<void>;
};
const Context = createContext<AccountContext | null>(null);
const initial: State = { status: "loading", data: null, message: "" };

export function AccountProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [identity, setIdentity] = useState<string | null>(null);
  const generation = useRef(0);
  const flight = useRef<Promise<void> | null>(null);
  const pending = useRef(false);
  const knownUserId = useRef<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  const invalidate = useCallback(() => {
    ++generation.current;
    flight.current = null;
    controller.current?.abort();
  }, []);

  const refresh = useCallback((): Promise<void> => {
    if (flight.current) return flight.current;
    const task = (async () => {
      const version = ++generation.current;
      controller.current?.abort();
      const abort = new AbortController();
      controller.current = abort;
      pending.current = false;
      setBusy(false);
      // Keep an already verified identity mounted during background checks.
      // Auth identity changes invalidate and clear synchronously in the subscription.
      if (!knownUserId.current) setState(initial);
      try {
        createSupabaseBrowserClient(); // Explicitly configured clients only; no silent null.
      } catch {
        setState({ status: "guest", data: null, message: "" });
        return;
      }
      const hadSessionCookie = document.cookie
        .split(";")
        .some((part) => /^\s*sb-.*-auth-token(?:\.\d+)?=/.test(part));
      try {
        const response = await fetch("/api/user-data", {
          cache: "no-store",
          signal: abort.signal,
        });
        const data = await response.json();
        if (generation.current !== version) return;
        if (response.status === 401) {
          const expired = !!knownUserId.current || hadSessionCookie;
          knownUserId.current = null;
          setIdentity(null);
          setState({
            status: "guest",
            data: null,
            message: expired
              ? "세션이 만료되었어요. 다시 로그인해 주세요."
              : "",
          });
        } else if (!response.ok)
          setState({
            status: "error",
            data: null,
            message: data.message || "계정 데이터를 불러오지 못했어요.",
          });
        else {
          knownUserId.current = data.user.id;
          setIdentity(data.user.id);
          setState({ status: "authenticated", data, message: "" });
        }
      } catch {
        if (generation.current === version && !abort.signal.aborted)
          setState({
            status: "error",
            data: null,
            message: "계정 연결을 확인하지 못했어요. 다시 시도해 주세요.",
          });
      }
    })();
    flight.current = task;
    void task.finally(() => {
      if (flight.current === task) flight.current = null;
    });
    return task;
  }, []);

  useEffect(() => {
    let subscription: { unsubscribe(): void } | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Supabase callbacks must not await more Auth calls while the SDK lock is held.
    try {
      const client = createSupabaseBrowserClient();
      subscription = client.auth.onAuthStateChange((event, session) => {
        if (event === "INITIAL_SESSION") return;
        const changed =
          event === "SIGNED_OUT" ||
          (!!session && session.user.id !== knownUserId.current);
        if (changed) {
          knownUserId.current = null;
          setIdentity(null);
          invalidate();
          setState(initial);
        } else if (pending.current) return;
        clearTimeout(timer);
        timer = setTimeout(() => {
          void refresh();
        }, 0);
      }).data.subscription;
    } catch {
      /* Missing configuration keeps guest mode available. */
    }
    timer = setTimeout(() => {
      void refresh();
    }, 0);
    const onFocus = () => {
      if (pending.current) return;
      void refresh();
    };
    window.addEventListener("focus", onFocus);
    return () => {
      invalidate();
      subscription?.unsubscribe();
      clearTimeout(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh, invalidate]);

  const mutate = useCallback(
    async (action: UserAction) => {
      if (state.status !== "authenticated" || !state.data || pending.current)
        return false;
      const owner = state.data.user.id;
      const version = generation.current;
      pending.current = true;
      setBusy(true);
      try {
        const response = await fetch("/api/user-data", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          body: JSON.stringify({ ...action, expectedUserId: owner }),
        });
        const data = await response.json();
        if (generation.current !== version) return false;
        if (!response.ok) {
          if (response.status === 401 || data.code === "account_changed") {
            knownUserId.current = null;
            setIdentity(null);
            setState({ status: "error", data: null, message: data.message });
          } else
            setState((current) => ({
              ...current,
              message:
                data.message || "변경을 저장하지 못했어요. 다시 시도해 주세요.",
            }));
          return false;
        }
        if (data.user.id !== owner) {
          void refresh();
          return false;
        }
        setState({ status: "authenticated", data, message: "" });
        return true;
      } catch {
        if (generation.current === version)
          setState((current) => ({
            ...current,
            message:
              "저장 결과를 확인하지 못했어요. 다시 시도해 주세요. 브라우저 원본은 유지됩니다.",
          }));
        return false;
      } finally {
        if (generation.current === version) {
          pending.current = false;
          setBusy(false);
        }
      }
    },
    [state, refresh],
  );

  const logout = useCallback(async () => {
    if (pending.current) return;
    setBusy(true);
    try {
      const { error } = await createSupabaseBrowserClient().auth.signOut({
        scope: "local",
      });
      if (error) throw error;
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- Full reload clears the previous account from all client memory.
      window.location.assign("/"); // Clear all in-memory account data on logout.
    } catch {
      setState((current) => ({
        ...current,
        message: "로그아웃하지 못했어요. 연결을 확인하고 다시 시도해 주세요.",
      }));
      setBusy(false);
    }
  }, []);

  return (
    <Context.Provider
      value={{
        ...state,
        identity,
        busy,
        refresh,
        mutate,
        logout,
      }}
    >
      {children}
    </Context.Provider>
  );
}

export function useAccount() {
  const value = useContext(Context);
  if (!value) throw new Error("AccountProvider is required");
  return value;
}
