"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import type {
  Ingredient,
  IngredientDictionary,
} from "@/features/ingredients/types";

interface Props {
  value: string;
  onChange(value: string): void;
  dictionary: IngredientDictionary;
  error: boolean;
  disabled?: boolean;
  inputId?: string;
  errorMessageId?: string;
}

export function IngredientAutocomplete({
  value,
  onChange,
  dictionary,
  error,
  disabled = false,
  inputId = "ingredient",
  errorMessageId = "ingredient-error",
}: Props) {
  const listId = useId();
  const helpId = `${inputId}-autocomplete-help`;
  const container = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const suggestions = dictionary.search(value);
  const showPopup = !disabled && expanded && value.trim().length > 0;
  const showList = showPopup && suggestions.length > 0;
  const activeId =
    showList && activeIndex >= 0 && activeIndex < suggestions.length
      ? `${listId}-${suggestions[activeIndex].id}`
      : undefined;

  useEffect(() => {
    function dismiss(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !container.current?.contains(event.target)
      )
        setExpanded(false);
    }
    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  useEffect(() => {
    if (activeId)
      document.getElementById(activeId)?.scrollIntoView({ block: "nearest" });
  }, [activeId]);

  function choose(ingredient: Ingredient) {
    onChange(ingredient.canonicalName);
    input.current?.focus();
    setExpanded(false);
    setActiveIndex(-1);
  }

  return (
    <div
      className="ingredient-autocomplete"
      ref={container}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setExpanded(false);
      }}
    >
      <input
        ref={input}
        id={inputId}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={showList ? listId : undefined}
        aria-activedescendant={activeId}
        aria-invalid={error}
        aria-describedby={`ingredient-hint ${helpId}${error ? ` ${errorMessageId}` : ""}`}
        value={value}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.value);
          setExpanded(true);
          setActiveIndex(-1);
        }}
        onFocus={() => {
          setExpanded(true);
          setActiveIndex(-1);
        }}
        onKeyDown={(event) => {
          // 한글 조합을 확정하는 Enter를 추천 선택으로 처리하지 않습니다.
          if (
            event.nativeEvent.isComposing ||
            event.nativeEvent.keyCode === 229
          )
            return;
          if (
            (event.key === "ArrowDown" || event.key === "ArrowUp") &&
            suggestions.length > 0
          ) {
            event.preventDefault();
            setExpanded(true);
            const direction = event.key === "ArrowDown" ? 1 : -1;
            setActiveIndex((current) =>
              !showList || current < 0
                ? direction === 1
                  ? 0
                  : suggestions.length - 1
                : (current + direction + suggestions.length) %
                  suggestions.length,
            );
          } else if (event.key === "Enter" && activeId) {
            event.preventDefault();
            choose(suggestions[activeIndex]);
          } else if (event.key === "Escape" && showPopup) {
            event.preventDefault();
            event.stopPropagation();
            setExpanded(false);
            setActiveIndex(-1);
          } else if (event.key === "Tab") {
            setExpanded(false);
          }
        }}
        placeholder="예: 달걀 또는 계란"
        maxLength={20}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
      />
      <span id={helpId} className="sr-only">
        위아래 방향키로 추천을 탐색하고 Enter로 선택하세요. Escape로 닫고
        Tab으로 추가 버튼으로 이동할 수 있어요.
      </span>
      {showPopup && (
        <div className="ingredient-suggestions">
          {showList ? (
            <div id={listId} role="listbox" aria-label="추천 식재료">
              {suggestions.map((ingredient, index) => (
                <button
                  key={ingredient.id}
                  id={`${listId}-${ingredient.id}`}
                  type="button"
                  role="option"
                  tabIndex={-1}
                  aria-selected={activeIndex === index}
                  // 마우스는 입력 포커스를 유지하고 터치는 기본 스크롤을 허용합니다.
                  onPointerDown={(event) => {
                    if (event.pointerType === "mouse") event.preventDefault();
                  }}
                  onClick={() => choose(ingredient)}
                >
                  <Search size={15} aria-hidden="true" />
                  <span>
                    {ingredient.canonicalName}
                    {ingredient.aliases.length > 0 && (
                      <span className="ingredient-aliases">
                        {" "}
                        ({ingredient.aliases.join(", ")})
                      </span>
                    )}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="ingredient-no-results">
              추천 재료가 없어요. 입력한 이름으로 추가할 수 있어요.
            </p>
          )}
        </div>
      )}
      <span className="sr-only" role="status">
        {showPopup ? `${suggestions.length}개의 추천 식재료가 있어요.` : ""}
      </span>
    </div>
  );
}
