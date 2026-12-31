import { useState } from "react";
import { Hash, X } from "lucide-react";

import useHashtagAutocomplete from "../../hooks/useHashtagAutocomplete";
import useLanguage from "../../context/LanguageContext";
import {
  MAX_HASHTAGS_PER_POST,
  MAX_HASHTAG_LENGTH,
  normaliseHashtagInput,
} from "../../lib/photoscroll/photoPostMeta";
import "./HashtagAutocomplete.css";

/**
 * HashtagAutocomplete
 *
 * Tag chips plus a free-text input with prefix suggestions from the popular
 * hashtag index. Enter or comma commits the typed tag; Backspace on an empty
 * input removes the last chip; suggestion rows commit on click. The chip list
 * is capped at 30 tags with a live counter.
 *
 * Props:
 *   value        string[] of already-committed tags
 *   onChange      called with the next full tag array
 *   max           chip cap (default 30)
 *
 * Requirement refs: 2.6, 2.7, 6.4
 */
export default function HashtagAutocomplete({
  value = [],
  onChange,
  max = MAX_HASHTAGS_PER_POST,
}) {
  const { t } = useLanguage();
  const { suggestions, search, loading } = useHashtagAutocomplete();

  const [input, setInput] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const tags = Array.isArray(value) ? value : [];
  const atCap = tags.length >= max;

  function commitTag(raw) {
    const tag = normaliseHashtagInput(raw).slice(0, MAX_HASHTAG_LENGTH);

    if (!tag || tags.includes(tag) || tags.length >= max) return;

    onChange?.([...tags, tag]);
  }

  function removeTag(tag) {
    onChange?.(tags.filter((entry) => entry !== tag));
  }

  function handleKeyDown(event) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();

      const suggestion = open ? suggestions[activeIndex] : null;

      if (suggestion?.tag) {
        commitTag(suggestion.tag);
        setInput("");
        setOpen(false);
        setActiveIndex(-1);
        return;
      }

      if (input.trim()) {
        commitTag(input);
        setInput("");
        setOpen(false);
        setActiveIndex(-1);
      }
      return;
    }

    if (open && event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) =>
        Math.min(current + 1, suggestions.length - 1)
      );
      return;
    }

    if (open && event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) => Math.max(current - 1, 0));
      return;
    }

    if (event.key === "Backspace" && !input && tags.length > 0) {
      event.preventDefault();
      onChange?.(tags.slice(0, -1));
    }

    if (event.key === "Escape") {
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  return (
    <div className="hashtag-autocomplete">
      <div className="hashtag-autocomplete-field">
        <Hash size={16} aria-hidden="true" />
        <ul className="hashtag-autocomplete-chips" aria-label={t("addHashtags")}>
          {tags.map((tag) => (
            <li key={tag} className="hashtag-autocomplete-chip">
              <span>#{tag}</span>
              <button
                type="button"
                onClick={() => removeTag(tag)}
                aria-label={`${t("clear")} #${tag}`}
              >
                <X size={12} />
              </button>
            </li>
          ))}
          <li className="hashtag-autocomplete-input-wrap">
            <input
              type="text"
              value={input}
              placeholder={atCap ? `0/${max}` : t("addHashtags")}
              aria-label={t("addHashtags")}
              maxLength={MAX_HASHTAG_LENGTH + 1}
              disabled={atCap}
              onChange={(event) => {
                const next = event.target.value.replace(/[\s,]/g, "");
                setInput(next);
                setActiveIndex(-1);
                search(next);
                setOpen(next.length > 0);
              }}
              onKeyDown={handleKeyDown}
              onBlur={() => window.setTimeout(() => setOpen(false), 120)}
            />
            <span className="hashtag-autocomplete-counter" aria-hidden="true">
              {tags.length}/{max}
            </span>
          </li>
        </ul>
      </div>

      {open && (
        <ul
          className="hashtag-autocomplete-dropdown"
          role="listbox"
          aria-label={t("exploreHashtags")}
          aria-activedescendant={
            activeIndex >= 0
              ? `hashtag-option-${suggestions[activeIndex]?.tag}`
              : undefined
          }
        >
          {loading && <li className="hashtag-autocomplete-hint">…</li>}
          {!loading && suggestions.length === 0 && (
            <li className="hashtag-autocomplete-hint">#{input}</li>
          )}
          {!loading &&
            suggestions.map((suggestion, index) => (
              <li
                key={suggestion.tag}
                role="option"
                aria-selected={index === activeIndex}
                id={`hashtag-option-${suggestion.tag}`}
              >
                <button
                  type="button"
                  className={index === activeIndex ? "active" : ""}
                  onClick={() => {
                    commitTag(suggestion.tag);
                    setInput("");
                    setOpen(false);
                    setActiveIndex(-1);
                  }}
                >
                  <span>#{suggestion.tag}</span>
                  <small>{suggestion.postCount.toLocaleString()}</small>
                </button>
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
