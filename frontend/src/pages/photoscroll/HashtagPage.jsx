import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Hash, ImageOff, Loader2, RefreshCw } from "lucide-react";

import MigrationPendingState from "../../components/MigrationPendingState";
import { PhotoPostCard } from "../../components/photoscroll";
import useLanguage from "../../context/LanguageContext";
import { apiGetPublic } from "../../services/api";
import "./HashtagPage.css";

const PAGE_LIMIT = 20;

function normaliseTagParam(raw) {
  return decodeURIComponent(String(raw || ""))
    .replace(/^#+/, "")
    .trim()
    .toLowerCase();
}

/**
 * HashtagPage — /hashtag/:tag
 *
 * Hashtag discovery surface:
 *   - heading "#tag" for the normalised tag;
 *   - trending-hashtags strip fed by GET /hashtags/popular, linking each
 *     chip to /hashtag/:tag;
 *   - cursor-paginated feed from GET /hashtag/:tag/feed rendered as
 *     PhotoPostCard rows with id-deduplicated page appends;
 *   - loading, migration-pending, empty, and error-retry states.
 *
 * Requirement refs: 6.1, 6.5, 11.1
 */
export default function HashtagPage() {
  const { tag: rawTag } = useParams();
  const { t } = useLanguage();

  const tag = normaliseTagParam(rawTag);

  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [migrationPending, setMigrationPending] = useState(false);

  const [popularTags, setPopularTags] = useState([]);
  const [popularPending, setPopularPending] = useState(false);

  const cursorRef = useRef(null);
  const seenIdsRef = useRef(new Set());
  const requestSeqRef = useRef(0);

  const fetchPage = useCallback(
    async (cursor, replace) => {
      if (!tag) return;

      const requestSeq = ++requestSeqRef.current;

      setLoading(true);
      setError(null);

      try {
        const query = new URLSearchParams({
          limit: String(PAGE_LIMIT),
        });

        if (cursor) query.set("cursor", cursor);

        const result = await apiGetPublic(
          `/hashtag/${encodeURIComponent(tag)}/feed?${query.toString()}`
        );

        if (requestSeq !== requestSeqRef.current) return;

        const page = Array.isArray(result?.data) ? result.data : [];
        const nextCursor = result?.nextCursor || null;

        setMigrationPending(Boolean(result?.migrationPending));

        if (replace) seenIdsRef.current = new Set();

        const fresh = page.filter(
          (item) => item?.id && !seenIdsRef.current.has(item.id)
        );

        for (const item of fresh) seenIdsRef.current.add(item.id);

        setPosts((current) => (replace ? fresh : [...current, ...fresh]));

        cursorRef.current = nextCursor;
        setHasMore(Boolean(nextCursor) && page.length > 0);
      } catch (err) {
        if (requestSeq !== requestSeqRef.current) return;

        setError(err?.message || "Failed to load the hashtag feed.");
      } finally {
        if (requestSeq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [tag]
  );

  useEffect(() => {
    if (!tag) return undefined;

    cursorRef.current = null;
    seenIdsRef.current = new Set();
    setPosts([]);
    setHasMore(false);
    setMigrationPending(false);

    fetchPage(null, true);

    return undefined;
  }, [tag, fetchPage]);

  useEffect(() => {
    let active = true;

    async function loadPopular() {
      try {
        const result = await apiGetPublic("/hashtags/popular");

        if (!active) return;

        setPopularTags(Array.isArray(result?.data) ? result.data : []);
        setPopularPending(Boolean(result?.migrationPending));
      } catch {
        if (!active) return;

        // Popular-tag reads degrade silently; the hashtag feed still loads.
        setPopularTags([]);
        setPopularPending(true);
      }
    }

    loadPopular();

    return () => {
      active = false;
    };
  }, []);

  const initialLoading = loading && posts.length === 0;

  return (
    <main className="hashtag-page">
      <header className="hashtag-page-header">
        <h1>
          <Hash size={22} aria-hidden="true" />
          #{tag}
        </h1>
        <p>{t("exploreHashtags")}</p>
      </header>

      <section className="hashtag-page-trending" aria-label={t("trendingHashtags")}>
        <h2>{t("trendingHashtags")}</h2>

        {popularPending && (
          <p className="hashtag-page-note" role="status">
            {t("noPostsYet")} — migration pending
          </p>
        )}

        {!popularPending && popularTags.length === 0 && (
          <p className="hashtag-page-note">{t("noPostsYet")}</p>
        )}

        <ul className="hashtag-page-tags">
          {popularTags.map((entry) => {
            const entryTag = normaliseTagParam(entry?.tag);

            return (
              <li key={entryTag}>
                <Link
                  to={`/hashtag/${encodeURIComponent(entryTag)}`}
                  className={`hashtag-page-tag ${entryTag === tag ? "active" : ""}`}
                  aria-current={entryTag === tag ? "page" : undefined}
                >
                  #{entryTag}
                  <small>{Number(entry?.post_count || 0).toLocaleString()}</small>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="hashtag-page-feed" aria-label={`#${tag}`}>
        {initialLoading && (
          <div className="hashtag-page-state" role="status">
            <Loader2 size={24} className="spin" aria-hidden="true" />
            <p>…</p>
          </div>
        )}

        {!initialLoading && error && (
          <div className="hashtag-page-state em-empty-state" role="alert">
            <ImageOff size={26} aria-hidden="true" />
            <p>{error}</p>
            <button
              type="button"
              className="em-button em-button-secondary"
              onClick={() => fetchPage(null, true)}
              aria-label="Retry loading the hashtag feed"
            >
              <RefreshCw size={16} aria-hidden="true" />
              Retry
            </button>
          </div>
        )}

        {!initialLoading && !error && migrationPending && (
          <MigrationPendingState context={`#${tag} posts`} />
        )}

        {!initialLoading && !error && !migrationPending && posts.length === 0 && (
          <div className="hashtag-page-state em-empty-state">
            <ImageOff size={26} aria-hidden="true" />
            <h2>{t("noPostsYet")}</h2>
            <p>{t("beFirstToPost")}</p>
          </div>
        )}

        {posts.length > 0 && (
          <ul className="hashtag-page-list">
            {posts.map((post) => (
              <li key={post.id}>
                <PhotoPostCard post={post} />
              </li>
            ))}
          </ul>
        )}

        {hasMore && posts.length > 0 && (
          <button
            type="button"
            className="hashtag-page-more"
            onClick={() => fetchPage(cursorRef.current, false)}
            disabled={loading}
            aria-label={t("loadMore")}
          >
            {loading ? "…" : t("loadMore")}
          </button>
        )}
      </section>
    </main>
  );
}
