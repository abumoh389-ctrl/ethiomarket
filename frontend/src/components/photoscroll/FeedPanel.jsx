import { useCallback, useEffect, useRef, useState } from "react";
import { ImageOff, RefreshCw } from "lucide-react";

import useAuth from "../../hooks/useAuth";
import useFeed from "../../hooks/useFeed";
import useLanguage from "../../context/LanguageContext";
import PhotoPostCard from "./PhotoPostCard";
import "./FeedPanel.css";

const FEED_TABS = [
  { type: "foryou", labelKey: "forYou" },
  { type: "following", labelKey: "following" },
  { type: "latest", labelKey: "latest" },
  { type: "popular", labelKey: "popular" },
  { type: "nearby", labelKey: "nearby" },
  { type: "saved", labelKey: "saved" },
];

const PAGE_LIMIT = 20;

function scrollStorageKey(scopeKey) {
  return `photoscroll:scroll:${scopeKey}`;
}

/**
 * FeedPanel
 *
 * PhotoScroll feed surface:
 *   - ARIA tab bar for the six feed types (keyboard navigable);
 *   - infinite scroll through an IntersectionObserver sentinel;
 *   - sessionStorage scroll-position restoration keyed by feed scope so a
 *     round trip to a post detail returns to the same offset;
 *   - skeleton cards for the initial page, plus empty, error-retry, and
 *     migration-pending states.
 *
 * `fetchFn` replaces the standard feed loader for hashtag pages: it receives
 * `{ cursor, limit }` and resolves `{ items, nextCursor, migrationPending }`.
 *
 * Requirement refs: 3.1–3.15, 11.1, 13.1
 */
export default function FeedPanel({ feedType = "latest", onSelect, fetchFn }) {
  const { user } = useAuth();
  const { t } = useLanguage();

  const [activeType, setActiveType] = useState(feedType);
  const scopeKey = fetchFn ? `hashtag:${feedType}` : activeType;

  const standardFeed = useFeed(activeType);

  // Hashtag (fetchFn) loader mirrors the useFeed contract locally.
  const [hashtagItems, setHashtagItems] = useState([]);
  const [hashtagLoading, setHashtagLoading] = useState(false);
  const [hashtagError, setHashtagError] = useState(null);
  const [hashtagHasMore, setHashtagHasMore] = useState(false);
  const [hashtagPending, setHashtagPending] = useState(false);
  const hashtagCursorRef = useRef(null);
  const hashtagSeenRef = useRef(new Set());

  useEffect(() => {
    setActiveType(feedType);
  }, [feedType]);

  const loadHashtagPage = useCallback(
    async (cursor, replace) => {
      if (typeof fetchFn !== "function") return;

      setHashtagLoading(true);
      setHashtagError(null);

      try {
        const result = await fetchFn({ cursor, limit: PAGE_LIMIT });

        const page = Array.isArray(result?.items) ? result.items : [];

        setHashtagPending(Boolean(result?.migrationPending));

        if (replace) hashtagSeenRef.current = new Set();

        const fresh = page.filter(
          (item) => item?.id && !hashtagSeenRef.current.has(item.id)
        );

        for (const item of fresh) hashtagSeenRef.current.add(item.id);

        setHashtagItems((current) => (replace ? fresh : [...current, ...fresh]));

        hashtagCursorRef.current = result?.nextCursor || null;

        setHashtagHasMore(Boolean(result?.nextCursor) && page.length > 0);
      } catch (err) {
        setHashtagError(err?.message || "Failed to load the feed.");
      } finally {
        setHashtagLoading(false);
      }
    },
    [fetchFn]
  );

  useEffect(() => {
    if (typeof fetchFn !== "function") return undefined;

    hashtagCursorRef.current = null;
    hashtagSeenRef.current = new Set();
    setHashtagItems([]);

    loadHashtagPage(null, true);

    return undefined;
  }, [fetchFn, loadHashtagPage]);

  const items = fetchFn ? hashtagItems : standardFeed.items;
  const loading = fetchFn ? hashtagLoading : standardFeed.loading;
  const error = fetchFn ? hashtagError : standardFeed.error;
  const hasMore = fetchFn ? hashtagHasMore : standardFeed.hasMore;
  const migrationPending = fetchFn
    ? hashtagPending
    : standardFeed.migrationPending;

  const loadMore = useCallback(() => {
    if (fetchFn) {
      if (hashtagCursorRef.current) {
        loadHashtagPage(hashtagCursorRef.current, false);
      }
      return;
    }

    standardFeed.loadMore();
  }, [fetchFn, loadHashtagPage, standardFeed]);

  const refresh = useCallback(() => {
    if (fetchFn) {
      loadHashtagPage(null, true);
      return;
    }

    standardFeed.refresh();
  }, [fetchFn, loadHashtagPage, standardFeed]);

  // Infinite scroll sentinel.
  const sentinelRef = useRef(null);

  useEffect(() => {
    const node = sentinelRef.current;

    if (!node || typeof IntersectionObserver === "undefined") return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          if (hasMore && !loading) loadMore();
        }
      },
      { root: null, rootMargin: "320px", threshold: 0 }
    );

    observer.observe(node);

    return () => observer.disconnect();
  }, [hasMore, loading, loadMore]);

  // Scroll-position preservation keyed by feed scope.
  const restoredRef = useRef(false);

  useEffect(() => {
    restoredRef.current = false;
  }, [scopeKey]);

  useEffect(() => {
    if (loading || restoredRef.current) return undefined;

    restoredRef.current = true;

    try {
      const saved = sessionStorage.getItem(scrollStorageKey(scopeKey));

      if (saved) {
        window.scrollTo(0, Number(saved) || 0);
      }
    } catch {
      // Storage may be unavailable; restore is best-effort.
    }

    return undefined;
  }, [loading, scopeKey]);

  useEffect(() => {
    const key = scrollStorageKey(scopeKey);

    return () => {
      try {
        sessionStorage.setItem(key, String(window.scrollY || 0));
      } catch {
        // Best-effort persistence only.
      }
    };
  }, [scopeKey]);

  const initialLoading = loading && items.length === 0;

  return (
    <div className="photo-feed-panel">
      {!fetchFn && (
        <div
          className="photo-feed-tabs"
          role="tablist"
          aria-label={t("photoScroll")}
          onKeyDown={(event) => {
            if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;

            const index = FEED_TABS.findIndex((tab) => tab.type === activeType);
            const delta = event.key === "ArrowRight" ? 1 : -1;
            const next =
              FEED_TABS[(index + delta + FEED_TABS.length) % FEED_TABS.length];

            setActiveType(next.type);
            onSelect?.(next.type);

            // ARIA Tab pattern: move focus along with the selection.
            window.requestAnimationFrame(() => {
              document
                .getElementById(`photo-feed-tab-${next.type}`)
                ?.focus();
            });
          }}
        >
          {FEED_TABS.map((tab) => {
            const selected = tab.type === activeType;

            return (
              <button
                key={tab.type}
                type="button"
                id={`photo-feed-tab-${tab.type}`}
                role="tab"
                aria-selected={selected}
                aria-controls={`photo-feed-panel-${activeType}`}
                aria-label={t(tab.labelKey)}
                tabIndex={selected ? 0 : -1}
                className={`photo-feed-tab ${selected ? "active" : ""}`}
                onClick={() => {
                  setActiveType(tab.type);
                  onSelect?.(tab.type);
                }}
              >
                {t(tab.labelKey)}
              </button>
            );
          })}
        </div>
      )}

      <div
        className="photo-feed-panel-body"
        role="tabpanel"
        id={`photo-feed-panel-${activeType}`}
        aria-labelledby={`photo-feed-tab-${activeType}`}
      >
      {initialLoading && (
        <div className="photo-feed-skeletons" aria-hidden="true">
          {[0, 1, 2].map((index) => (
            <div key={index} className="photo-feed-skeleton em-card">
              <div className="em-skeleton photo-feed-skeleton-avatar" />
              <div className="em-skeleton photo-feed-skeleton-image" />
              <div className="em-skeleton photo-feed-skeleton-line" />
              <div className="em-skeleton photo-feed-skeleton-line short" />
            </div>
          ))}
        </div>
      )}

      {!initialLoading && error && (
        <div className="photo-feed-state em-empty-state" role="alert">
          <ImageOff size={24} />
          <p>{error}</p>
          <button
            type="button"
            className="em-button em-button-secondary"
            onClick={refresh}
            aria-label="Retry loading the feed"
          >
            <RefreshCw size={16} />
            Retry
          </button>
        </div>
      )}

      {!initialLoading && !error && migrationPending && (
        <div className="photo-feed-state em-empty-state" role="status">
          <p>
            {t("photoScroll")} — migration pending approval; {t("noPostsYet")}.
          </p>
        </div>
      )}

      {!initialLoading && !error && !migrationPending && items.length === 0 && (
        <div className="photo-feed-state em-empty-state">
          <ImageOff size={24} />
          <h3>{t("noPostsYet")}</h3>
          <p>{user ? t("beFirstToPost") : t("discoverContent")}</p>
        </div>
      )}

      {!error && items.length > 0 && (
        <ul className="photo-feed-list">
          {items.map((post) => (
            <li key={post.id}>
              <PhotoPostCard post={post} />
            </li>
          ))}
        </ul>
      )}

      {hasMore && items.length > 0 && (
        <button
          type="button"
          className="photo-feed-more"
          onClick={loadMore}
          disabled={loading}
        >
          {loading ? "…" : t("loadMore")}
        </button>
      )}

      <div ref={sentinelRef} className="photo-feed-sentinel" aria-hidden="true" />
      </div>
    </div>
  );
}
