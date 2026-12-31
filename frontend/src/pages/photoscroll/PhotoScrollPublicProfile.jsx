import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  Camera,
  ImageOff,
  Loader2,
  Share2,
  UserRound,
} from "lucide-react";

import FollowButton from "../../components/FollowButton";
import MigrationPendingState from "../../components/MigrationPendingState";
import ProfileAvatar from "../../components/ProfileAvatar";
import useAuth from "../../hooks/useAuth";
import useLanguage from "../../context/LanguageContext";
import { apiGetPublic } from "../../services/api";
import { supabase } from "../../services/supabase";
import { resolvePhotoImages } from "../../lib/photoscroll/photoUrl";
import "./PhotoScrollPublicProfile.css";

const PROFILE_FIELDS = [
  "id",
  "full_name",
  "username",
  "bio",
  "avatar_path",
  "is_verified",
  "city",
  "region",
].join(", ");

const POSTS_PAGE_LIMIT = 24;

const RELATION_MISSING_CODES = new Set([
  "42P01",
  "PGRST200",
  "PGRST204",
  "PGRST205",
  "42703",
]);

function isMigrationMissing(error) {
  if (!error) return false;

  if (RELATION_MISSING_CODES.has(error.code)) return true;

  const message = String(error.message || "");

  return (
    message.includes("does not exist") ||
    message.includes("schema cache") ||
    message.includes("Could not find the table") ||
    message.includes("column")
  );
}

function normaliseUsernameParam(raw) {
  return decodeURIComponent(String(raw || ""))
    .replace(/^@+/, "")
    .trim()
    .toLowerCase();
}

/**
 * PhotoScrollPublicProfile — /u/:username
 *
 * Username-routed public profile for the PhotoScroll surface:
 *   - resolves the handle via GET /username/:username/check, then looks the
 *     profile row up in the profiles table with a case-insensitive username
 *     match (exact lower-case equality after fetch) and an equality-query
 *     fallback;
 *   - renders avatar, full name, @username, bio, location, follower and
 *     following counts with a real FollowButton, plus a share-profile action;
 *   - lists the user's public photo posts from GET /users/:userId/photoscroll
 *     as a grid of tiles linking to /photoscroll/:postId;
 *   - offers an own-profile edit link and renders loading, not-found, error,
 *     and migration-pending states.
 *
 * Privacy: no phone field is ever selected or rendered.
 *
 * Requirement refs: 1.6, 1.7, 15.1
 */
export default function PhotoScrollPublicProfile() {
  const { username: rawUsername } = useParams();
  const { user } = useAuth();
  const { t } = useLanguage();

  const username = normaliseUsernameParam(rawUsername);

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(null);
  const [migrationPending, setMigrationPending] = useState(false);

  const [followersCount, setFollowersCount] = useState(0);
  const [followingCount, setFollowingCount] = useState(0);

  const [posts, setPosts] = useState([]);
  const [postsLoading, setPostsLoading] = useState(false);
  const [postsPending, setPostsPending] = useState(false);
  const [postsError, setPostsError] = useState(null);

  const [shared, setShared] = useState(false);

  const profileSeqRef = useRef(0);
  const postsSeqRef = useRef(0);

  // ── Profile resolution ────────────────────────────────────────────────────
  useEffect(() => {
    if (!username) {
      setNotFound(true);
      setLoading(false);
      return undefined;
    }

    const requestSeq = ++profileSeqRef.current;

    async function resolveProfile() {
      setLoading(true);
      setNotFound(false);
      setError(null);
      setMigrationPending(false);
      setProfile(null);

      try {
        // Availability check first: confirms the handle shape and whether it
        // is claimed at all without touching profile rows directly.
        try {
          await apiGetPublic(`/username/${encodeURIComponent(username)}/check`);
        } catch {
          // Availability reads are best-effort; the profiles lookup below is
          // the source of truth for the rendered profile.
        }

        let row = null;
        let lookupError = null;

        // Case-insensitive username match with exact lower-case verification.
        try {
          const { data, error } = await supabase
            .from("profiles")
            .select(PROFILE_FIELDS)
            .ilike("username", username)
            .limit(5);

          lookupError = error || null;

          if (!error && Array.isArray(data)) {
            row =
              data.find(
                (entry) =>
                  String(entry?.username || "").toLowerCase() === username
              ) || null;
          }
        } catch (err) {
          lookupError = err;
        }

        // Profiles-table fallback: an exact equality query for the handle.
        if (!row && !(lookupError && isMigrationMissing(lookupError))) {
          try {
            const { data, error } = await supabase
              .from("profiles")
              .select(PROFILE_FIELDS)
              .eq("username", username)
              .limit(1)
              .maybeSingle();

            if (!error && data) row = data;
          } catch {
            // Fall through to the resolution outcome below.
          }
        }

        if (requestSeq !== profileSeqRef.current) return;

        if (lookupError && isMigrationMissing(lookupError)) {
          setMigrationPending(true);
          return;
        }

        if (lookupError) throw lookupError;

        if (!row) {
          setNotFound(true);
          return;
        }

        setProfile(row);
      } catch (err) {
        if (requestSeq !== profileSeqRef.current) return;

        const message = String(err?.message || "");

        if (/migration/i.test(message)) {
          setMigrationPending(true);
          return;
        }

        setError(message || "Failed to load this profile.");
      } finally {
        if (requestSeq === profileSeqRef.current) {
          setLoading(false);
        }
      }
    }

    resolveProfile();

    return undefined;
  }, [username]);

  // ── Follow counts ─────────────────────────────────────────────────────────
  const loadCounts = useCallback(async (profileId) => {
    if (!profileId) return;

    try {
      const [followersResult, followingResult] = await Promise.all([
        supabase
          .from("follows")
          .select("id", { count: "exact", head: true })
          .eq("followed_id", profileId),
        supabase
          .from("follows")
          .select("id", { count: "exact", head: true })
          .eq("follower_id", profileId),
      ]);

      if (!followersResult.error) {
        setFollowersCount(followersResult.count || 0);
      }

      if (!followingResult.error) {
        setFollowingCount(followingResult.count || 0);
      }
    } catch {
      // Counts stay at their previous values when the table is unavailable.
    }
  }, []);

  useEffect(() => {
    if (!profile?.id) return undefined;

    setFollowersCount(0);
    setFollowingCount(0);

    loadCounts(profile.id);

    return undefined;
  }, [profile?.id, loadCounts]);

  // ── Photo post grid ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!profile?.id) return undefined;

    const requestSeq = ++postsSeqRef.current;

    async function loadPosts() {
      setPostsLoading(true);
      setPostsError(null);
      setPostsPending(false);
      setPosts([]);

      try {
        const query = new URLSearchParams({
          limit: String(POSTS_PAGE_LIMIT),
        });

        const result = await apiGetPublic(
          `/users/${encodeURIComponent(profile.id)}/photoscroll?${query.toString()}`
        );

        if (requestSeq !== postsSeqRef.current) return;

        setPosts(Array.isArray(result?.data) ? result.data : []);
        setPostsPending(Boolean(result?.migrationPending));
      } catch (err) {
        if (requestSeq !== postsSeqRef.current) return;

        setPostsError(err?.message || "Failed to load this member's photos.");
      } finally {
        if (requestSeq === postsSeqRef.current) {
          setPostsLoading(false);
        }
      }
    }

    loadPosts();

    return undefined;
  }, [profile?.id]);

  async function handleShare() {
    const url = `${window.location.origin}/u/${encodeURIComponent(username)}`;

    try {
      if (navigator.share) {
        await navigator.share({ title: t("publicProfile"), url });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
      }
    } catch {
      // Share cancellation is not an error state.
    }

    setShared(true);
    window.setTimeout(() => setShared(false), 1800);
  }

  const isOwnProfile = Boolean(user?.id && profile && user.id === profile.id);

  return (
    <main className="photo-profile-page">
      {loading && (
        <div className="photo-profile-state" role="status">
          <Loader2 size={26} className="spin" aria-hidden="true" />
          <p>…</p>
        </div>
      )}

      {!loading && migrationPending && (
        <MigrationPendingState context="Username profiles" />
      )}

      {!loading && !migrationPending && notFound && (
        <div className="photo-profile-state em-empty-state" role="alert">
          <UserRound size={30} aria-hidden="true" />
          <h2>{t("profileNotFound")}</h2>
          <p>@{username}</p>
          <Link to="/photoscroll" className="em-button em-button-secondary">
            {t("photoScroll")}
          </Link>
        </div>
      )}

      {!loading && !migrationPending && !notFound && error && (
        <div className="photo-profile-state em-empty-state" role="alert">
          <UserRound size={30} aria-hidden="true" />
          <h2>{t("profileNotFound")}</h2>
          <p>{error}</p>
        </div>
      )}

      {!loading && !migrationPending && !notFound && !error && profile && (
        <>
          <header className="photo-profile-header">
            <ProfileAvatar
              name={profile.full_name || profile.username}
              avatarPath={profile.avatar_path}
              className="photo-profile-avatar"
            />

            <div className="photo-profile-identity">
              <h1>{profile.full_name || profile.username}</h1>

              <p className="photo-profile-username">@{profile.username}</p>

              {profile.bio && <p className="photo-profile-bio">{profile.bio}</p>}

              {(profile.city || profile.region) && (
                <p className="photo-profile-location">
                  {[profile.city, profile.region].filter(Boolean).join(", ")}
                </p>
              )}

              <div className="photo-profile-counts">
                <span aria-label={t("followers")}>
                  <strong>{followersCount.toLocaleString()}</strong>{" "}
                  {t("follows")}
                </span>
                <span>
                  <strong>{followingCount.toLocaleString()}</strong>{" "}
                  {t("following")}
                </span>
                <span>
                  <strong>{posts.length.toLocaleString()}</strong> {t("posts")}
                </span>
              </div>
            </div>

            <div className="photo-profile-actions">
              {!isOwnProfile && (
                <FollowButton
                  followedId={profile.id}
                  onChange={(willFollow) =>
                    setFollowersCount((current) =>
                      Math.max(0, current + (willFollow ? 1 : -1))
                    )
                  }
                />
              )}

              <button
                type="button"
                className="photo-profile-share"
                onClick={handleShare}
                aria-label={t("shareProfile")}
              >
                <Share2 size={16} aria-hidden="true" />
                {shared ? "✓" : t("shareProfile")}
              </button>

              {isOwnProfile && (
                <Link
                  to="/profile"
                  className="photo-profile-edit"
                  aria-label={t("editProfile")}
                >
                  <UserRound size={16} aria-hidden="true" />
                  {t("editProfile")}
                </Link>
              )}
            </div>
          </header>

          <section className="photo-profile-posts" aria-label={t("myPhotos")}>
            <h2>
              <Camera size={16} aria-hidden="true" />
              {t("myPhotos")}
            </h2>

            {postsPending && (
              <MigrationPendingState context="This member's photo posts" />
            )}

            {!postsPending && postsLoading && (
              <div className="photo-profile-state" role="status">
                <Loader2 size={22} className="spin" aria-hidden="true" />
                <p>…</p>
              </div>
            )}

            {!postsPending && !postsLoading && postsError && (
              <div className="photo-profile-state em-empty-state" role="alert">
                <ImageOff size={24} aria-hidden="true" />
                <p>{postsError}</p>
              </div>
            )}

            {!postsPending &&
              !postsLoading &&
              !postsError &&
              posts.length === 0 && (
                <div className="photo-profile-state em-empty-state">
                  <ImageOff size={24} aria-hidden="true" />
                  <p>{t("noPostsYet")}</p>
                </div>
              )}

            {posts.length > 0 && (
              <ul className="photo-profile-grid">
                {posts.map((post) => {
                  const image = resolvePhotoImages(post?.images)[0];

                  return (
                    <li key={post.id}>
                      <Link
                        to={`/photoscroll/${encodeURIComponent(post.id)}`}
                        className="photo-profile-tile"
                        aria-label={`${t("photoScroll")} — ${
                          String(post?.caption || post.id).slice(0, 60) || post.id
                        }`}
                      >
                        {image ? (
                          <img
                            src={image.thumbUrl || image.url}
                            alt={String(post?.caption || "").slice(0, 120)}
                            loading="lazy"
                          />
                        ) : (
                          <span className="photo-profile-tile-fallback">
                            <ImageOff size={22} aria-hidden="true" />
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
    </main>
  );
}
