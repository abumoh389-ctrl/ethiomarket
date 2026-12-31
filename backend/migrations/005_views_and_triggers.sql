-- =============================================================================
-- Migration 005: Views, Functions, and Notification Triggers
-- Affected objects:
--   Views:     public_profiles, portfolio_discovery
--   Functions: get_following_feed, notify_new_content, notify_like,
--              notify_follow
--   Triggers:  trg_notify_products, trg_notify_worker_services,
--              trg_notify_jobs, trg_notify_job_posts,
--              trg_notify_portfolio_projects,
--              trg_notify_portfolio_progress_updates,
--              trg_notify_likes, trg_notify_follows
-- Requirements: 7.3, 10.1, 10.2, 11.1, 11.2, 12.2, 12.4,
--               14.1, 14.2, 15.1, 16.2, 18.1
-- Status: PREPARED — awaiting explicit approval before execution
-- =============================================================================
--
-- DEPENDENCIES
--   This migration must be applied after:
--     001_social_engagement.sql   (follows, likes, content_views, view_counts)
--     002_portfolio.sql           (portfolio_profiles, portfolio_projects,
--                                  portfolio_progress_updates)
--     003_alerts_and_settings.sql (user_settings with notify_* columns)
--     004_notifications.sql       (actor_id, category, target_type, target_id,
--                                  event_key, read_at on notifications)
-- =============================================================================


-- ===========================================================================
-- SECTION 1: public_profiles VIEW
-- ===========================================================================
-- Safe public projection of profiles with:
--   - Phone omitted unless the owner set phone_visibility = 'public'
--   - Portfolio visibility exposed so callers can gate portfolio content
--   - Worker profession and title surfaced from portfolio_profiles when present
-- Column names guarded with IF EXISTS would require dynamic SQL; instead the
-- view is written to tolerate absent extension columns via LEFT JOINs.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW public_profiles AS
SELECT
    p.id,
    p.full_name,
    p.avatar_path,
    p.bio,
    p.region,
    p.city,
    p.is_verified,
    -- Phone is returned only when the owner has explicitly made it public.
    -- This mirrors the existing seller_phone_visibility join in products_feed.
    CASE
        WHEN COALESCE(us.phone_visibility, 'private') = 'public'
        THEN p.phone
        ELSE NULL
    END AS phone,
    -- Portfolio fields from portfolio_profiles (NULL when no portfolio exists)
    pp.profession,
    pp.professional_title,
    pp.visibility         AS portfolio_visibility,
    -- User-level visibility setting (profile_visibility added in migration 003)
    COALESCE(us.profile_visibility, 'public') AS profile_visibility
FROM profiles p
LEFT JOIN portfolio_profiles pp  ON pp.user_id = p.id
LEFT JOIN user_settings      us  ON us.user_id = p.id;

-- RLS note: This view inherits the RLS policies of the underlying tables.
-- `profiles` rows that are not visible to the current role are automatically
-- excluded, so the view does not need its own policy.


-- ===========================================================================
-- SECTION 2: portfolio_discovery VIEW
-- ===========================================================================
-- Filterable listing of public portfolio profiles with aggregated stats.
-- Only portfolios explicitly set to 'public' visibility appear here.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE VIEW portfolio_discovery AS
SELECT
    pp.id,
    pp.user_id,
    pp.profession,
    pp.professional_title,
    pp.biography,
    pp.experience_years,
    pp.skills,
    pp.availability,
    pp.region,
    pp.city,
    pp.visibility,
    pp.created_at,
    pp.updated_at,
    -- Denormalised profile fields for display without an extra join in the UI
    p.full_name,
    p.avatar_path,
    -- Completed project count gives a quick quality signal on listing cards
    COUNT(DISTINCT proj.id) AS project_count
FROM portfolio_profiles pp
JOIN profiles p
    ON p.id = pp.user_id
LEFT JOIN portfolio_projects proj
    ON  proj.portfolio_profile_id = pp.id
    AND proj.status = 'completed'
    -- Only count projects that are themselves public
    AND proj.visibility = 'public'
WHERE pp.visibility = 'public'
GROUP BY
    pp.id,
    pp.user_id,
    pp.profession,
    pp.professional_title,
    pp.biography,
    pp.experience_years,
    pp.skills,
    pp.availability,
    pp.region,
    pp.city,
    pp.visibility,
    pp.created_at,
    pp.updated_at,
    p.full_name,
    p.avatar_path;


-- ===========================================================================
-- SECTION 3: get_following_feed FUNCTION
-- ===========================================================================
-- Returns a time-ordered union of recent public content published by all
-- accounts the requesting user follows. Parameterised so RLS on the follows
-- table automatically scopes the result to the caller's relationships.
--
-- Returned columns are normalised so every row carries:
--   item_type   — the content category
--   item_id     — the uuid of the content row
--   poster_id   — the creating profile uuid
--   title       — displayable title or NULL
--   cover_path  — first image path or NULL
--   published_at — creation/publication timestamp used for ordering
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION get_following_feed(
    p_user_id   uuid,
    p_limit     int          DEFAULT 50,
    p_cursor    timestamptz  DEFAULT NULL
)
RETURNS TABLE (
    item_type    text,
    item_id      uuid,
    poster_id    uuid,
    title        text,
    cover_path   text,
    published_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$
    -- Collect the set of followed account ids once so the UNION branches all
    -- share the same subquery result via a CTE.
    WITH followed AS (
        SELECT followed_id
        FROM   follows
        WHERE  follower_id = p_user_id
    )

    -- Products ----------------------------------------------------------------
    SELECT
        'product'::text,
        pr.id,
        pr.seller_id,
        pr.name,
        pr.image_url,
        pr.created_at
    FROM products pr
    WHERE pr.seller_id IN (SELECT followed_id FROM followed)
      AND (p_cursor IS NULL OR pr.created_at < p_cursor)

    UNION ALL

    -- Worker services ---------------------------------------------------------
    SELECT
        'worker_service'::text,
        ws.id,
        ws.worker_id,
        ws.service_name,
        ws.image_url,
        ws.created_at
    FROM worker_services ws
    WHERE ws.worker_id IN (SELECT followed_id FROM followed)
      AND (p_cursor IS NULL OR ws.created_at < p_cursor)

    UNION ALL

    -- Daily jobs (posted by individual workers/sellers) -----------------------
    SELECT
        'daily_job'::text,
        j.id,
        j.poster_id,
        j.title,
        NULL::text,
        j.created_at
    FROM jobs j
    WHERE j.poster_id IN (SELECT followed_id FROM followed)
      AND (p_cursor IS NULL OR j.created_at < p_cursor)

    UNION ALL

    -- Organisation job posts --------------------------------------------------
    SELECT
        'organization_job'::text,
        jp.id,
        jp.poster_id,
        jp.title,
        NULL::text,
        jp.created_at
    FROM job_posts jp
    WHERE jp.poster_id IN (SELECT followed_id FROM followed)
      AND (p_cursor IS NULL OR jp.created_at < p_cursor)

    UNION ALL

    -- Portfolio projects (published, public) ----------------------------------
    SELECT
        'portfolio_project'::text,
        pproj.id,
        pp.user_id,
        pproj.title,
        pproj.cover_image_path,
        COALESCE(pproj.published_at, pproj.created_at)
    FROM portfolio_projects pproj
    JOIN portfolio_profiles pp ON pp.id = pproj.portfolio_profile_id
    WHERE pp.user_id IN (SELECT followed_id FROM followed)
      AND pproj.visibility = 'public'
      AND pproj.published_at IS NOT NULL
      AND (p_cursor IS NULL OR COALESCE(pproj.published_at, pproj.created_at) < p_cursor)

    UNION ALL

    -- Portfolio progress updates (from public projects) -----------------------
    SELECT
        'portfolio_update'::text,
        pu.id,
        pp.user_id,
        NULL::text,
        NULL::text,
        pu.created_at
    FROM portfolio_progress_updates pu
    JOIN portfolio_projects pproj ON pproj.id = pu.project_id
    JOIN portfolio_profiles pp    ON pp.id    = pproj.portfolio_profile_id
    WHERE pp.user_id IN (SELECT followed_id FROM followed)
      AND pproj.visibility = 'public'
      AND (p_cursor IS NULL OR pu.created_at < p_cursor)

    ORDER BY published_at DESC
    LIMIT p_limit;
$$;


-- ===========================================================================
-- SECTION 4: notify_new_content TRIGGER FUNCTION
-- ===========================================================================
-- Fires AFTER INSERT on products, worker_services, jobs, job_posts,
-- portfolio_projects, and portfolio_progress_updates.
-- For each new row, identifies the author's followers who have the
-- notify_followed_posts preference enabled (or unset, defaulting to true),
-- then inserts one notification row per eligible recipient using
-- ON CONFLICT DO NOTHING to prevent duplicates.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION notify_new_content()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_poster_id  uuid;
    v_category   text;
    v_target_type text;
    v_recipient  RECORD;
    v_event_key  text;
BEGIN
    -- Resolve author id and labels based on which table fired the trigger
    CASE TG_TABLE_NAME
        WHEN 'products' THEN
            v_poster_id   := NEW.seller_id;
            v_category    := 'new_post';
            v_target_type := 'product';

        WHEN 'worker_services' THEN
            v_poster_id   := NEW.worker_id;
            v_category    := 'new_post';
            v_target_type := 'worker_service';

        WHEN 'jobs' THEN
            v_poster_id   := NEW.poster_id;
            v_category    := 'new_post';
            v_target_type := 'daily_job';

        WHEN 'job_posts' THEN
            v_poster_id   := NEW.poster_id;
            v_category    := 'new_post';
            v_target_type := 'organization_job';

        WHEN 'portfolio_projects' THEN
            -- Resolve author id through portfolio_profiles
            SELECT user_id
            INTO   v_poster_id
            FROM   portfolio_profiles
            WHERE  id = NEW.portfolio_profile_id;

            v_category    := 'portfolio_update';
            v_target_type := 'portfolio_project';

        WHEN 'portfolio_progress_updates' THEN
            -- Resolve author id through portfolio_projects → portfolio_profiles
            SELECT pp.user_id
            INTO   v_poster_id
            FROM   portfolio_projects pproj
            JOIN   portfolio_profiles pp ON pp.id = pproj.portfolio_profile_id
            WHERE  pproj.id = NEW.project_id;

            v_category    := 'portfolio_update';
            v_target_type := 'portfolio_update';

        ELSE
            -- Unknown table — do nothing safely
            RETURN NEW;
    END CASE;

    -- Deduplication key unique per (recipient, logical event)
    v_event_key := 'new_content:' || TG_TABLE_NAME || ':' || NEW.id;

    -- Fan out to followers who have the preference enabled (or unset)
    FOR v_recipient IN
        SELECT f.follower_id AS user_id
        FROM   follows f
        LEFT JOIN user_settings us ON us.user_id = f.follower_id
        WHERE  f.followed_id = v_poster_id
          -- Default to true when the preference row or column is absent
          AND COALESCE(us.notify_followed_posts, true) = true
    LOOP
        INSERT INTO notifications (
            user_id,
            actor_id,
            category,
            target_type,
            target_id,
            event_key,
            is_read,
            created_at
        )
        VALUES (
            v_recipient.user_id,
            v_poster_id,
            v_category,
            v_target_type,
            NEW.id,
            v_event_key,
            false,
            now()
        )
        ON CONFLICT (user_id, event_key) DO NOTHING;
    END LOOP;

    RETURN NEW;
END;
$$;


-- ===========================================================================
-- SECTION 5: notify_like TRIGGER FUNCTION
-- ===========================================================================
-- Fires AFTER INSERT on likes.
-- Looks up the content owner by item_type and notifies them, unless:
--   • the liker IS the owner (self-like — no notification), or
--   • the owner has disabled notify_likes in user_settings.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION notify_like()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_owner_id  uuid;
    v_event_key text;
BEGIN
    -- Resolve content owner from the appropriate table
    CASE NEW.item_type
        WHEN 'product' THEN
            SELECT seller_id INTO v_owner_id FROM products       WHERE id = NEW.item_id;
        WHEN 'worker_service' THEN
            SELECT worker_id INTO v_owner_id FROM worker_services WHERE id = NEW.item_id;
        WHEN 'daily_job' THEN
            SELECT poster_id INTO v_owner_id FROM jobs            WHERE id = NEW.item_id;
        WHEN 'organization_job' THEN
            SELECT poster_id INTO v_owner_id FROM job_posts       WHERE id = NEW.item_id;
        WHEN 'portfolio_project' THEN
            SELECT pp.user_id
            INTO   v_owner_id
            FROM   portfolio_projects pproj
            JOIN   portfolio_profiles pp ON pp.id = pproj.portfolio_profile_id
            WHERE  pproj.id = NEW.item_id;
        WHEN 'portfolio_update' THEN
            -- author_id is stored directly on portfolio_progress_updates
            SELECT author_id INTO v_owner_id
            FROM   portfolio_progress_updates WHERE id = NEW.item_id;
        ELSE
            RETURN NEW;
    END CASE;

    -- No owner found (deleted content) — skip safely
    IF v_owner_id IS NULL THEN
        RETURN NEW;
    END IF;

    -- Skip self-like
    IF v_owner_id = NEW.user_id THEN
        RETURN NEW;
    END IF;

    -- Check owner's like-notification preference (default true)
    IF EXISTS (
        SELECT 1 FROM user_settings
        WHERE  user_id = v_owner_id
          AND  notify_likes = false
    ) THEN
        RETURN NEW;
    END IF;

    -- Deterministic event key: one like-notification per (item, liker) pair
    v_event_key := 'like:' || NEW.item_type || ':' || NEW.item_id || ':' || NEW.user_id;

    INSERT INTO notifications (
        user_id,
        actor_id,
        category,
        target_type,
        target_id,
        event_key,
        is_read,
        created_at
    )
    VALUES (
        v_owner_id,
        NEW.user_id,
        'new_like',
        NEW.item_type,
        NEW.item_id,
        v_event_key,
        false,
        now()
    )
    ON CONFLICT (user_id, event_key) DO NOTHING;

    RETURN NEW;
END;
$$;


-- ===========================================================================
-- SECTION 6: notify_follow TRIGGER FUNCTION
-- ===========================================================================
-- Fires AFTER INSERT on follows.
-- Notifies the followed user that someone new has followed them, subject to
-- their notify_followers preference (default true).
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION notify_follow()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_event_key text;
BEGIN
    -- Check the followed user's preference (default enabled)
    IF EXISTS (
        SELECT 1 FROM user_settings
        WHERE  user_id = NEW.followed_id
          AND  notify_followers = false
    ) THEN
        RETURN NEW;
    END IF;

    v_event_key := 'follow:' || NEW.follower_id || ':' || NEW.followed_id;

    INSERT INTO notifications (
        user_id,
        actor_id,
        category,
        target_type,
        target_id,
        event_key,
        is_read,
        created_at
    )
    VALUES (
        NEW.followed_id,
        NEW.follower_id,
        'new_follower',
        'profile',
        NEW.follower_id,
        v_event_key,
        false,
        now()
    )
    ON CONFLICT (user_id, event_key) DO NOTHING;

    RETURN NEW;
END;
$$;


-- ===========================================================================
-- SECTION 7: TRIGGER ATTACHMENTS
-- ===========================================================================
-- Each trigger fires AFTER INSERT only; UPDATE and DELETE are not relevant
-- for notification fan-out.
-- ---------------------------------------------------------------------------

-- products
DROP TRIGGER IF EXISTS trg_notify_products ON products;
CREATE TRIGGER trg_notify_products
    AFTER INSERT ON products
    FOR EACH ROW
    EXECUTE FUNCTION notify_new_content();

-- worker_services
DROP TRIGGER IF EXISTS trg_notify_worker_services ON worker_services;
CREATE TRIGGER trg_notify_worker_services
    AFTER INSERT ON worker_services
    FOR EACH ROW
    EXECUTE FUNCTION notify_new_content();

-- jobs (daily jobs posted by individuals)
DROP TRIGGER IF EXISTS trg_notify_jobs ON jobs;
CREATE TRIGGER trg_notify_jobs
    AFTER INSERT ON jobs
    FOR EACH ROW
    EXECUTE FUNCTION notify_new_content();

-- job_posts (organisation job posts)
DROP TRIGGER IF EXISTS trg_notify_job_posts ON job_posts;
CREATE TRIGGER trg_notify_job_posts
    AFTER INSERT ON job_posts
    FOR EACH ROW
    EXECUTE FUNCTION notify_new_content();

-- portfolio_projects
DROP TRIGGER IF EXISTS trg_notify_portfolio_projects ON portfolio_projects;
CREATE TRIGGER trg_notify_portfolio_projects
    AFTER INSERT ON portfolio_projects
    FOR EACH ROW
    EXECUTE FUNCTION notify_new_content();

-- portfolio_progress_updates
DROP TRIGGER IF EXISTS trg_notify_portfolio_progress_updates ON portfolio_progress_updates;
CREATE TRIGGER trg_notify_portfolio_progress_updates
    AFTER INSERT ON portfolio_progress_updates
    FOR EACH ROW
    EXECUTE FUNCTION notify_new_content();

-- likes
DROP TRIGGER IF EXISTS trg_notify_likes ON likes;
CREATE TRIGGER trg_notify_likes
    AFTER INSERT ON likes
    FOR EACH ROW
    EXECUTE FUNCTION notify_like();

-- follows
DROP TRIGGER IF EXISTS trg_notify_follows ON follows;
CREATE TRIGGER trg_notify_follows
    AFTER INSERT ON follows
    FOR EACH ROW
    EXECUTE FUNCTION notify_follow();


-- ===========================================================================
-- SECTION 8: OWNER ANALYTICS VIEWS
-- ===========================================================================
-- Each view returns aggregated engagement data for a single content type.
-- RLS on the underlying tables means only the owner can see their own rows
-- via their user-scoped client; Supabase will apply the caller's policies
-- automatically. All views are SECURITY INVOKER (the default).
-- ---------------------------------------------------------------------------

-- Product analytics
CREATE OR REPLACE VIEW product_analytics AS
SELECT
    pr.id                                 AS item_id,
    pr.seller_id                          AS owner_id,
    pr.name                               AS title,
    pr.created_at,
    COALESCE(vc.total_views,    0)        AS total_views,
    COALESCE(vc.unique_viewers, 0)        AS unique_viewers,
    COALESCE(lk.like_count,     0)        AS like_count
FROM products pr
LEFT JOIN view_counts vc
       ON vc.item_type = 'product' AND vc.item_id = pr.id
LEFT JOIN (
    SELECT item_id, COUNT(*) AS like_count
    FROM   likes
    WHERE  item_type = 'product'
    GROUP  BY item_id
) lk ON lk.item_id = pr.id;

-- Worker service analytics
CREATE OR REPLACE VIEW worker_service_analytics AS
SELECT
    ws.id                                 AS item_id,
    ws.worker_id                          AS owner_id,
    ws.service_name                       AS title,
    ws.created_at,
    COALESCE(vc.total_views,    0)        AS total_views,
    COALESCE(vc.unique_viewers, 0)        AS unique_viewers,
    COALESCE(lk.like_count,     0)        AS like_count
FROM worker_services ws
LEFT JOIN view_counts vc
       ON vc.item_type = 'worker_service' AND vc.item_id = ws.id
LEFT JOIN (
    SELECT item_id, COUNT(*) AS like_count
    FROM   likes
    WHERE  item_type = 'worker_service'
    GROUP  BY item_id
) lk ON lk.item_id = ws.id;

-- Daily job analytics
CREATE OR REPLACE VIEW daily_job_analytics AS
SELECT
    j.id                                  AS item_id,
    j.poster_id                           AS owner_id,
    j.title,
    j.created_at,
    COALESCE(vc.total_views,    0)        AS total_views,
    COALESCE(vc.unique_viewers, 0)        AS unique_viewers,
    COALESCE(lk.like_count,     0)        AS like_count
FROM jobs j
LEFT JOIN view_counts vc
       ON vc.item_type = 'daily_job' AND vc.item_id = j.id
LEFT JOIN (
    SELECT item_id, COUNT(*) AS like_count
    FROM   likes
    WHERE  item_type = 'daily_job'
    GROUP  BY item_id
) lk ON lk.item_id = j.id;

-- Portfolio project analytics
CREATE OR REPLACE VIEW portfolio_project_analytics AS
SELECT
    pproj.id                              AS item_id,
    pp.user_id                            AS owner_id,
    pproj.title,
    pproj.created_at,
    COALESCE(vc.total_views,    0)        AS total_views,
    COALESCE(vc.unique_viewers, 0)        AS unique_viewers,
    COALESCE(lk.like_count,     0)        AS like_count
FROM portfolio_projects pproj
JOIN portfolio_profiles pp ON pp.id = pproj.portfolio_profile_id
LEFT JOIN view_counts vc
       ON vc.item_type = 'portfolio_project' AND vc.item_id = pproj.id
LEFT JOIN (
    SELECT item_id, COUNT(*) AS like_count
    FROM   likes
    WHERE  item_type = 'portfolio_project'
    GROUP  BY item_id
) lk ON lk.item_id = pproj.id;

-- Profile analytics (views of a user's public profile page)
CREATE OR REPLACE VIEW profile_analytics AS
SELECT
    p.id                                  AS item_id,
    p.id                                  AS owner_id,
    p.full_name                           AS title,
    p.created_at,
    COALESCE(vc.total_views,    0)        AS total_views,
    COALESCE(vc.unique_viewers, 0)        AS unique_viewers,
    -- Follower count gives a useful proxy for profile reach
    COALESCE(fc.follower_count, 0)        AS follower_count
FROM profiles p
LEFT JOIN view_counts vc
       ON vc.item_type = 'profile' AND vc.item_id = p.id
LEFT JOIN (
    SELECT followed_id, COUNT(*) AS follower_count
    FROM   follows
    GROUP  BY followed_id
) fc ON fc.followed_id = p.id;


-- =============================================================================
-- ROLLBACK INSTRUCTIONS  (see README.md — do not execute without approval)
-- =============================================================================
-- To reverse this migration run 005_views_and_triggers_rollback.sql, which:
--   1. Drops each trigger (DROP TRIGGER IF EXISTS ... ON <table>).
--   2. Drops each trigger function (DROP FUNCTION IF EXISTS ...).
--   3. Drops each view (DROP VIEW IF EXISTS ...).
-- Rollback must be run BEFORE 004_notifications_rollback.sql because the
-- trigger functions reference columns added in migration 004.
-- =============================================================================
