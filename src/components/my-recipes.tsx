"use client";
import {
  readDraft,
  writeDraft,
  removeDraft,
  type LocalDraft,
} from "@/features/my-recipes/local-draft";
import { useLeaveGuard } from "@/features/my-recipes/use-leave-guard";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState, useRef } from "react";
import { useAccount } from "./account-provider";
import { RecipeDialog } from "./recipe-detail-dialog";
import { IngredientAutocomplete } from "./ingredient-autocomplete";
import { createIngredientDictionary } from "@/features/ingredients/dictionary";
import { localIngredients } from "@/features/ingredients/data/local-ingredients";
import {
  quantity,
  newDraft,
  newIngredient,
  newStep,
  validateDraft,
  toRecipe,
  units,
  heats,
  type PrivateRecipe,
  type RecipeDraft,
} from "@/features/my-recipes/domain";
import {
  editorErrors,
  errorStep,
  type EditorErrors,
} from "@/features/my-recipes/editor-validation";
import {
  BookOpen,
  Carrot,
  CookingPot,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  ImagePlus,
} from "lucide-react";
import { formatIngredientQuantity } from "@/features/recipes/measurement";
import type { IngredientUnit } from "@/features/recipes/types";
import { heatLabels } from "@/features/recipes/presentation";
import { RecipeImport } from "./recipe-import";
import "./my-recipes.css";
import { LibraryNavigation } from "./library-navigation";
const dictionary = createIngredientDictionary(localIngredients);
export function MyRecipes() {
  const account = useAccount();
  return (
    <main className="my-recipes">
      <Link href="/">← 레시피 탐색</Link>
      <LibraryNavigation authored />
      <h1>나만의 레시피</h1>
      <p>
        레시피는 처음에는 비공개예요. 원하는 레시피만 직접 공개할 수 있어요.
      </p>
      {account.status === "error" && (
        <p role="alert">
          {account.message}
          <button onClick={() => void account.refresh()}>다시 연결</button>
        </p>
      )}
      {account.identity ? (
        <div hidden={account.status !== "authenticated"}>
          <Workspace
            key={account.identity}
            owner={account.identity}
            active={account.status === "authenticated"}
            pantry={account.data?.pantry ?? []}
          />
        </div>
      ) : account.status === "loading" ? (
        <p role="status">로그인 확인 중…</p>
      ) : (
        <p>
          <Link href="/auth">로그인</Link> 후 작성할 수 있어요.{" "}
          {account.message}
        </p>
      )}
    </main>
  );
}
function Workspace({
  owner,
  pantry,
  active,
}: {
  owner: string;
  pantry: string[];
  active: boolean;
}) {
  const [loadError, setLoadError] = useState("");
  const [loadVersion, setLoadVersion] = useState(0);
  const [rows, setRows] = useState<PrivateRecipe[]>([]),
    [loading, setLoading] = useState(true),
    [message, setMessage] = useState(""),
    [search, setSearch] = useState(""),
    [edit, setEdit] = useState<{
      id: string;
      revision: number | null;
      draft: RecipeDraft;
      photo_path: string | null;
    } | null>(null),
    [detail, setDetail] = useState<PrivateRecipe | null>(null),
    [busy, setBusy] = useState(false),
    [dirty, setDirty] = useState(false),
    [deleting, setDeleting] = useState<PrivateRecipe | null>(null);
  const [stage, setStage] = useState(0);
  const [errors, setErrors] = useState<EditorErrors>({});
  const [pendingPhoto, setPendingPhoto] = useState<File | null | undefined>(
    undefined,
  );
  const [photoPreview, setPhotoPreview] = useState("");
  const stageHeading = useRef<HTMLHeadingElement>(null);
  const stages = ["기본 정보", "재료 입력", "조리 과정", "최종 확인"];
  useEffect(
    () => () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    },
    [photoPreview],
  );
  const [recovery, setRecovery] = useState<{
    value: NonNullable<typeof edit>;
    local: LocalDraft;
  } | null>(null);
  const [draftStatus, setDraftStatus] = useState("");
  const [target, setTarget] = useState("new");
  const baseline = useRef("");
  useLeaveGuard(dirty);
  useEffect(() => {
    if (!edit || !dirty || !target) {
      return;
    }
    const local: LocalDraft = {
      version: 1,
      owner,
      target,
      id: edit.id,
      revision: edit.revision,
      draft: edit.draft,
      stage,
      photoChanged: pendingPhoto !== undefined,
      savedAt: Date.now(),
    };
    try {
      writeDraft(localStorage, local);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Report the result of synchronizing browser storage.
      setDraftStatus("이 기기에 임시 저장했어요 · 7일 동안 복구 가능");
    } catch {
      setDraftStatus(
        "이 기기에 임시 저장하지 못했어요. 저장소 여유 공간·설정을 확인하고 이동 전에 저장해 주세요.",
      );
    }
  }, [edit, dirty, target, owner, stage, pendingPhoto]);
  function clearLocal(t: string) {
    try {
      removeDraft(localStorage, owner, t);
    } catch {
      setMessage(
        "임시 초안을 삭제하지 못했어요. 브라우저 저장소 설정을 확인해 주세요.",
      );
    }
  }
  function openEditor(value: NonNullable<typeof edit>) {
    setTarget(value.revision === null ? "new" : value.id);
    baseline.current = JSON.stringify(
      value.revision === null && value.draft.source ? newDraft() : value.draft,
    );
    setStage(0);
    setErrors({});
    setPendingPhoto(undefined);
    setPhotoPreview("");
    setEdit(value);
    setDirty(value.revision === null && !!value.draft.source);
    setMessage("");
    setDraftStatus("");
  }
  function startEditor(value: NonNullable<typeof edit>) {
    let local: LocalDraft | null = null;
    try {
      local = readDraft(
        localStorage,
        owner,
        value.revision === null ? "new" : value.id,
      );
    } catch {}
    if (local) setRecovery({ value, local });
    else openEditor(value);
  }
  function go(next: number) {
    if (!edit) return;
    if (next > stage) {
      const found = editorErrors(edit.draft);
      const relevant = Object.fromEntries(
        Object.entries(found).filter(([key]) => errorStep(key) < next),
      );
      setErrors(relevant);
      if (Object.keys(relevant).length) {
        setStage(errorStep(Object.keys(relevant)[0]));
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLElement>('.recipe-wizard [aria-invalid="true"]')
            ?.focus(),
        );
        return;
      }
    }
    setStage(next);
    setErrors({});
    requestAnimationFrame(() => stageHeading.current?.focus());
  }
  const errorFor = (key: string) =>
    errors[key] ? (
      <span className="editor-error" id={`error-${key}`}>
        {errors[key]}
      </span>
    ) : null;
  useEffect(() => {
    const controller = new AbortController();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Synchronize list loading with the requested account/retry.
    setLoading(true);
    setLoadError("");
    fetch("/api/my-recipes", { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok) throw Error(data.message);
        if (data.owner === owner) setRows(data.recipes);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setLoadError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [owner, loadVersion]);

  async function write(body: unknown) {
    const r = await fetch("/api/my-recipes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await r.json();
    if (!r.ok) throw Error(data.message);
    return data;
  }
  function replace(row: PrivateRecipe) {
    setRows((old) =>
      [row, ...old.filter((r) => r.id !== row.id)].sort((a, b) =>
        b.updated_at.localeCompare(a.updated_at),
      ),
    );
  }
  async function save() {
    if (!edit || busy) return;
    const found = editorErrors(edit.draft);
    setErrors(found);
    if (Object.keys(found).length) {
      setStage(errorStep(Object.keys(found)[0]));
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>('.recipe-wizard [aria-invalid="true"]')
          ?.focus(),
      );
      return;
    }
    setMessage("");
    setBusy(true);
    try {
      const document = validateDraft(edit.draft);
      const data = await write({
        action: "save",
        id: edit.id,
        revision: edit.revision,
        document,
        expectedUserId: owner,
      });
      let row: PrivateRecipe = data.recipe;
      replace(row);
      setEdit({
        ...edit,
        revision: row.revision,
        draft: row.document,
        photo_path: row.photo_path,
      });
      setDirty(pendingPhoto !== undefined);
      if (pendingPhoto !== undefined) {
        try {
          const form = new FormData();
          form.set("owner", owner);
          form.set("id", row.id);
          form.set("revision", String(row.revision));
          if (pendingPhoto) form.set("photo", pendingPhoto);
          else form.set("remove", "true");
          const r = await fetch("/api/my-recipes/photo", {
            method: "POST",
            body: form,
          });
          const result = await r.json();
          if (!r.ok) throw Error(result.message);
          row = result.recipe;
          replace(row);
          setEdit({
            ...edit,
            revision: row.revision,
            draft: row.document,
            photo_path: row.photo_path,
          });
          setDirty(false);
          setPendingPhoto(undefined);
          setPhotoPreview("");
          setMessage(
            result.warning || "레시피를 저장했어요. 사진도 반영했어요.",
          );
        } catch (e) {
          setDirty(true);
          setMessage(
            `레시피 본문은 저장했어요. 사진은 반영하지 못했어요: ${(e as Error).message} 선택한 사진은 유지되니 다시 저장해 주세요.`,
          );
          return;
        }
      } else setMessage("레시피를 저장했어요.");
      if (target) clearLocal(target);
      setEdit(null);
      setDirty(false);
      requestAnimationFrame(() => window.scrollTo({ top: 0 }));
    } catch (e) {
      setMessage(
        `저장하지 못했어요: ${(e as Error).message} 입력 내용은 유지돼요. 연결을 확인하고 다시 저장해 주세요.`,
      );
    } finally {
      setBusy(false);
    }
  }
  function close() {
    if (
      !dirty ||
      confirm(
        "작성 화면을 닫을까요? 임시 저장에 성공한 내용만 이어서 작성할 수 있어요.",
      )
    ) {
      setEdit(null);
      setDirty(false);
    }
  }
  const change = (draft: RecipeDraft) => {
    if (edit) {
      setEdit({ ...edit, draft });
      setDirty(
        JSON.stringify(draft) !== baseline.current ||
          pendingPhoto !== undefined,
      );
      if (
        JSON.stringify(draft) === baseline.current &&
        pendingPhoto === undefined
      )
        clearLocal(target);
    }
  };
  const matchingRows = rows.filter((r) =>
    (
      r.document.title +
      " " +
      r.document.ingredients.map((i) => i.name).join(" ")
    ).includes(search.trim()),
  );
  const move = <T,>(items: T[], index: number, delta: number) => {
    const copy = [...items];
    [copy[index], copy[index + delta]] = [copy[index + delta], copy[index]];
    return copy;
  };
  return (
    <>
      {message && !edit && (
        <p role="status" className="my-notice">
          {message}
        </p>
      )}
      {recovery && (
        <section className="my-notice" aria-label="임시 초안 복구">
          <h2>이어서 작성할 초안이 있어요</h2>
          <p>
            이 기기에 임시 저장된 내용입니다. 서버 레시피는 저장 버튼을 누르기
            전까지 변경되지 않아요.
          </p>
          {recovery.local.revision !== recovery.value.revision && (
            <p>
              서버 버전이 변경되었어요. 초안은 복구할 수 있지만 저장 전 최신
              레시피와 비교해 주세요. 충돌 시 서버가 저장을 차단합니다.
            </p>
          )}
          {recovery.local.photoChanged && (
            <p>
              사진 변경은 복구되지 않아요. 사진을 다시 선택하거나 삭제해 주세요.
            </p>
          )}
          <button
            onClick={() => {
              const { value, local } = recovery;
              openEditor({
                ...value,
                id: local.id,
                revision: local.revision,
                draft: local.draft,
              });
              baseline.current = JSON.stringify(
                value.revision === null && value.draft.source
                  ? newDraft()
                  : value.draft,
              );
              setTarget(local.target);
              setStage(local.stage);
              setDirty(true);
              if (local.photoChanged)
                setMessage(
                  "사진 변경은 복구되지 않았어요. 사진을 다시 선택하거나 삭제해 주세요.",
                );
              setRecovery(null);
            }}
          >
            이어서 작성
          </button>
          <button
            onClick={() => {
              clearLocal(recovery.local.target);
              openEditor(recovery.value);
              setRecovery(null);
            }}
          >
            새로 시작
          </button>
          <button onClick={() => setRecovery(null)}>취소</button>
        </section>
      )}
      {edit ? (
        <>
          <button type="button" onClick={close} disabled={busy}>
            ← 목록으로
          </button>
          <h2>{edit.revision === null ? "새 레시피" : "레시피 수정"}</h2>
          <p role="status">
            {draftStatus ||
              "입력 내용은 이 기기에만 임시 저장돼요. 공용 기기에서는 초안을 폐기해 주세요."}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (confirm("임시 초안과 현재 입력을 폐기할까요?")) {
                if (target) clearLocal(target);
                setEdit(null);
                setDirty(false);
              }
            }}
          >
            초안 폐기
          </button>
          <nav className="wizard-progress" aria-label="레시피 작성 단계">
            <ol>
              {stages.map((label, index) => {
                const Icon = [BookOpen, Carrot, CookingPot, CheckCircle2][
                  index
                ];
                return (
                  <li key={label}>
                    <button
                      type="button"
                      disabled={busy}
                      aria-current={stage === index ? "step" : undefined}
                      onClick={() => go(index)}
                    >
                      <Icon size={18} aria-hidden="true" />
                      <span>
                        {index + 1}. {label}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
          <h2 tabIndex={-1} ref={stageHeading} className="wizard-heading">
            {stage + 1}단계 · {stages[stage]}
          </h2>
          <p className="editor-hint">
            * 필수 항목만 입력해도 레시피를 저장할 수 있어요. 선택 항목은 나중에
            채워도 괜찮아요.
          </p>
          {Object.keys(errors).length > 0 && (
            <p role="alert" className="editor-error-summary">
              필수 항목과 입력 형식을 확인해 주세요. 표시된 입력칸을 수정하면
              다음 단계로 갈 수 있어요.
            </p>
          )}
          <form
            className="recipe-wizard"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              if (stage === 3) void save();
              else go(stage + 1);
            }}
          >
            <fieldset
              hidden={stage !== 0}
              disabled={busy || stage !== 0}
              className="wizard-section"
            >
              <legend>기본 정보 · * 필수</legend>
              <label>
                레시피 이름 *
                <input
                  required
                  maxLength={100}
                  aria-invalid={!!errors.title}
                  aria-describedby={errors.title ? "error-title" : undefined}
                  value={edit.draft.title}
                  onChange={(e) =>
                    change({ ...edit.draft, title: e.target.value })
                  }
                />
              </label>
              {errorFor("title")}
              <label>
                요리 소개 (선택)
                <textarea
                  maxLength={2000}
                  value={edit.draft.description}
                  onChange={(e) =>
                    change({ ...edit.draft, description: e.target.value })
                  }
                />
              </label>
              <label>
                요리 종류 *
                <select
                  aria-label="요리 종류 *"
                  aria-invalid={!!errors.category}
                  aria-describedby={
                    errors.category ? "error-category" : undefined
                  }
                  value={edit.draft.category}
                  onChange={(e) =>
                    change({ ...edit.draft, category: e.target.value })
                  }
                >
                  {!edit.draft.category && (
                    <option value="">확인 후 선택</option>
                  )}
                  {[
                    "한식",
                    "일식",
                    "중식",
                    "양식",
                    "동남아",
                    "간단요리",
                    "기타",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                {errorFor("category")}
              </label>
              <label>
                기준 인분 *
                <select
                  value={edit.draft.base_servings}
                  onChange={(e) =>
                    change({
                      ...edit.draft,
                      base_servings: Number(e.target.value),
                    })
                  }
                >
                  {![1, 2, 4].includes(edit.draft.base_servings) && (
                    <option value={edit.draft.base_servings}>
                      원본 {edit.draft.base_servings}인분
                    </option>
                  )}
                  {[1, 2, 4].map((x) => (
                    <option key={x} value={x}>
                      {x}인분
                    </option>
                  ))}
                </select>
              </label>
              {edit.draft.source && (
                <fieldset>
                  <legend>가져온 레시피 출처</legend>
                  <p>
                    원본 인분·수량을 확인하세요. 기준 인분 변경 시 수량을 자동
                    재작성하지 않아요. 가져온 레시피는 비공개로 보관합니다.
                  </p>
                  {(
                    [
                      ["url", "원본 URL"],
                      ["site", "출처 사이트"],
                      ["author", "원본 작성자"],
                      ["yield", "원문 인분 표현"],
                      ["prepTime", "원문 준비 시간"],
                      ["cookTime", "원문 조리 시간"],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key}>
                      {label}
                      <input
                        value={edit.draft.source![key]}
                        maxLength={
                          key === "url"
                            ? 2048
                            : key === "author"
                              ? 300
                              : key === "site"
                                ? 200
                                : key === "yield"
                                  ? 100
                                  : 80
                        }
                        onChange={(e) =>
                          change({
                            ...edit.draft,
                            source: {
                              ...edit.draft.source!,
                              [key]: e.target.value,
                            },
                          })
                        }
                      />
                    </label>
                  ))}
                </fieldset>
              )}
              <label>
                예상 조리 시간 (분, 선택)
                <input
                  type="number"
                  min={1}
                  max={1440}
                  aria-invalid={!!errors.minutes}
                  aria-describedby={
                    errors.minutes ? "error-minutes" : undefined
                  }
                  value={edit.draft.minutes}
                  onChange={(e) =>
                    change({ ...edit.draft, minutes: e.target.value })
                  }
                />
              </label>
              {errorFor("minutes")}
              <label>
                난이도 *
                <select
                  aria-label="난이도 *"
                  aria-invalid={!!errors.difficulty}
                  aria-describedby={
                    errors.difficulty ? "error-difficulty" : undefined
                  }
                  value={edit.draft.difficulty}
                  onChange={(e) =>
                    change({ ...edit.draft, difficulty: e.target.value })
                  }
                >
                  {!edit.draft.difficulty && (
                    <option value="">확인 후 선택</option>
                  )}
                  {["초보", "보통", "숙련"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                {errorFor("difficulty")}
              </label>
              <section className="editor-photo" aria-label="대표 이미지 등록">
                <h3>
                  <ImagePlus size={20} aria-hidden="true" />
                  대표 사진 (선택)
                </h3>
                <p>
                  JPEG·PNG·WebP 1장, 최대 3MB. 최종 저장할 때 레시피와 함께
                  반영해요.
                </p>
                {(pendingPhoto
                  ? photoPreview
                  : pendingPhoto === undefined && edit.photo_path
                    ? `/api/my-recipes/photo?id=${edit.id}&v=${edit.revision}`
                    : "") && (
                  <Image
                    unoptimized
                    width={640}
                    height={480}
                    className="my-photo"
                    alt="대표 사진"
                    src={
                      pendingPhoto
                        ? photoPreview
                        : `/api/my-recipes/photo?id=${edit.id}&v=${edit.revision}`
                    }
                  />
                )}
                <label>
                  사진 선택
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    disabled={busy}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        if (
                          !["image/jpeg", "image/png", "image/webp"].includes(
                            file.type,
                          ) ||
                          file.size === 0 ||
                          file.size > 3145728
                        ) {
                          setMessage(
                            "JPEG·PNG·WebP 사진을 최대 3MB까지 선택해 주세요.",
                          );
                        } else {
                          setPhotoPreview(URL.createObjectURL(file));
                          setPendingPhoto(file);
                          setDirty(true);
                          setMessage(
                            "사진을 선택했어요. 최종 저장 시 반영돼요.",
                          );
                        }
                      }
                      e.target.value = "";
                    }}
                  />
                </label>
                <button
                  type="button"
                  disabled={busy || (!pendingPhoto && !edit.photo_path)}
                  onClick={() => {
                    setPendingPhoto(null);
                    setPhotoPreview("");
                    setDirty(true);
                  }}
                >
                  사진 삭제
                </button>
                {pendingPhoto !== undefined && (
                  <p role="status">
                    {pendingPhoto
                      ? `${pendingPhoto.name} · 저장 대기 중`
                      : "사진 삭제 · 저장 대기 중"}
                  </p>
                )}
              </section>
            </fieldset>
            <fieldset
              hidden={stage !== 1}
              disabled={busy || stage !== 1}
              className="wizard-section"
            >
              <legend>재료 · 이름·수량 필수</legend>
              <p id="ingredient-hint">
                수량 예: 0.5, 1~2, 약간, 적당량, 취향껏. 컵은 원문 용량을
                선택하세요.
              </p>
              {edit.draft.ingredients.map((item, index) => {
                const update = (patch: Partial<typeof item>) =>
                  change({
                    ...edit.draft,
                    ingredients: edit.draft.ingredients.map((v, i) =>
                      i === index ? { ...v, ...patch } : v,
                    ),
                  });
                return (
                  <fieldset key={index}>
                    <legend>재료 {index + 1}</legend>
                    <label htmlFor={`recipe-ingredient-${index}`}>
                      식재료 이름 *
                    </label>
                    <IngredientAutocomplete
                      inputId={`recipe-ingredient-${index}`}
                      value={item.name}
                      dictionary={dictionary}
                      errorMessageId={`error-ingredient-${index}-name`}
                      error={!!errors[`ingredient-${index}-name`]}
                      onChange={(name) => update({ name })}
                    />
                    {errorFor(`ingredient-${index}-name`)}
                    <label>
                      수량 *
                      <input
                        required
                        maxLength={50}
                        aria-invalid={!!errors[`ingredient-${index}-quantity`]}
                        aria-describedby={
                          errors[`ingredient-${index}-quantity`]
                            ? `error-ingredient-${index}-quantity`
                            : undefined
                        }
                        value={item.quantity}
                        onChange={(e) => update({ quantity: e.target.value })}
                      />
                    </label>
                    {errorFor(`ingredient-${index}-quantity`)}
                    <label>
                      단위
                      <select
                        value={item.unit}
                        onChange={(e) => update({ unit: e.target.value })}
                      >
                        {units.map((x) => (
                          <option key={x} value={x}>
                            {x || "정성적 표현 (단위 없음)"}
                          </option>
                        ))}
                      </select>
                    </label>
                    {item.unit === "컵" && (
                      <label>
                        컵 용량 기준
                        <select
                          value={item.cupMl}
                          onChange={(e) => update({ cupMl: e.target.value })}
                        >
                          <option value="200">1컵 = 200mL</option>
                          <option value="236.5882">1컵 ≈ 237mL</option>
                          <option value="240">1컵 = 240mL</option>
                          <option value="">원문 기준 불명</option>
                        </select>
                      </label>
                    )}
                    <details
                      className="editor-options"
                      open={!!item.preparation || item.optional}
                    >
                      <summary>손질 방법·선택 재료 (선택)</summary>
                      <label>
                        손질 방법 (선택)
                        <input
                          maxLength={500}
                          value={item.preparation}
                          onChange={(e) =>
                            update({ preparation: e.target.value })
                          }
                        />
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={item.optional}
                          onChange={(e) =>
                            update({ optional: e.target.checked })
                          }
                        />{" "}
                        선택 재료
                      </label>
                    </details>
                    <div className="my-actions">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() =>
                          change({
                            ...edit.draft,
                            ingredients: move(
                              edit.draft.ingredients,
                              index,
                              -1,
                            ),
                          })
                        }
                      >
                        재료 위로
                      </button>
                      <button
                        type="button"
                        disabled={index === edit.draft.ingredients.length - 1}
                        onClick={() =>
                          change({
                            ...edit.draft,
                            ingredients: move(edit.draft.ingredients, index, 1),
                          })
                        }
                      >
                        재료 아래로
                      </button>
                      <button
                        type="button"
                        disabled={edit.draft.ingredients.length === 1}
                        onClick={() =>
                          change({
                            ...edit.draft,
                            ingredients: edit.draft.ingredients.filter(
                              (_, i) => i !== index,
                            ),
                          })
                        }
                      >
                        재료 삭제
                      </button>
                    </div>
                  </fieldset>
                );
              })}
              <button
                type="button"
                disabled={edit.draft.ingredients.length >= 50}
                onClick={() =>
                  change({
                    ...edit.draft,
                    ingredients: [...edit.draft.ingredients, newIngredient()],
                  })
                }
              >
                재료 추가
              </button>
            </fieldset>
            <fieldset
              hidden={stage !== 2}
              disabled={busy || stage !== 2}
              className="wizard-section"
            >
              <legend>조리 과정 · 단계별 설명 필수</legend>
              {edit.draft.steps.map((step, index) => {
                const update = (patch: Partial<typeof step>) =>
                  change({
                    ...edit.draft,
                    steps: edit.draft.steps.map((v, i) =>
                      i === index ? { ...v, ...patch } : v,
                    ),
                  });
                return (
                  <fieldset key={index}>
                    <legend>{index + 1}단계</legend>
                    <label>
                      조리 설명 *
                      <textarea
                        required
                        maxLength={4000}
                        aria-invalid={!!errors[`step-${index}-description`]}
                        aria-describedby={
                          errors[`step-${index}-description`]
                            ? `error-step-${index}-description`
                            : undefined
                        }
                        value={step.description}
                        onChange={(e) =>
                          update({ description: e.target.value })
                        }
                      />
                    </label>
                    {errorFor(`step-${index}-description`)}
                    <details
                      className="editor-options"
                      open={
                        !!step.minutes ||
                        step.heat !== "unspecified" ||
                        !!step.doneness ||
                        !!step.caution ||
                        !!errors[`step-${index}-minutes`]
                      }
                    >
                      <summary>시간·불 세기·완료 기준·주의사항 (선택)</summary>
                      <label>
                        단계 시간 (분, 선택)
                        <input
                          type="number"
                          min={1}
                          max={1440}
                          aria-invalid={!!errors[`step-${index}-minutes`]}
                          aria-describedby={
                            errors[`step-${index}-minutes`]
                              ? `error-step-${index}-minutes`
                              : undefined
                          }
                          value={step.minutes}
                          onChange={(e) => update({ minutes: e.target.value })}
                        />
                      </label>
                      {errorFor(`step-${index}-minutes`)}
                      <label>
                        불 세기 (선택)
                        <select
                          value={step.heat}
                          onChange={(e) =>
                            update({ heat: e.target.value as typeof step.heat })
                          }
                        >
                          {heats.map((x) => (
                            <option key={x} value={x}>
                              {heatLabels[x]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        완료 기준 (선택)
                        <textarea
                          maxLength={500}
                          value={step.doneness}
                          onChange={(e) => update({ doneness: e.target.value })}
                        />
                      </label>
                      <label>
                        주의사항 (선택)
                        <textarea
                          maxLength={500}
                          value={step.caution}
                          onChange={(e) => update({ caution: e.target.value })}
                        />
                      </label>
                    </details>
                    <div className="my-actions">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() =>
                          change({
                            ...edit.draft,
                            steps: move(edit.draft.steps, index, -1),
                          })
                        }
                      >
                        단계 위로
                      </button>
                      <button
                        type="button"
                        disabled={index === edit.draft.steps.length - 1}
                        onClick={() =>
                          change({
                            ...edit.draft,
                            steps: move(edit.draft.steps, index, 1),
                          })
                        }
                      >
                        단계 아래로
                      </button>
                      <button
                        type="button"
                        disabled={edit.draft.steps.length === 1}
                        onClick={() =>
                          change({
                            ...edit.draft,
                            steps: edit.draft.steps.filter(
                              (_, i) => i !== index,
                            ),
                          })
                        }
                      >
                        단계 삭제
                      </button>
                    </div>
                  </fieldset>
                );
              })}
              <button
                type="button"
                disabled={edit.draft.steps.length >= 30}
                onClick={() =>
                  change({
                    ...edit.draft,
                    steps: [...edit.draft.steps, newStep()],
                  })
                }
              >
                단계 추가
              </button>
            </fieldset>
            {stage === 3 && (
              <section
                className="editor-review"
                aria-label="레시피 최종 미리보기"
              >
                <h3>{edit.draft.title}</h3>
                {(pendingPhoto
                  ? photoPreview
                  : pendingPhoto === undefined && edit.photo_path
                    ? `/api/my-recipes/photo?id=${edit.id}&v=${edit.revision}`
                    : "") && (
                  <Image
                    unoptimized
                    width={640}
                    height={480}
                    className="my-photo"
                    alt="최종 대표 사진"
                    src={
                      pendingPhoto
                        ? photoPreview
                        : `/api/my-recipes/photo?id=${edit.id}&v=${edit.revision}`
                    }
                  />
                )}
                <p>{edit.draft.description || "요리 소개 없음"}</p>
                <p>
                  {edit.draft.category} · {edit.draft.difficulty} · 기준{" "}
                  {edit.draft.base_servings}인분 ·{" "}
                  {edit.draft.minutes
                    ? `${edit.draft.minutes}분`
                    : "시간 미입력"}
                </p>
                {pendingPhoto ? (
                  <p>대표 사진: {pendingPhoto.name}</p>
                ) : (
                  <p>
                    {pendingPhoto === null
                      ? "대표 사진 삭제 예정"
                      : edit.photo_path
                        ? "대표 사진 등록됨"
                        : "대표 사진 없음"}
                  </p>
                )}
                <h3>재료 {edit.draft.ingredients.length}개</h3>
                <ul>
                  {edit.draft.ingredients.map((i, n) => (
                    <li key={n}>
                      {i.name} ·{" "}
                      {formatIngredientQuantity(
                        quantity(i.quantity.trim()),
                        i.unit as IngredientUnit,
                        i.unit === "컵" && i.cupMl
                          ? { cupMilliliters: Number(i.cupMl) }
                          : undefined,
                      )}
                      {i.optional ? " · 선택 재료" : ""}
                      {i.preparation ? ` · ${i.preparation}` : ""}
                    </li>
                  ))}
                </ul>
                <h3>조리 과정</h3>
                <ol>
                  {edit.draft.steps.map((s, n) => (
                    <li key={n}>
                      <p>{s.description}</p>
                      <p>
                        {s.minutes ? `${s.minutes}분 · ` : ""}
                        {heatLabels[s.heat]}
                      </p>
                      {s.doneness && <p>완료 기준: {s.doneness}</p>}
                      {s.caution && <p>주의: {s.caution}</p>}
                    </li>
                  ))}
                </ol>
                <p>
                  {rows.find((r) => r.id === edit.id)?.visibility === "public"
                    ? "기존 공개 상태가 유지돼요. 수정한 내용도 공개돼요."
                    : "레시피는 비공개로 저장돼요. 저장 후 목록에서 직접 공개할 수 있어요."}
                </p>
              </section>
            )}
            {message && (
              <p role="status" className="my-notice">
                {message}
              </p>
            )}
            <div className="wizard-footer">
              <button
                type="button"
                disabled={busy || stage === 0}
                onClick={() => go(stage - 1)}
              >
                <ArrowLeft size={18} aria-hidden="true" /> 이전
              </button>
              <button className="wizard-primary" type="submit" disabled={busy}>
                {busy ? (
                  "저장 중…"
                ) : stage === 3 ? (
                  rows.find((r) => r.id === edit.id)?.visibility ===
                  "public" ? (
                    "변경사항 저장"
                  ) : (
                    "비공개 저장"
                  )
                ) : (
                  <>
                    다음 <ArrowRight size={18} aria-hidden="true" />
                  </>
                )}
              </button>
            </div>
          </form>
        </>
      ) : (
        <>
          <RecipeImport
            owner={owner}
            existing={rows.map((r) => r.document.source?.url ?? "")}
            onEdit={(draft) =>
              startEditor({
                id: crypto.randomUUID(),
                revision: null,
                draft,
                photo_path: null,
              })
            }
          />
          <button
            onClick={() => {
              startEditor({
                id: crypto.randomUUID(),
                revision: null,
                draft: newDraft(),
                photo_path: null,
              });
              setMessage("");
            }}
          >
            새 레시피 작성
          </button>
          <label>
            내 레시피 검색
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <p>최근 수정순</p>
          {!loading && !loadError && (
            <p role="status">
              검색 결과 {matchingRows.length}개 / 전체 {rows.length}개
            </p>
          )}
          {loading ? (
            <p role="status">불러오는 중…</p>
          ) : loadError ? (
            <div role="alert" className="my-notice">
              <p>레시피 목록을 불러오지 못했어요. {loadError}</p>
              <button onClick={() => setLoadVersion((v) => v + 1)}>
                다시 시도
              </button>
            </div>
          ) : (
            <ul className="my-list">
              {matchingRows.map((row) => (
                <li key={row.id}>
                  <h2>{row.document.title}</h2>
                  <p>
                    공개 상태 ·{" "}
                    {row.visibility === "public" ? "공개" : "비공개"}
                  </p>
                  {row.visibility === "public" && (
                    <Link
                      href={`/recipes/community/${row.id}`}
                      prefetch={false}
                    >
                      공개 페이지 보기
                    </Link>
                  )}
                  <button
                    disabled={busy || !!row.document.source}
                    onClick={async () => {
                      const visibility =
                        row.visibility === "public" ? "private" : "public";
                      if (
                        !confirm(
                          visibility === "public"
                            ? "레시피 내용·사진·표시 이름을 누구나 볼 수 있도록 공개할까요?"
                            : "비공개로 바꾸면 기존 공유 링크의 새 조회가 차단됩니다. 변경할까요?",
                        )
                      )
                        return;
                      setBusy(true);
                      try {
                        const response = await fetch(
                          "/api/my-recipes/visibility",
                          {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              id: row.id,
                              revision: row.revision,
                              visibility,
                              expectedUserId: owner,
                            }),
                          },
                        );
                        const data = await response.json();
                        if (!response.ok) throw Error(data.message);
                        replace(data.recipe);
                        setMessage(data.message + " " + (data.warning || ""));
                      } catch (e) {
                        setMessage((e as Error).message);
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    {row.document.source
                      ? "가져온 레시피 · 비공개 전용"
                      : row.visibility === "public"
                        ? "비공개로 변경"
                        : "공개하기"}
                  </button>
                  <p>{row.document.description}</p>
                  <time>
                    {new Date(row.updated_at).toLocaleString("ko-KR")}
                  </time>
                  <div className="my-actions">
                    <button onClick={() => setDetail(row)}>상세 보기</button>
                    <button
                      onClick={() => {
                        startEditor({
                          id: row.id,
                          revision: row.revision,
                          draft: structuredClone(row.document),
                          photo_path: row.photo_path,
                        });
                        setMessage("");
                      }}
                    >
                      수정
                    </button>
                    <button onClick={() => setDeleting(row)}>삭제</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {!loading && !loadError && rows.length === 0 && (
            <p>아직 작성한 레시피가 없어요.</p>
          )}
          {!loading &&
            !loadError &&
            rows.length > 0 &&
            matchingRows.length === 0 && (
              <section className="my-notice" aria-label="검색 결과 없음">
                <h2>검색 결과가 없습니다</h2>
                <p style={{ overflowWrap: "anywhere" }}>검색어: “{search}”</p>
                <button onClick={() => setSearch("")}>검색 초기화</button>
              </section>
            )}
        </>
      )}
      {!edit && (
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const r = await fetch("/api/my-recipes/cleanup", {
                method: "POST",
                headers: { "X-Expected-User": owner },
              });
              const data = await r.json();
              setMessage(data.message);
            } catch {
              setMessage("사진 정리를 완료하지 못했어요.");
            } finally {
              setBusy(false);
            }
          }}
        >
          사용하지 않는 사진 정리
        </button>
      )}
      {detail && active && (
        <RecipeDialog
          recipe={toRecipe(detail)}
          dictionary={dictionary}
          pantry={pantry}
          saved={false}
          ready={false}
          onSave={() => {}}
          onClose={() => setDetail(null)}
          privatePhoto={
            detail.photo_path
              ? `/api/my-recipes/photo?id=${detail.id}&v=${detail.revision}`
              : undefined
          }
          privateRecipe
        />
      )}
      {deleting && active && (
        <DeleteConfirmation onClose={() => setDeleting(null)}>
          <p>‘{deleting.document.title}’을 삭제할까요? 되돌릴 수 없어요.</p>
          <button autoFocus disabled={busy} onClick={() => setDeleting(null)}>
            취소
          </button>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const data = await write({
                  action: "delete",
                  id: deleting.id,
                  revision: deleting.revision,
                  expectedUserId: owner,
                });
                setRows(rows.filter((r) => r.id !== deleting.id));
                setDeleting(null);
                setMessage(data.warning || "삭제했어요.");
              } catch (e) {
                setMessage((e as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            삭제 확인
          </button>
        </DeleteConfirmation>
      )}
    </>
  );
}

function DeleteConfirmation({
  children,
  onClose,
}: {
  children: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="my-confirm"
      aria-label="레시피 삭제 확인"
      onClose={onClose}
    >
      {children}
    </dialog>
  );
}
