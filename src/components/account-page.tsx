"use client";

import Link from "next/link";
import {
  BookOpen,
  SlidersHorizontal,
  UserRound,
  Upload,
  Download,
  KeyRound,
  LogOut,
  ArrowUpRight,
  type LucideIcon,
} from "lucide-react";
import "./account-page.css";

function MenuCard({
  href,
  icon: Icon,
  title,
  description,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  description: string;
}) {
  return (
    <Link className="account-menu-card" href={href} aria-label={title}>
      <span className="account-menu-icon">
        <Icon size={23} aria-hidden="true" />
      </span>
      <span>
        <strong>{title}</strong>
        <span>{description}</span>
      </span>
      <ArrowUpRight size={18} aria-hidden="true" />
    </Link>
  );
}
import { useEffect, useState } from "react";
import { useAccount } from "./account-provider";
import { localIngredients } from "@/features/ingredients/data/local-ingredients";
import { createIngredientDictionary } from "@/features/ingredients/dictionary";
import {
  readLegacySnapshot,
  claimLegacyImport,
  readImportClaim,
  type LegacySnapshot,
} from "@/features/account/legacy-import";

const dictionary = createIngredientDictionary(localIngredients);

export function AccountPage() {
  const account = useAccount();
  const [edit, setEdit] = useState<{ owner: string; value: string } | null>(
    null,
  );
  const [notice, setNotice] = useState("");
  const [snapshot, setSnapshot] = useState<LegacySnapshot | null>(null);
  const [importError, setImportError] = useState("");
  const [importDone, setImportDone] = useState(false);
  const [consent, setConsent] = useState(false);
  const userId = account.data?.user.id;
  const displayName = account.data?.profile.displayName ?? "";

  const name = edit && edit.owner === userId ? edit.value : displayName;

  useEffect(() => {
    let active = true;
    async function prepare() {
      setNotice("");
      setSnapshot(null);
      setImportDone(false);
      setConsent(false);
      setImportError("");
      if (!userId) return;
      try {
        const next = await readLegacySnapshot(window.localStorage, dictionary);
        const claim = readImportClaim(window.localStorage, next, userId);
        if (active) {
          setSnapshot(next);
          setImportDone(claim?.complete ?? false);
        }
      } catch {
        if (active)
          setImportError(
            "브라우저 자료나 이전 기록을 확인하지 못했어요. 다른 계정의 기록·자료 형식·저장소 권한을 확인해 주세요. 원본은 유지돼요.",
          );
      }
    }
    void prepare();
    return () => {
      active = false;
    };
  }, [userId]);

  async function importData() {
    if (!snapshot || !userId || !consent || account.busy) return;
    try {
      const current = await readLegacySnapshot(window.localStorage, dictionary);
      if (current.importId !== snapshot.importId) {
        setImportError(
          "브라우저 자료가 변경되었어요. 페이지를 새로고침하고 다시 확인해 주세요.",
        );
        return;
      }
      claimLegacyImport(window.localStorage, current, userId);
      const ok = await account.mutate({ action: "import", ...current });
      if (!ok) return;
      claimLegacyImport(window.localStorage, current, userId, true);
      setImportDone(true);
      setNotice("브라우저 자료를 가져왔어요. 원본은 그대로 보관합니다.");
    } catch {
      setImportError(
        "가져오기 기록을 저장하지 못했어요. 원본은 유지돼요. 저장소 권한과 로그인 계정을 확인한 뒤 다시 시도해 주세요.",
      );
    }
  }

  function backup() {
    try {
      const blob = new Blob(
        [
          JSON.stringify(
            {
              version: 1,
              pantry: localStorage.getItem("hankki:pantry:v1"),
              saved: localStorage.getItem("hankki:saved:v1"),
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "hankki-browser-backup.json";
      anchor.click();
      URL.revokeObjectURL(url);
    } catch {
      setImportError("브라우저 저장소에 접근할 수 없어 백업하지 못했어요.");
    }
  }

  return (
    <main className="account-page account-dashboard">
      <Link className="account-home" href="/">
        ← 한끼로 돌아가기
      </Link>
      <section className="account-panel" aria-labelledby="account-title">
        <p className="section-kicker">MY ACCOUNT</p>
        <h1 id="account-title">내 계정</h1>

        {account.status === "loading" && (
          <p role="status">계정 데이터를 불러오고 있어요…</p>
        )}
        {account.status === "guest" && (
          <>
            <p>
              로그인하면 냉장고와 저장한 레시피를 내 계정에서 사용할 수 있어요.
            </p>
            <Link className="primary-button" href="/auth">
              로그인·회원가입
            </Link>
          </>
        )}
        {account.message && (
          <p className="form-error" role="alert">
            {account.message}
          </p>
        )}
        {account.status === "error" && (
          <button
            className="primary-button"
            onClick={() => {
              void account.refresh();
            }}
          >
            다시 불러오기
          </button>
        )}
        {notice && (
          <p className="account-message" role="status">
            {notice}
          </p>
        )}
        {account.status === "authenticated" && (
          <>
            <p className="account-email">{account.data?.user.email}</p>
            <p className="account-intro">
              나의 요리와 취향, 계정 자료를 한곳에서 관리해요.
            </p>
            <section aria-labelledby="account-menu-title">
              <h2 id="account-menu-title">나의 한끼</h2>
              <div className="account-menu-grid">
                <MenuCard
                  href="/my-recipes"
                  icon={BookOpen}
                  title="나만의 레시피"
                  description="직접 쓴 레시피 관리와 새 레시피 작성"
                />
                <MenuCard
                  href="/account/preferences"
                  icon={SlidersHorizontal}
                  title="개인 맞춤 설정"
                  description="음식 취향·선호도·알레르기 설정"
                />
                <MenuCard
                  href="#profile-settings"
                  icon={UserRound}
                  title="프로필 관리"
                  description="한끼에서 사용할 표시 이름 수정"
                />
              </div>
            </section>
            <section aria-labelledby="account-data-title">
              <h2 id="account-data-title">계정 및 데이터 관리</h2>
              <div className="account-menu-grid account-data-grid">
                <MenuCard
                  href="#import-settings"
                  icon={Upload}
                  title="브라우저 데이터 가져오기"
                  description="이 기기의 냉장고와 저장 목록 가져오기"
                />
                <button
                  className="account-menu-card"
                  aria-label="브라우저 자료 백업"
                  onClick={backup}
                >
                  <span className="account-menu-icon">
                    <Download size={23} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>브라우저 자료 백업</strong>
                    <span>이 기기의 자료를 파일로 보관</span>
                  </span>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </button>
                <MenuCard
                  href="/auth/update-password"
                  icon={KeyRound}
                  title="비밀번호 변경"
                  description="안전한 비밀번호로 계정 보호"
                />
                <button
                  className="account-menu-card"
                  aria-label="로그아웃"
                  disabled={account.busy}
                  onClick={() => {
                    void account.logout();
                  }}
                >
                  <span className="account-menu-icon">
                    <LogOut size={23} aria-hidden="true" />
                  </span>
                  <span>
                    <strong>로그아웃</strong>
                    <span>이 기기에서 로그인 종료</span>
                  </span>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </button>
              </div>
            </section>
            <section
              id="profile-settings"
              className="account-settings-card"
              aria-labelledby="profile-title"
            >
              <h2 id="profile-title">
                <UserRound size={21} aria-hidden="true" />
                프로필 관리
              </h2>
              <form
                className="auth-form"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (
                    await account.mutate({
                      action: "update-profile",
                      displayName: name,
                    })
                  )
                    setNotice("프로필을 저장했어요.");
                }}
              >
                <label>
                  표시 이름
                  <input
                    name="displayName"
                    maxLength={40}
                    autoComplete="nickname"
                    value={name}
                    disabled={account.busy}
                    onChange={(e) =>
                      setEdit({ owner: userId!, value: e.target.value })
                    }
                  />
                </label>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={account.busy}
                >
                  {account.busy ? "저장 중…" : "프로필 저장"}
                </button>
              </form>
            </section>
            <section
              id="import-settings"
              className="legacy-import account-settings-card"
              aria-labelledby="import-title"
            >
              <h2 id="import-title">이 브라우저의 자료 가져오기</h2>
              <p>
                기존 냉장고와 저장 목록을 내 계정 자료에 합칩니다. 브라우저
                원본과 계정의 기존 자료는 삭제하지 않아요. 같은 자료는 다시
                추가하지 않아요.
              </p>
              <p>
                공용 기기라면 다른 사람의 자료가 아닌지 먼저 확인해 주세요.
                로그인한 계정의 자료는 브라우저 저장소로 복사하지 않습니다.
              </p>
              {snapshot && (
                <p>
                  재료 {snapshot.pantry.length}개 · 저장 레시피{" "}
                  {snapshot.saved.length}개
                </p>
              )}
              {importError && (
                <p className="form-error" role="alert">
                  {importError}
                </p>
              )}
              {importDone ? (
                <p className="account-message" role="status">
                  이 자료는 이미 가져왔어요.
                </p>
              ) : snapshot &&
                snapshot.pantry.length + snapshot.saved.length > 0 ? (
                <>
                  <label className="consent-label">
                    <input
                      type="checkbox"
                      checked={consent}
                      disabled={account.busy}
                      onChange={(e) => setConsent(e.target.checked)}
                    />
                    이 자료가 내 것이며 현재 계정으로 가져오는 데 동의해요.
                  </label>
                  <button
                    className="primary-button"
                    disabled={!consent || account.busy || !!importError}
                    onClick={() => {
                      void importData();
                    }}
                  >
                    {account.busy ? "가져오는 중…" : "내 계정으로 가져오기"}
                  </button>
                </>
              ) : (
                !importError && (
                  <p>
                    가져올 브라우저 자료가 없어요. 데모용 초기 재료는 자동으로
                    가져오지 않아요.
                  </p>
                )
              )}
            </section>
          </>
        )}
        {account.status === "error" && (
          <button
            className="account-link-button"
            disabled={account.busy}
            onClick={() => {
              void account.logout();
            }}
          >
            로그아웃
          </button>
        )}
      </section>
    </main>
  );
}
