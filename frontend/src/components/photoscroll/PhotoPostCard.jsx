import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Heart,
  MessageCircle,
  Repeat2,
  Share2,
} from "lucide-react";

import FollowButton from "../FollowButton";
import ImageViewer from "../ImageViewer";
import NewPostCard from "../NewPostCard";
import ProfileAvatar from "../ProfileAvatar";
import AuthGateDialog from "../AuthGateDialog";
import useAuth from "../../hooks/useAuth";
import useLike from "../../hooks/useLike";
import useLanguage from "../../context/LanguageContext";
import { apiDelete, apiPost } from "../../services/api";
import RecommendationFeedback from "./RecommendationFeedback";
import SaveToCollectionDialog from "./SaveToCollectionDialog";
import PhotoReportDialog from "./PhotoReportDialog";
import {
  categoryLabelKey,
  extractCaptionHashtags,
  snippetCaption,
} from "../../lib/photoscroll/photoPostMeta";
import { resolvePhotoImages } from "../../lib/photoscroll/photoUrl";
import "./PhotoPostCard.css";

dayjs.extend(relativeTime);

const CAPTION_SNIPPET_LENGTH = 125;

function buildShareUrl(postId) {
  const base = typeof window !== "undefined"
    ? `${window.location.origin}/photoscroll/${postId}`
    : `/photoscroll/${postId}`;

  return base;
}

/**
 * PhotoPostCard
 *
 * Feed card for a PhotoScroll post:
 *   - poster identity (avatar, name, @username, relative time) with a compact
 *     FollowButton;
 *   - responsive image layout — 1 image full width, 2 side by side, 3+ a grid
 *     carousel with arrow and swipe navigation;
 *   - ImageViewer opens on image click;
 *   - caption snippet with expand, hashtag chips linking /hashtag/:tag, and a
 *     category chip;
 *   - like via useLike("photo_post", postId), comment count linking to the
 *     post detail, share (Web Share / clipboard), save dialog, repost toggle;
 *   - overflow menu mounting RecommendationFeedback (with report entry).
 *
 * The whole card is wrapped in NewPostCard so freshly published posts get the
 * shared one-time entrance animation.
 *
 * Requirement refs: 3.14, 3.15, 4.4–4.7, 5.1, 5.2, 5.6, 5.11, 12.3
 */
export default function PhotoPostCard({ post, showFullCaption = false }) {
  const { user } = useAuth();
  const { t } = useLanguage();

  const postId = post?.id || null;
  const author = post?.author || {};

  const images = useMemo(() => resolvePhotoImages(post?.images), [post?.images]);

  const hashtags = useMemo(() => {
    if (Array.isArray(post?.hashtags) && post.hashtags.length > 0) {
      return post.hashtags.slice(0, 30);
    }

    return extractCaptionHashtags(post?.caption);
  }, [post?.hashtags, post?.caption]);

  const { liked, likes, toggle } = useLike(
    postId ? "photo_post" : undefined,
    postId
  );

  const [carouselIndex, setCarouselIndex] = useState(0);
  const [captionExpanded, setCaptionExpanded] = useState(false);
  const [viewerIndex, setViewerIndex] = useState(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [reposted, setReposted] = useState(false);
  const [shared, setShared] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const touchStartX = useRef(null);

  const captionText = String(post?.caption || "");
  const captionClipped =
    !showFullCaption && !captionExpanded && captionText.length > CAPTION_SNIPPET_LENGTH;

  const displayCaption = captionClipped
    ? snippetCaption(captionText, CAPTION_SNIPPET_LENGTH)
    : captionText;

  const stepCarousel = (delta) => {
    if (images.length === 0) return;

    setCarouselIndex((current) => (current + delta + images.length) % images.length);
  };

  async function handleShare() {
    const url = buildShareUrl(postId);

    try {
      if (navigator.share) {
        await navigator.share({ title: t("photoScroll"), url });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
      }
    } catch {
      // Share cancellation is not an error state.
    }

    setShared(true);
    window.setTimeout(() => setShared(false), 1800);
  }

  async function toggleRepost() {
    if (!user) {
      setGateOpen(true);
      return;
    }

    try {
      if (reposted) {
        await apiDelete(`/photoscroll/${postId}/repost`);
        setReposted(false);
      } else {
        await apiPost(`/photoscroll/${postId}/repost`);
        setReposted(true);
      }
    } catch {
      // Migration-pending or rejected reposts keep the previous state.
    }
  }

  function handleSaveClick() {
    if (!user) {
      setGateOpen(true);
      return;
    }

    setSaveOpen(true);
  }

  const imageCount = images.length;

  return (
    <NewPostCard
      itemId={postId}
      createdAt={post?.published_at || post?.created_at}
      className="photo-post-card-wrap"
    >
      <article className="photo-post-card em-card">
        <header className="photo-post-card-header">
          <ProfileAvatar
            name={author.full_name || author.username}
            avatarPath={author.avatar_path}
          />

          <div className="photo-post-card-identity">
            <Link
              to={`/profile/${author.id || ""}`}
              className="photo-post-card-name"
            >
              {author.full_name || author.id}
            </Link>

            {author.username && (
              <Link
                to={`/u/${author.username}`}
                className="photo-post-card-username"
              >
                @{author.username}
              </Link>
            )}

            <time
              dateTime={post?.published_at || post?.created_at}
              className="photo-post-card-time"
            >
              {dayjs(post?.published_at || post?.created_at).fromNow()}
            </time>
          </div>

          <FollowButton followedId={author.id} compact />
        </header>

        {imageCount === 1 && (
          <button
            type="button"
            className="photo-post-card-media single"
            aria-label={`${t("photoScroll")} ${postId}`}
            onClick={() => setViewerIndex(0)}
          >
            <img src={images[0].url} alt={displayCaption || t("photoScroll")} loading="lazy" />
          </button>
        )}

        {imageCount === 2 && (
          <div className="photo-post-card-media pair">
            {images.map((image, index) => (
              <button
                key={image.path || index}
                type="button"
                aria-label={`${t("photoScroll")} ${postId} ${index + 1}`}
                onClick={() => setViewerIndex(index)}
              >
                <img src={image.url} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        )}

        {imageCount >= 3 && (
          <div
            className="photo-post-card-media carousel"
            onTouchStart={(event) => {
              touchStartX.current = event.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(event) => {
              const start = touchStartX.current;
              touchStartX.current = null;

              if (start == null) return;

              const delta = (event.changedTouches[0]?.clientX ?? start) - start;

              if (Math.abs(delta) < 40) return;

              stepCarousel(delta > 0 ? -1 : 1);
            }}
          >
            <button
              type="button"
              className="photo-post-carousel-nav prev"
              aria-label="Previous photo"
              onClick={() => stepCarousel(-1)}
            >
              <ChevronLeft size={20} />
            </button>

            <div className="photo-post-carousel-grid">
              {images.map((image, index) => (
                <button
                  key={image.path || index}
                  type="button"
                  className={index === carouselIndex ? "active" : ""}
                  aria-label={`${t("photoScroll")} ${postId} ${index + 1}`}
                  onClick={() => setViewerIndex(index)}
                >
                  <img src={image.thumbUrl || image.url} alt="" loading="lazy" />
                </button>
              ))}
            </div>

            <button
              type="button"
              className="photo-post-carousel-nav next"
              aria-label="Next photo"
              onClick={() => stepCarousel(1)}
            >
              <ChevronRight size={20} />
            </button>

            <span className="photo-post-carousel-counter" aria-hidden="true">
              {carouselIndex + 1}/{imageCount}
            </span>
          </div>
        )}

        <div className="photo-post-card-caption">
          <p>{displayCaption}</p>

          {captionClipped && (
            <button
              type="button"
              onClick={() => setCaptionExpanded(true)}
              aria-label={t("discoverContent")}
            >
              … {t("discoverContent")}
            </button>
          )}
        </div>

        {(hashtags.length > 0 || post?.category) && (
          <div className="photo-post-card-tags">
            {post?.category && (
              <span className="photo-post-card-category em-badge em-badge-success">
                {t(categoryLabelKey(post.category))}
              </span>
            )}

            {hashtags.map((tag) => (
              <Link
                key={tag}
                to={`/hashtag/${encodeURIComponent(tag)}`}
                className="photo-post-card-hashtag"
              >
                #{tag}
              </Link>
            ))}
          </div>
        )}

        <footer className="photo-post-card-actions">
          <button
            type="button"
            className={`photo-post-action like ${liked ? "active" : ""}`}
            aria-pressed={liked}
            aria-label={liked ? t("unlike") : t("like")}
            onClick={async () => {
              const allowed = await toggle();

              if (!allowed) setGateOpen(true);
            }}
          >
            <Heart size={18} fill={liked ? "currentColor" : "none"} />
            <span>{Number(likes || 0).toLocaleString()}</span>
          </button>

          <Link
            to={`/photoscroll/${postId}`}
            className="photo-post-action comment"
            aria-label={t("comment")}
          >
            <MessageCircle size={18} />
            <span>
              {Number(post?.comment_count || 0).toLocaleString()}
            </span>
          </Link>

          <button
            type="button"
            className={`photo-post-action repost ${reposted ? "active" : ""}`}
            aria-pressed={reposted}
            aria-label={reposted ? t("unrepost") : t("repost")}
            onClick={toggleRepost}
          >
            <Repeat2 size={18} />
            <span>
              {Number(
                (post?.repost_count || 0) + (reposted ? 1 : 0)
              ).toLocaleString()}
            </span>
          </button>

          <button
            type="button"
            className="photo-post-action share"
            aria-label={t("share")}
            onClick={handleShare}
          >
            <Share2 size={18} />
            <span>{shared ? "✓" : t("share")}</span>
          </button>

          <button
            type="button"
            className={`photo-post-action save ${saved ? "active" : ""}`}
            aria-pressed={saved}
            aria-label={saved ? t("unsave") : t("save")}
            onClick={handleSaveClick}
          >
            <Bookmark
              size={18}
              fill={saved ? "currentColor" : "none"}
            />
            <span>
              {Number(
                (post?.save_count || 0) + (saved ? 1 : 0)
              ).toLocaleString()}
            </span>
          </button>

          <RecommendationFeedback
            postId={postId}
            post={post}
            onReport={() => setReportOpen(true)}
          />
        </footer>
      </article>

      {viewerIndex != null && (
        <ImageViewer
          images={images.map((image) => ({
            url: image.url,
            caption: displayCaption || null,
          }))}
          startIndex={viewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      )}

      <SaveToCollectionDialog
        postId={postId}
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        onSaved={(value) => setSaved(value)}
      />

      <PhotoReportDialog
        postId={postId}
        open={reportOpen}
        onClose={() => setReportOpen(false)}
      />

      <AuthGateDialog
        open={gateOpen}
        onClose={() => setGateOpen(false)}
        reason={`${t("photoScroll")} — ${t("signIn")}`}
        intendedAction={{ type: "photo_post_engage", postId }}
      />
    </NewPostCard>
  );
}
