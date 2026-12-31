// Requires migrations 007_photo_posts.sql (+ 008/009 for saved / for-you).
// Anonymous-safe: public feed types load for guests; authenticated-only
// feed types return an empty list immediately for signed-out visitors.

import { useCallback, useEffect, useRef, useState } from "react";

import { apiGetPublic } from "../services/api";
import useAuth from "./useAuth";

const FEED_PAGE_LIMIT = 20;

const AUTH_ONLY_FEED_TYPES = new Set(["following", "saved"]);

/**
 * useFeed(feedType)
 *
 * Cursor-paginated PhotoScroll feed loader for
 * GET /photoscroll/feed?type=&limit=&cursor=.
 *
 * Behaviour:
 *   - `loadMore` appends the next page, dropping posts whose id was already
 *     returned for the current feed instance (id dedupe).
 *   - `refresh` restarts from the first page.
 *   - `following` / `saved` resolve to an empty items list without a network
 *     call whenever there is no signed-in user (the API would 401).
 *   - `migrationPending` is surfaced so panels can render a degraded notice
 *     while migrations 007–009 await approval.
 *
 * @param {"foryou"|"following"|"latest"|"popular"|"nearby"|"saved"} feedType
 * @returns {{
 *   items: Array<object>,
 *   loading: boolean,
 *   error: string|null,
 *   hasMore: boolean,
 *   migrationPending: boolean,
 *   loadMore: Function,
 *   refresh: Function
 * }}
 */
export default function useFeed(feedType = "latest") {
  const { user } = useAuth();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [migrationPending, setMigrationPending] = useState(false);

  const cursorRef = useRef(null);
  const seenIdsRef = useRef(new Set());
  const requestSeqRef = useRef(0);

  const requiresAuth = AUTH_ONLY_FEED_TYPES.has(feedType);

  const fetchPage = useCallback(
    async (cursor, replace) => {
      const requestSeq = ++requestSeqRef.current;

      setLoading(true);
      setError(null);

      try {
        const query = new URLSearchParams({
          type: feedType,
          limit: String(FEED_PAGE_LIMIT),
        });

        if (cursor) {
          query.set("cursor", cursor);
        }

        const result = await apiGetPublic(
          `/photoscroll/feed?${query.toString()}`
        );

        if (requestSeq !== requestSeqRef.current) return;

        const page = Array.isArray(result?.data) ? result.data : [];
        const nextCursor = result?.nextCursor || null;

        setMigrationPending(Boolean(result?.migrationPending));

        if (replace) {
          seenIdsRef.current = new Set();
        }

        const fresh = page.filter(
          (item) => item?.id && !seenIdsRef.current.has(item.id)
        );

        for (const item of fresh) {
          seenIdsRef.current.add(item.id);
        }

        setItems((current) => (replace ? fresh : [...current, ...fresh]));

        cursorRef.current = nextCursor;
        setHasMore(Boolean(nextCursor) && page.length > 0);
      } catch (err) {
        if (requestSeq !== requestSeqRef.current) return;

        setError(err?.message || "Failed to load the feed.");

        if (replace) {
          setItems([]);
          setHasMore(false);
        }
      } finally {
        if (requestSeq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [feedType]
  );

  useEffect(() => {
    if (requiresAuth && !user) {
      cursorRef.current = null;
      seenIdsRef.current = new Set();
      setItems([]);
      setHasMore(false);
      setLoading(false);
      setError(null);
      setMigrationPending(false);
      return undefined;
    }

    fetchPage(null, true);

    return undefined;
  }, [requiresAuth, user?.id, fetchPage]);

  const loadMore = useCallback(() => {
    if (!cursorRef.current) return;

    fetchPage(cursorRef.current, false);
  }, [fetchPage]);

  const refresh = useCallback(() => {
    fetchPage(null, true);
  }, [fetchPage]);

  return { items, loading, error, hasMore, migrationPending, loadMore, refresh };
}
