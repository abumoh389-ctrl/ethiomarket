import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ImageOff, Loader2 } from "lucide-react";

import MigrationPendingState from "../../components/MigrationPendingState";
import {
  CommentThread,
  PhotoPostCard,
} from "../../components/photoscroll";
import useViewTracking from "../../hooks/useViewTracking";
import useLanguage from "../../context/LanguageContext";
import { apiGet, apiGetPublic } from "../../services/api";
import "./PhotoPostDetail.css";

/**
 * PhotoPostDetail — /photoscroll/:postId
 *
 * Loads a single PhotoScroll post, renders it through PhotoPostCard with the
 * full caption (hashtag chips link /hashtag/:tag), and mounts CommentThread
 * underneath. Anonymous visitors are supported: the loader prefers the
 * authenticated apiGet helper and falls back to the anonymous-safe public read
 * when no session exists. Mounting records a deduplicated view via
 * useViewTracking("photo_post", postId).
 *
 * Requirement refs: 5.1–5.11, 6.1, 13.5
 */
export default function PhotoPostDetail() {
  const { postId } = useParams();
  const navigate = useNavigate();
  const { t } = useLanguage();

  const [post, setPost] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(null);
  const [migrationPending, setMigrationPending] = useState(false);

  const requestSeqRef = useRef(0);

  useViewTracking("photo_post", postId);

  useEffect(() => {
    if (!postId) return undefined;

    const requestSeq = ++requestSeqRef.current;

    async function loadPost() {
      setLoading(true);
      setNotFound(false);
      setError(null);
      setMigrationPending(false);

      try {
        let result;

        try {
          result = await apiGet(`/photoscroll/${postId}`);
        } catch (sessionError) {
          // Anonymous visitors fall back to the public read endpoint.
          if (!/log in/i.test(String(sessionError?.message || ""))) {
            throw sessionError;
          }

          result = await apiGetPublic(`/photoscroll/${postId}`);
        }

        if (requestSeq !== requestSeqRef.current) return;

        if (result?.migrationPending && !result?.data) {
          setPost(null);
          setMigrationPending(true);
          return;
        }

        if (!result?.data) {
          setPost(null);
          setNotFound(true);
          return;
        }

        setPost(result.data);
      } catch (err) {
        if (requestSeq !== requestSeqRef.current) return;

        const message = String(err?.message || "");

        if (/not found/i.test(message)) {
          setPost(null);
          setNotFound(true);
          return;
        }

        if (/migration/i.test(message)) {
          setPost(null);
          setMigrationPending(true);
          return;
        }

        setPost(null);
        setError(message || "Failed to load the photo post.");
      } finally {
        if (requestSeq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    }

    loadPost();

    return undefined;
  }, [postId]);

  function handleBack() {
    if (window.history.state && window.history.state.idx > 0) {
      navigate(-1);
      return;
    }

    navigate("/photoscroll");
  }

  return (
    <main className="photo-post-detail">
      <button
        type="button"
        className="photo-post-detail-back"
        onClick={handleBack}
        aria-label={t("back")}
      >
        <ArrowLeft size={18} aria-hidden="true" />
        {t("back")}
      </button>

      {loading && (
        <div className="photo-post-detail-state" role="status">
          <Loader2 size={26} className="spin" aria-hidden="true" />
          <p>…</p>
        </div>
      )}

      {!loading && migrationPending && (
        <MigrationPendingState context="Photo post details" />
      )}

      {!loading && !migrationPending && notFound && (
        <div className="photo-post-detail-state em-empty-state" role="alert">
          <ImageOff size={28} aria-hidden="true" />
          <h2>{t("noPostsYet")}</h2>
          <p>{t("profileNotFound")}</p>
        </div>
      )}

      {!loading && !migrationPending && !notFound && error && (
        <div className="photo-post-detail-state em-empty-state" role="alert">
          <ImageOff size={28} aria-hidden="true" />
          <h2>{t("noPostsYet")}</h2>
          <p>{error}</p>
          <button
            type="button"
            className="em-button em-button-secondary"
            onClick={() => window.location.reload()}
            aria-label="Retry loading the photo post"
          >
            {t("loadMore")}
          </button>
        </div>
      )}

      {!loading && !migrationPending && !notFound && !error && post && (
        <div className="photo-post-detail-body">
          <PhotoPostCard post={post} showFullCaption />

          <CommentThread postId={post.id || postId} />
        </div>
      )}
    </main>
  );
}
