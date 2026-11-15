"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useAccount } from "./account-provider";
import { localIngredients } from "@/features/ingredients/data/local-ingredients";
import { createIngredientDictionary } from "@/features/ingredients/dictionary";
import { emptyPreferences } from "@/features/preferences/domain";
import {
  cuisineOptions,
  foodOptions,
  skillOptions,
} from "@/features/preferences/options";
import type {
  PreferenceInput,
  UserPreferences,
} from "@/features/preferences/types";
import "./preferences.css";

const dictionary = createIngredientDictionary(localIngredients);
const steps = [
  {
    id: "cuisines",
    title: "선호 국가별 요리",
    description:
      "즐겨 먹거나 도전해 보고 싶은 요리를 골라주세요. 여러 개를 선택할 수 있어요.",
  },
  {
    id: "skill",
    title: "요리 숙련도",
    description:
      "현재 나에게 가장 가까운 단계를 골라주세요. 선택하지 않고 넘어가도 괜찮아요.",
  },
  {
    id: "foods",
    title: "선호 음식",
    description: "좋아하는 음식 종류를 골라주세요. 여러 개를 선택할 수 있어요.",
  },
  {
    id: "avoidedIngredients",
    title: "기피 재료",
    description:
      "먹지 않거나 선호하지 않는 재료를 골라주세요. 동의어도 같은 재료로 보관해요.",
  },
  {
    id: "allergies",
    title: "알레르기 정보",
    description: "선택 사항이에요. 필요한 경우에만 등록해 주세요.",
  },
] as const;

function preferenceInput(
  saved: UserPreferences | null | undefined,
): PreferenceInput {
  if (!saved) return emptyPreferences();
  return {
    schemaVersion: 1,
    cuisines: [...saved.cuisines],
    skill: saved.skill,
    foods: [...saved.foods],
    avoidedIngredients: [...saved.avoidedIngredients],
    // Sensitive selections are shown only when their stored consent is valid.
    allergies: saved.allergyConsent ? [...saved.allergies] : [],
    allergyConsent: saved.allergyConsent && saved.allergies.length > 0,
    onboardingStatus: saved.onboardingStatus,
  };
}

function toggle<T extends string>(values: T[], item: T): T[] {
  return values.includes(item)
    ? values.filter((value) => value !== item)
    : [...values, item];
}

function ChoiceGroup<T extends string>({
  label,
  options,
  selected,
  onSelect,
  disabled,
}: {
  label: string;
  options: readonly { id: T; label: string }[];
  selected: readonly T[];
  onSelect(id: T): void;
  disabled: boolean;
}) {
  return (
    <fieldset className="preference-options" disabled={disabled}>
      <legend className="sr-only">{label}</legend>
      <div className="preference-choice-grid">
        {options.map((option) => (
          <button
            type="button"
            className="preference-choice"
            key={option.id}
            aria-pressed={selected.includes(option.id)}
            onClick={() => onSelect(option.id)}
          >
            {option.label}
            <span aria-hidden="true">
              {selected.includes(option.id) ? "✓" : "+"}
            </span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function IngredientChoices({
  allergies,
  selected,
  onChange,
  disabled,
}: {
  allergies?: boolean;
  selected: string[];
  onChange(value: string[]): void;
  disabled: boolean;
}) {
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const inputId = useId();
  const label = allergies ? "알레르기 재료" : "기피 재료";
  const choices = query.trim()
    ? dictionary.search(query, 36)
    : localIngredients;
  const contains = (name: string) =>
    selected.some((value) => dictionary.key(value) === dictionary.key(name));
  function choose(name: string) {
    if (disabled) return;
    const canonical = dictionary.canonicalize(name);
    if (!canonical || canonical.length > 20) {
      setError("재료 이름은 1~20자로 입력해 주세요.");
      return;
    }
    if (!contains(canonical) && selected.length >= (allergies ? 30 : 50)) {
      setError(
        `${label}는 최대 ${allergies ? 30 : 50}개까지 선택할 수 있어요.`,
      );
      return;
    }
    onChange(
      contains(canonical)
        ? selected.filter(
            (value) => dictionary.key(value) !== dictionary.key(canonical),
          )
        : [...selected, canonical],
    );
    setError("");
  }
  return (
    <div className="preference-ingredients">
      <label className="preference-search-label" htmlFor={inputId}>
        {label} 검색
      </label>
      <div className="preference-search-row">
        <input
          id={inputId}
          type="search"
          value={query}
          maxLength={20}
          disabled={disabled}
          autoComplete="off"
          onChange={(event) => {
            setQuery(event.target.value);
            setError("");
          }}
          placeholder="예: 달걀 또는 계란"
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.nativeEvent.isComposing &&
              event.nativeEvent.keyCode !== 229
            ) {
              event.preventDefault();
              if (query.trim() && !contains(query)) {
                choose(query);
                setQuery("");
              }
            }
          }}
        />
        <button
          type="button"
          className="primary-button"
          disabled={disabled || !query.trim() || contains(query)}
          onClick={() => {
            choose(query);
            setQuery("");
          }}
        >
          {label} 추가
        </button>
      </div>
      <p className="form-hint">
        추천 재료를 누르거나 직접 입력해 추가할 수 있어요. 선택한 재료를 다시
        누르면 해제돼요.
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {selected.length > 0 && (
        <ul className="preference-selected-list" aria-label={`선택한 ${label}`}>
          {selected.map((name) => (
            <li key={dictionary.key(name)}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => choose(name)}
                aria-label={`${name} ${allergies ? "알레르기" : "기피"} 해제`}
              >
                {name} <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div
        className="preference-ingredient-grid"
        role="group"
        aria-label={`${label} 선택`}
      >
        {choices.map((item) => (
          <button
            type="button"
            key={item.id}
            className="preference-choice"
            disabled={disabled}
            aria-pressed={contains(item.canonicalName)}
            aria-label={item.canonicalName}
            onClick={() => choose(item.canonicalName)}
          >
            <span>
              {item.canonicalName}
              {item.aliases.length > 0 && (
                <small> ({item.aliases.join(", ")})</small>
              )}
            </span>
            <span aria-hidden="true">
              {contains(item.canonicalName) ? "✓" : "+"}
            </span>
          </button>
        ))}
      </div>
      {choices.length === 0 && (
        <p className="form-hint">
          사전에 없는 재료예요. 추가 버튼으로 입력한 이름을 보관할 수 있어요.
        </p>
      )}
    </div>
  );
}

export function PreferencesForm({ edit = false }: { edit?: boolean }) {
  const account = useAccount();
  // Keep drafts through a same-owner refresh, but unmount them as soon as identity changes.
  return <PreferencesEditor key={account.identity ?? "guest"} edit={edit} />;
}

function PreferencesEditor({ edit }: { edit: boolean }) {
  const account = useAccount();
  const router = useRouter();
  const [draft, setDraft] = useState<PreferenceInput>(() =>
    preferenceInput(account.data?.preferences),
  );
  const [dirty, setDirty] = useState(false);
  const [step, setStep] = useState(0);
  const [localError, setLocalError] = useState("");
  const [notice, setNotice] = useState("");
  const [deleteConsent, setDeleteConsent] = useState(false);
  const values = dirty ? draft : preferenceInput(account.data?.preferences);
  const current = steps[step];
  const disabled = account.busy;
  const error = localError || account.message;
  const change = (patch: Partial<PreferenceInput>) => {
    setDraft({ ...values, ...patch });
    setDirty(true);
    setLocalError("");
    setNotice("");
  };
  function move(next: number) {
    setStep(next);
    setLocalError("");
    setNotice("");
    // Put the new step heading in the keyboard/screen-reader reading order.
    requestAnimationFrame(() =>
      document.getElementById("preference-step-heading")?.focus(),
    );
  }
  async function save() {
    setLocalError("");
    setNotice("");
    if (values.allergies.length > 0 && !values.allergyConsent) {
      setStep(4);
      setLocalError(
        "알레르기 정보를 저장하려면 안내된 사용 범위에 동의해 주세요. 원하지 않으면 알레르기 정보를 지워 주세요.",
      );
      return;
    }
    const ok = await account.mutate({
      action: "save-preferences",
      preferences: {
        ...values,
        allergyConsent: values.allergies.length > 0 && values.allergyConsent,
        onboardingStatus: "completed",
      },
    });
    if (!ok) return;
    setDirty(false);
    if (edit) setNotice("개인 맞춤 설정을 저장했어요.");
    else {
      router.replace("/");
      router.refresh();
    }
  }
  async function skip() {
    if (await account.mutate({ action: "skip-onboarding" })) {
      router.replace("/");
      router.refresh();
    }
  }
  async function removeAll() {
    if (!deleteConsent) return;
    setLocalError("");
    if (await account.mutate({ action: "delete-preferences" })) {
      setDirty(false);
      setDraft(emptyPreferences());
      setStep(0);
      setDeleteConsent(false);
      setNotice(
        "모든 개인 맞춤 설정을 삭제했어요. 알레르기 정보도 삭제되었습니다.",
      );
    }
  }

  return (
    <main className="preferences-page">
      <Link className="account-home" href={edit ? "/account" : "/"}>
        {edit ? "← 내 계정으로 돌아가기" : "← 한끼로 돌아가기"}
      </Link>
      <section className="preference-panel" aria-labelledby="preferences-title">
        <p className="section-kicker">A MEAL THAT FEELS LIKE YOU</p>
        <h1 id="preferences-title">
          {edit ? "개인 맞춤 설정" : "나를 위한 한끼 설정"}
        </h1>
        {account.status === "loading" ? (
          <p role="status">내 설정을 확인하고 있어요…</p>
        ) : account.status === "guest" ? (
          <>
            <p>
              로그인하면 내 취향을 계정에 보관할 수 있어요. 비로그인 레시피
              기능은 그대로 이용할 수 있어요.
            </p>
            <Link className="primary-button" href="/auth">
              로그인·회원가입
            </Link>
          </>
        ) : account.status === "error" ? (
          <>
            <p className="form-error" role="alert">
              {account.message || "설정을 불러오지 못했어요."}
            </p>
            <button
              className="primary-button"
              onClick={() => {
                void account.refresh();
              }}
            >
              다시 불러오기
            </button>
          </>
        ) : !account.data?.preferencesAvailable ? (
          <>
            <p role="status">
              개인 맞춤 설정 저장소를 준비 중이에요. 지금은 기존 레시피를 그대로
              이용할 수 있어요.
            </p>
            <Link className="primary-button" href="/">
              레시피 보러 가기
            </Link>
          </>
        ) : (
          <>
            <p className="preference-intro">
              모든 항목은 선택 사항이에요. 계정 화면에서 언제든 바꾸거나 삭제할
              수 있어요. 지금은 취향을 보관하며, 향후 개인 맞춤 기능에 활용할
              예정이에요.
            </p>
            <nav
              className="preference-progress"
              aria-label="개인 맞춤 설정 진행 단계"
            >
              <ol>
                {steps.map((item, index) => (
                  <li
                    key={item.id}
                    aria-current={index === step ? "step" : undefined}
                  >
                    <span aria-hidden="true">{index + 1}</span>
                    <span>{item.title}</span>
                  </li>
                ))}
              </ol>
            </nav>
            <p className="preference-step-count" role="status">
              {step + 1} / {steps.length}단계
            </p>
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="account-message" role="status">
                {notice}
              </p>
            )}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (step < steps.length - 1) move(step + 1);
                else void save();
              }}
              aria-busy={disabled}
            >
              <h2 id="preference-step-heading" tabIndex={-1}>
                {current.title}
              </h2>
              <p>{current.description}</p>
              {current.id === "cuisines" && (
                <ChoiceGroup
                  label="선호 국가별 요리 선택"
                  options={cuisineOptions}
                  selected={values.cuisines}
                  disabled={disabled}
                  onSelect={(id) =>
                    change({ cuisines: toggle(values.cuisines, id) })
                  }
                />
              )}
              {current.id === "skill" && (
                <ChoiceGroup
                  label="요리 숙련도 선택"
                  options={skillOptions}
                  selected={values.skill ? [values.skill] : []}
                  disabled={disabled}
                  onSelect={(id) =>
                    change({ skill: values.skill === id ? null : id })
                  }
                />
              )}
              {current.id === "foods" && (
                <ChoiceGroup
                  label="선호 음식 선택"
                  options={foodOptions}
                  selected={values.foods}
                  disabled={disabled}
                  onSelect={(id) => change({ foods: toggle(values.foods, id) })}
                />
              )}
              {current.id === "avoidedIngredients" && (
                <IngredientChoices
                  key="avoided"
                  selected={values.avoidedIngredients}
                  disabled={disabled}
                  onChange={(avoidedIngredients) =>
                    change({ avoidedIngredients })
                  }
                />
              )}
              {current.id === "allergies" && (
                <>
                  <div
                    className="preference-sensitive-notice"
                    id="allergy-purpose"
                  >
                    <strong>알레르기 정보는 민감한 개인 정보예요.</strong>
                    <p>
                      입력한 정보는 내 계정의 설정 보관과 향후 재료 주의 안내를
                      위해서만 사용합니다. 현재 레시피의 알레르기 안전이나 교차
                      접촉 방지를 보장하지 않으므로 원재료와 제품 표시도 직접
                      확인해 주세요. 언제든 수정하거나 삭제할 수 있어요.
                    </p>
                  </div>
                  <IngredientChoices
                    key="allergy"
                    allergies
                    selected={values.allergies}
                    disabled={disabled}
                    onChange={(allergies) =>
                      change({
                        allergies,
                        allergyConsent:
                          allergies.length > 0 && values.allergyConsent,
                      })
                    }
                  />
                  <label className="consent-label">
                    <input
                      type="checkbox"
                      checked={values.allergyConsent}
                      disabled={disabled}
                      aria-describedby="allergy-purpose"
                      onChange={(event) =>
                        change(
                          event.target.checked
                            ? { allergyConsent: true }
                            : { allergyConsent: false, allergies: [] },
                        )
                      }
                    />
                    알레르기 정보의 저장과 안내된 사용 범위에 동의해요.
                  </label>
                  <button
                    className="account-link-button"
                    type="button"
                    disabled={disabled}
                    onClick={() =>
                      change({ allergies: [], allergyConsent: false })
                    }
                  >
                    알레르기 정보 지우기
                  </button>
                  <p className="form-hint">
                    동의를 해제하면 선택한 알레르기 재료도 비웁니다. 지우기 또는
                    동의 변경은 {edit ? "설정 저장" : "설정 완료"}을 눌러 반영해
                    주세요. 알레르기 정보가 없으면 동의하지 않아도 됩니다.
                  </p>
                </>
              )}
              <div className="preference-actions">
                <button
                  type="button"
                  className="preference-secondary"
                  disabled={step === 0 || disabled}
                  onClick={() => move(step - 1)}
                >
                  이전
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={disabled}
                >
                  {disabled
                    ? "저장 중…"
                    : step === steps.length - 1
                      ? edit
                        ? "설정 저장"
                        : "설정 완료"
                      : "다음"}
                </button>
              </div>
            </form>
            {!edit && values.onboardingStatus !== "completed" && (
              <div className="preference-skip">
                <button
                  type="button"
                  className="account-link-button"
                  disabled={disabled}
                  onClick={() => {
                    void skip();
                  }}
                >
                  건너뛰기
                </button>
                <p className="form-hint">
                  건너뛰면 입력 중인 내용은 저장하지 않으며 기존 알레르기 정보도
                  삭제합니다. 다른 저장된 취향은 유지하고, 계정 화면에서 다시
                  설정할 수 있어요.
                </p>
              </div>
            )}
            {edit && (
              <section
                className="preference-delete"
                aria-labelledby="preference-delete-heading"
              >
                <h2 id="preference-delete-heading">설정 삭제</h2>
                <p>
                  취향과 알레르기 정보를 모두 삭제합니다. 냉장고·저장
                  레시피·프로필은 유지돼요.
                </p>
                <label className="consent-label">
                  <input
                    type="checkbox"
                    checked={deleteConsent}
                    disabled={disabled}
                    onChange={(event) => setDeleteConsent(event.target.checked)}
                  />
                  모든 개인 맞춤 설정을 삭제하는 데 동의해요.
                </label>
                <button
                  type="button"
                  className="account-link-button"
                  disabled={!deleteConsent || disabled}
                  onClick={() => {
                    void removeAll();
                  }}
                >
                  모든 개인 맞춤 설정 삭제
                </button>
              </section>
            )}
          </>
        )}
      </section>
    </main>
  );
}
