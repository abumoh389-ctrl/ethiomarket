// Requires migration 007_photo_posts.sql (hashtags table). The popular-tag
// listing degrades to an empty list with migrationPending semantics while
// the migration awaits approval.

import { useCallback, useEffect, useRef, useState } from "react";

import { apiGetPublic } from "../services/api";

const SEARCH_DEBOUNCE_MS = 300;
const MAX_SUGGESTIONS = 10;

/**
 * useHashtagAutocomplete()
 *
 * Debounced hashtag suggestions for the composer. The popular-tag listing
 * (GET /hashtags/popular) is fetched once per session and cached in the hook;
 * every `search(prefix)` call filters that cached list client-side by prefix,
 * which keeps autocomplete responsive and avoids a request per keystroke.
 *
 * @returns {{
 *   suggestions: Array<{ tag: string, postCount: number }>,
 *   search: (prefix: string) => void,
 *   loading: boolean
 * }}
 */
export default function useHashtagAutocomplete() {
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(false);

  const popularRef = useRef(null);
  const timerRef = useRef(null);
  const searchSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const search = useCallback((prefix) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const value = String(prefix ?? "")
      .replace(/^#+/, "")
      .trim()
      .toLowerCase();

    if (!value) {
      searchSeqRef.current += 1;
      setSuggestions([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    timerRef.current = setTimeout(async () => {
      const searchSeq = ++searchSeqRef.current;

      try {
        if (!popularRef.current) {
          const result = await apiGetPublic("/hashtags/popular");

          popularRef.current = Array.isArray(result?.data) ? result.data : [];
        }

        if (searchSeq !== searchSeqRef.current) return;

        const rows = popularRef.current;

        const matches = rows
          .filter((row) =>
            String(row?.tag || "").toLowerCase().startsWith(value)
          )
          .slice(0, MAX_SUGGESTIONS)
          .map((row) => ({ tag: row.tag, postCount: row.post_count || 0 }));

        setSuggestions(matches);
      } catch {
        if (searchSeq !== searchSeqRef.current) return;

        setSuggestions([]);
      } finally {
        if (searchSeq === searchSeqRef.current) {
          setLoading(false);
        }
      }
    }, SEARCH_DEBOUNCE_MS);
  }, []);

  return { suggestions, search, loading };
}
