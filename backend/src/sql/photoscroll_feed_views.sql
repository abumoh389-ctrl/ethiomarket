-- =============================================================================
-- PhotoScroll feed views  (REFERENCE ONLY — never executed by the application)
--
-- These views are supplied as the canonical SQL definition for the two
-- PhotoScroll listing surfaces. They depend on migration 007_photo_posts.sql
-- (photo_posts, photo_post_images) and migration 008_photo_interactions.sql
-- (saves). Execute only after explicit migration approval, together with the
-- migration set; nothing in backend/src reads these views — the Express
-- controllers query the base tables directly so anonymous reads can degrade
-- gracefully while migrations are pending.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- v_photoscroll_latest
-- Public approved photo posts with author identity and carousel image paths,
-- ordered newest-first for keyset pagination on (published_at, id).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_photoscroll_latest AS
SELECT
    p.id,
    p.author_id,
    p.caption,
    p.category,
    p.visibility,
    p.moderation_status,
    p.like_count,
    p.comment_count,
    p.save_count,
    p.share_count,
    p.repost_count,
    p.view_count,
    p.downloads_enabled,
    p.location_text,
    p.published_at,
    p.created_at,
    p.updated_at,
    pr.id            AS author_id,
    pr.full_name     AS author_full_name,
    pr.avatar_path   AS author_avatar_path,
    pr.username      AS author_username,
    COALESCE(
        (
            SELECT json_agg(
                json_build_object(
                    'id',            i.id,
                    'storage_path',  i.storage_path,
                    'display_order', i.display_order,
                    'width',         i.width,
                    'height',        i.height,
                    'mime_type',     i.mime_type
                )
                ORDER BY i.display_order ASC
            )
            FROM photo_post_images i
            WHERE i.post_id = p.id
        ),
        '[]'::json
    )                AS images
FROM photo_posts p
JOIN profiles pr ON pr.id = p.author_id
WHERE p.visibility = 'public'
  AND p.moderation_status = 'approved';

-- -----------------------------------------------------------------------------
-- v_photoscroll_popular
-- Public approved photo posts published within the last 7 days, ordered by a
-- weighted engagement expression: like_count + 2 * comment_count + 3 * save_count.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW v_photoscroll_popular AS
SELECT
    p.id,
    p.author_id,
    p.caption,
    p.category,
    p.published_at,
    p.like_count,
    p.comment_count,
    p.save_count,
    p.share_count,
    p.repost_count,
    p.view_count,
    p.location_text,
    (p.like_count + 2 * p.comment_count + 3 * p.save_count)
        AS engagement_score,
    pr.full_name     AS author_full_name,
    pr.avatar_path   AS author_avatar_path,
    pr.username      AS author_username
FROM photo_posts p
JOIN profiles pr ON pr.id = p.author_id
WHERE p.visibility = 'public'
  AND p.moderation_status = 'approved'
  AND p.published_at >= now() - interval '7 days'
ORDER BY (p.like_count + 2 * p.comment_count + 3 * p.save_count) DESC,
         p.published_at DESC;

-- RLS note: both views inherit the row-level security of the base tables
-- (photo_posts public-read policy exposes only public approved posts), so no
-- additional view policies are required.
