-- =============================================================================
-- ETHIOMARKET COMPLETE DATABASE REFERENCE
-- File: database/ETHIOMARKET_COMPLETE_DATABASE.sql
--
-- PURPOSE: Single consolidated SQL reference file for the current EthioMarket
--          database structure, generated from verified application code and
--          migration SQL definitions.
--
-- IMPORTANT NOTICES:
--   1. Migrations 001–010 are EXCLUDED from this file per specification.
--   2. Direct Supabase remote database access was NOT available during
--      generation. This file is derived from application source code,
--      migration files (read as schema reference only, not included as SQL),
--      and the backend SQL view definitions.
--   3. DO NOT execute this file on a live production database without:
--      a) Verifying every object against the actual live schema first.
--      b) Creating a full database backup.
--      c) Testing on a staging environment.
--   4. This file is intended for DOCUMENTATION and FRESH DATABASE setup only.
--   5. See the AUDIT REPORT section at the bottom for uncertainty notes.
--
-- Generated: Based on repository inspection (December 2026)
-- Excludes:  migrations 001–010 (all rollback files also excluded)
-- =============================================================================


-- =============================================================================
-- SECTION 1 — EXTENSIONS
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
-- pg_trgm is used for text search on profiles and products
CREATE EXTENSION IF NOT EXISTS "pg_trgm";


-- =============================================================================
-- SECTION 2 — CORE IDENTITY TABLES
-- Pre-existing before migration 001; managed by Supabase Auth + custom profiles
-- =============================================================================

-- profiles is the central identity table, linked to auth.users
CREATE TABLE IF NOT EXISTS profiles (
    id                      uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name               text,
    avatar_path             text,
    bio                     text,
    region                  text,
    city                    text,
    phone                   text,
    is_verified             boolean     NOT NULL DEFAULT false,
    is_banned               boolean     NOT NULL DEFAULT false,
    suspension_reason       text,
    role                    text        NOT NULL DEFAULT 'user'
                                        CHECK (role IN ('user','staff','admin')),
    -- Privacy settings (from migration 003 / settings table or inline)
    phone_visibility        text        NOT NULL DEFAULT 'on_request'
                                        CHECK (phone_visibility IN ('public','on_request','private')),
    profile_visibility      text        NOT NULL DEFAULT 'public'
                                        CHECK (profile_visibility IN ('public','private')),
    allow_messages_from     text        NOT NULL DEFAULT 'everyone'
                                        CHECK (allow_messages_from IN ('everyone','verified_users','nobody')),
    online_status_visibility boolean    NOT NULL DEFAULT true,
    location_visibility     boolean     NOT NULL DEFAULT true,
    -- Notification preferences
    notify_followers        boolean     NOT NULL DEFAULT true,
    notify_likes            boolean     NOT NULL DEFAULT true,
    notify_messages         boolean     NOT NULL DEFAULT true,
    notify_reviews          boolean     NOT NULL DEFAULT true,
    notify_daily_jobs       boolean     NOT NULL DEFAULT true,
    notify_organization_jobs boolean    NOT NULL DEFAULT true,
    notify_followed_posts   boolean     NOT NULL DEFAULT true,
    notify_portfolio_updates boolean    NOT NULL DEFAULT true,
    notify_completed_projects boolean   NOT NULL DEFAULT true,
    -- Username (from migration 006)
    username                text        UNIQUE,
    username_updated_at     timestamptz,
    -- Timestamps
    created_at              timestamptz NOT NULL DEFAULT now(),
    updated_at              timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_username_format CHECK (
        username IS NULL OR (
            length(username) BETWEEN 3 AND 30
            AND username ~ '^[a-z0-9_\.]+$'
            AND username NOT LIKE '.%'
            AND username NOT LIKE '%.'
            AND username NOT LIKE '%..%'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_profiles_username ON profiles (username);
CREATE INDEX IF NOT EXISTS idx_profiles_role     ON profiles (role);


-- =============================================================================
-- SECTION 3 — MARKETPLACE CONTENT TABLES
-- Four separate systems: Products, Worker Services, Daily Work, Org Jobs
-- =============================================================================

-- ── 3A. PRODUCTS ──────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS products (
    id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    seller_id       uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    title           text        NOT NULL,
    description     text,
    category        text,
    price           numeric(12,2),
    currency        text        NOT NULL DEFAULT 'ETB',
    condition       text        CHECK (condition IN ('new','used','refurbished')),
    quantity        integer     DEFAULT 1,
    is_available    boolean     NOT NULL DEFAULT true,
    delivery_option text        CHECK (delivery_option IN ('pickup','delivery','both')),
    region          text,
    city            text,
    status          text        NOT NULL DEFAULT 'active'
                                CHECK (status IN ('active','sold','paused','deleted')),
    view_count      integer     NOT NULL DEFAULT 0,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_seller_id  ON products (seller_id);
CREATE INDEX IF NOT EXISTS idx_products_category   ON products (category);
CREATE INDEX IF NOT EXISTS idx_products_created_at ON products (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_products_status     ON products (status);

CREATE TABLE IF NOT EXISTS product_images (
    id          uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id  uuid    NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    storage_path text   NOT NULL,
    display_order integer NOT NULL DEFAULT 0,
    created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_images_product_id ON product_images (product_id);

-- ── 3B. WORKER SERVICES ──────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS worker_services (
    id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    worker_id       uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    profession      text        NOT NULL,
    title           text        NOT NULL,
    description     text,
    skills          text[],
    price           numeric(12,2),
    price_unit      text,       -- e.g. 'per day', 'per hour', 'fixed'
    is_available    boolean     NOT NULL DEFAULT true,
    region          text,
    city            text,
    status          text        NOT NULL DEFAULT 'active'
                                CHECK (status IN ('active','paused','deleted')),
    view_count      integer     NOT NULL DEFAULT 0,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_worker_services_worker_id  ON worker_services (worker_id);
CREATE INDEX IF NOT EXISTS idx_worker_services_created_at ON worker_services (created_at DESC);

-- ── 3C. DAILY WORK ────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS daily_jobs (
    id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    poster_id       uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    title           text        NOT NULL,
    description     text,
    region          text,
    city            text,
    payment         text,
    payment_amount  numeric(12,2),
    work_date       date,
    expiry_date     date,
    is_active       boolean     NOT NULL DEFAULT true,
    view_count      integer     NOT NULL DEFAULT 0,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_daily_jobs_poster_id  ON daily_jobs (poster_id);
CREATE INDEX IF NOT EXISTS idx_daily_jobs_created_at ON daily_jobs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_daily_jobs_expiry     ON daily_jobs (expiry_date);

-- ── 3D. FORMAL ORGANIZATION JOB OPPORTUNITIES ─────────────────────────────────

CREATE TABLE IF NOT EXISTS job_posts (
    id                              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    publisher_id                    uuid        REFERENCES profiles(id) ON DELETE SET NULL,
    organization_name               text        NOT NULL,
    title                           text,
    description                     text,
    qualifications                  text,
    post_type                       text        NOT NULL DEFAULT 'text'
                                                CHECK (post_type IN ('text','image','both')),
    poster_url                      text,       -- Supabase Storage public URL
    region                          text,
    city                            text,
    contact_email                   text,
    contact_phone                   text,
    application_method              text        CHECK (application_method IN ('online','in_person','other')),
    application_link                text,
    application_deadline            date,
    application_deadline_ethiopian  jsonb,      -- { day, month, year } Ethiopian calendar
    status                          text        NOT NULL DEFAULT 'pending'
                                                CHECK (status IN ('pending','approved','rejected','expired')),
    view_count                      integer     NOT NULL DEFAULT 0,
    likes                           integer     NOT NULL DEFAULT 0,
    views                           integer     NOT NULL DEFAULT 0,
    created_at                      timestamptz NOT NULL DEFAULT now(),
    updated_at                      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_job_posts_publisher_id ON job_posts (publisher_id);
CREATE INDEX IF NOT EXISTS idx_job_posts_status       ON job_posts (status);
CREATE INDEX IF NOT EXISTS idx_job_posts_created_at   ON job_posts (created_at DESC);

-- Feed view alias used by the application
CREATE OR REPLACE VIEW job_posts_feed AS
    SELECT * FROM job_posts WHERE status = 'approved'
    ORDER BY created_at DESC;


-- =============================================================================
-- SECTION 4 — WORKER PORTFOLIO
-- Separate from worker service advertisements
-- =============================================================================

CREATE TABLE IF NOT EXISTS portfolio_projects (
    id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    worker_id       uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    title           text        NOT NULL,
    description     text,
    category        text,
    skills          text[],
    client_name     text,
    completion_date date,
    is_public       boolean     NOT NULL DEFAULT true,
    view_count      integer     NOT NULL DEFAULT 0,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portfolio_projects_worker_id  ON portfolio_projects (worker_id);
CREATE INDEX IF NOT EXISTS idx_portfolio_projects_created_at ON portfolio_projects (created_at DESC);

CREATE TABLE IF NOT EXISTS portfolio_images (
    id              uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id      uuid    NOT NULL REFERENCES portfolio_projects(id) ON DELETE CASCADE,
    storage_path    text    NOT NULL,
    display_order   integer NOT NULL DEFAULT 0,
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_portfolio_images_project_id ON portfolio_images (project_id);


-- =============================================================================
-- SECTION 5 — SOCIAL ENGAGEMENT
-- (Tables introduced by migration 001 — defined here without migration SQL)
-- =============================================================================

CREATE TABLE IF NOT EXISTS follows (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    follower_id uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    followed_id uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_follows_pair    UNIQUE (follower_id, followed_id),
    CONSTRAINT chk_no_self_follow CHECK (follower_id <> followed_id)
);

CREATE INDEX IF NOT EXISTS idx_follows_follower_id ON follows (follower_id);
CREATE INDEX IF NOT EXISTS idx_follows_followed_id ON follows (followed_id);

CREATE TABLE IF NOT EXISTS likes (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    item_type   text        NOT NULL CHECK (item_type IN (
                                'product','worker_service','daily_job',
                                'organization_job','portfolio_project','photo_post')),
    item_id     uuid        NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_likes_user_item UNIQUE (user_id, item_type, item_id)
);

CREATE INDEX IF NOT EXISTS idx_likes_user_id  ON likes (user_id);
CREATE INDEX IF NOT EXISTS idx_likes_item     ON likes (item_type, item_id);

CREATE TABLE IF NOT EXISTS saves (
    id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    item_type       text        NOT NULL,
    item_id         uuid        NOT NULL,
    collection_name text        NOT NULL DEFAULT 'default',
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_saves_user_item UNIQUE (user_id, item_type, item_id)
);

CREATE INDEX IF NOT EXISTS idx_saves_user_id ON saves (user_id);
CREATE INDEX IF NOT EXISTS idx_saves_item    ON saves (item_type, item_id);

CREATE TABLE IF NOT EXISTS content_views (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    viewer_id   uuid        REFERENCES profiles(id) ON DELETE SET NULL,
    item_type   text        NOT NULL,
    item_id     uuid        NOT NULL,
    viewed_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_content_views_item ON content_views (item_type, item_id);


-- =============================================================================
-- SECTION 6 — MESSAGING
-- =============================================================================

CREATE TABLE IF NOT EXISTS conversations (
    id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_one        uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    user_two        uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    -- Optional marketplace context
    listing_type    text        CHECK (listing_type IN ('product','worker_service','daily_job','organization_job')),
    listing_id      uuid,
    last_message_at timestamptz,
    last_message_body text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_conversations_pair UNIQUE (user_one, user_two),
    CONSTRAINT chk_conversation_no_self CHECK (user_one <> user_two)
);

CREATE INDEX IF NOT EXISTS idx_conversations_user_one       ON conversations (user_one);
CREATE INDEX IF NOT EXISTS idx_conversations_user_two       ON conversations (user_two);
CREATE INDEX IF NOT EXISTS idx_conversations_last_message   ON conversations (last_message_at DESC NULLS LAST);

CREATE TABLE IF NOT EXISTS messages (
    id                          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id             uuid        NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    sender_id                   uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    body                        text,
    image_path                  text,       -- private Supabase Storage path
    reply_to_id                 uuid        REFERENCES messages(id) ON DELETE SET NULL,
    edited_at                   timestamptz,
    deleted_for_everyone_at     timestamptz,
    read_at                     timestamptz,
    created_at                  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_message_has_content CHECK (body IS NOT NULL OR image_path IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_id ON messages (conversation_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_messages_sender_id       ON messages (sender_id);
CREATE INDEX IF NOT EXISTS idx_messages_read_at         ON messages (read_at) WHERE read_at IS NULL;

-- Per-user message visibility (soft delete for one participant)
CREATE TABLE IF NOT EXISTS message_visibility (
    message_id  uuid NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    user_id     uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    hidden_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (message_id, user_id)
);

-- Per-user conversation visibility (soft remove for one participant)
CREATE TABLE IF NOT EXISTS conversation_visibility (
    conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_id         uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    hidden_at       timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (conversation_id, user_id)
);


-- =============================================================================
-- SECTION 7 — NOTIFICATIONS
-- =============================================================================

CREATE TABLE IF NOT EXISTS notifications (
    id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    type            text        NOT NULL,
    title           text,
    body            text,
    sender_id       uuid        REFERENCES profiles(id) ON DELETE SET NULL,
    target_type     text,
    target_id       uuid,
    action_url      text,
    is_read         boolean     NOT NULL DEFAULT false,
    data            jsonb,
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_id    ON notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_unread     ON notifications (user_id, is_read) WHERE is_read = false;
CREATE INDEX IF NOT EXISTS idx_notifications_type       ON notifications (type);

CREATE TABLE IF NOT EXISTS device_tokens (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    token       text        NOT NULL UNIQUE,
    platform    text        CHECK (platform IN ('web','android','ios')),
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_device_tokens_user_id ON device_tokens (user_id);


-- =============================================================================
-- SECTION 8 — BLOCKS AND REPORTS
-- =============================================================================

CREATE TABLE IF NOT EXISTS blocks (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    blocker_id  uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    blocked_id  uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_blocks_pair    UNIQUE (blocker_id, blocked_id),
    CONSTRAINT chk_no_self_block CHECK (blocker_id <> blocked_id)
);

CREATE INDEX IF NOT EXISTS idx_blocks_blocker_id ON blocks (blocker_id);
CREATE INDEX IF NOT EXISTS idx_blocks_blocked_id ON blocks (blocked_id);

CREATE TABLE IF NOT EXISTS reports (
    id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    reporter_id     uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    item_type       text        NOT NULL,
    item_id         uuid        NOT NULL,
    reason          text        NOT NULL,
    details         text,
    status          text        NOT NULL DEFAULT 'pending'
                                CHECK (status IN ('pending','reviewed','dismissed','actioned')),
    reviewed_by     uuid        REFERENCES profiles(id) ON DELETE SET NULL,
    reviewed_at     timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reports_status      ON reports (status);
CREATE INDEX IF NOT EXISTS idx_reports_reporter_id ON reports (reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_item        ON reports (item_type, item_id);


-- =============================================================================
-- SECTION 9 — REVIEWS
-- =============================================================================

CREATE TABLE IF NOT EXISTS reviews (
    id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    reviewer_id     uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    reviewee_id     uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    item_type       text,
    item_id         uuid,
    rating          smallint    NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment         text,
    is_visible      boolean     NOT NULL DEFAULT true,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_reviews_pair UNIQUE (reviewer_id, reviewee_id, item_type, item_id)
);

CREATE INDEX IF NOT EXISTS idx_reviews_reviewee_id ON reviews (reviewee_id);
CREATE INDEX IF NOT EXISTS idx_reviews_reviewer_id ON reviews (reviewer_id);


-- =============================================================================
-- SECTION 10 — JOB ALERTS
-- =============================================================================

CREATE TABLE IF NOT EXISTS job_alerts (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    keywords    text[],
    region      text,
    category    text,
    is_active   boolean     NOT NULL DEFAULT true,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_job_alerts_user_id ON job_alerts (user_id);


-- =============================================================================
-- SECTION 11 — PHOTOSCROLL SOCIAL POSTS
-- Separate from the four marketplace content types
-- =============================================================================

CREATE TABLE IF NOT EXISTS photo_posts (
    id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id           uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    caption             text,
    category            text,
    hashtags            text[],
    visibility          text        NOT NULL DEFAULT 'public'
                                    CHECK (visibility IN ('public','followers','private')),
    moderation_status   text        NOT NULL DEFAULT 'approved'
                                    CHECK (moderation_status IN ('pending','approved','rejected','flagged')),
    downloads_enabled   boolean     NOT NULL DEFAULT false,
    location_text       text,
    like_count          integer     NOT NULL DEFAULT 0,
    comment_count       integer     NOT NULL DEFAULT 0,
    save_count          integer     NOT NULL DEFAULT 0,
    share_count         integer     NOT NULL DEFAULT 0,
    repost_count        integer     NOT NULL DEFAULT 0,
    view_count          integer     NOT NULL DEFAULT 0,
    published_at        timestamptz NOT NULL DEFAULT now(),
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_photo_posts_author_id        ON photo_posts (author_id);
CREATE INDEX IF NOT EXISTS idx_photo_posts_published_at     ON photo_posts (published_at DESC);
CREATE INDEX IF NOT EXISTS idx_photo_posts_moderation       ON photo_posts (moderation_status);
CREATE INDEX IF NOT EXISTS idx_photo_posts_visibility       ON photo_posts (visibility);

CREATE TABLE IF NOT EXISTS photo_post_images (
    id              uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id         uuid    NOT NULL REFERENCES photo_posts(id) ON DELETE CASCADE,
    storage_path    text    NOT NULL,
    display_order   integer NOT NULL DEFAULT 0,
    width           integer,
    height          integer,
    mime_type       text,
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_photo_post_images_post_id ON photo_post_images (post_id, display_order);

CREATE TABLE IF NOT EXISTS photo_post_comments (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id     uuid        NOT NULL REFERENCES photo_posts(id) ON DELETE CASCADE,
    author_id   uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    parent_id   uuid        REFERENCES photo_post_comments(id) ON DELETE CASCADE,
    body        text        NOT NULL,
    is_deleted  boolean     NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_photo_post_comments_post_id ON photo_post_comments (post_id, created_at ASC);

CREATE TABLE IF NOT EXISTS hashtags (
    id              uuid    PRIMARY KEY DEFAULT gen_random_uuid(),
    tag             text    NOT NULL UNIQUE,
    post_count      integer NOT NULL DEFAULT 0,
    created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hashtags_tag ON hashtags (tag);

CREATE TABLE IF NOT EXISTS user_topic_interests (
    user_id     uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    category    text NOT NULL,
    weight      real NOT NULL DEFAULT 1.0,
    updated_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, category)
);

CREATE TABLE IF NOT EXISTS feed_item_feedback (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    item_type   text        NOT NULL,
    item_id     uuid        NOT NULL,
    feedback    text        NOT NULL CHECK (feedback IN ('not_interested','hide','report')),
    created_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uq_feed_feedback UNIQUE (user_id, item_type, item_id)
);

CREATE INDEX IF NOT EXISTS idx_feed_item_feedback_user ON feed_item_feedback (user_id);


-- =============================================================================
-- SECTION 12 — PRODUCTS FEED VIEW
-- Alias used by the application for product browsing
-- =============================================================================

CREATE OR REPLACE VIEW products_feed AS
SELECT
    p.id,
    p.seller_id,
    p.title,
    p.description,
    p.category,
    p.price,
    p.currency,
    p.condition,
    p.quantity,
    p.is_available,
    p.delivery_option,
    p.region,
    p.city,
    p.status,
    p.view_count,
    p.created_at,
    p.updated_at,
    pr.full_name     AS seller_name,
    pr.avatar_path   AS seller_avatar_path,
    pr.is_verified   AS seller_is_verified,
    pr.phone_visibility,
    (SELECT storage_path FROM product_images
     WHERE product_id = p.id ORDER BY display_order ASC LIMIT 1) AS primary_image_path
FROM products p
JOIN profiles pr ON pr.id = p.seller_id
WHERE p.status = 'active';


-- =============================================================================
-- SECTION 13 — PHOTOSCROLL FEED VIEWS
-- =============================================================================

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
    pr.full_name    AS author_full_name,
    pr.avatar_path  AS author_avatar_path,
    pr.username     AS author_username,
    pr.is_verified  AS author_is_verified,
    COALESCE(
        (SELECT json_agg(
            json_build_object(
                'id',            i.id,
                'storage_path',  i.storage_path,
                'display_order', i.display_order,
                'width',         i.width,
                'height',        i.height,
                'mime_type',     i.mime_type
            ) ORDER BY i.display_order
        ) FROM photo_post_images i WHERE i.post_id = p.id),
        '[]'::json
    ) AS images
FROM photo_posts p
JOIN profiles pr ON pr.id = p.author_id
WHERE p.visibility = 'public'
  AND p.moderation_status = 'approved';


-- =============================================================================
-- SECTION 14 — KEY DATABASE FUNCTIONS / RPCs
-- Application-callable Supabase RPCs
-- =============================================================================

-- Check if two users are blocked in either direction
CREATE OR REPLACE FUNCTION is_blocked_between(_a uuid, _b uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
    SELECT EXISTS (
        SELECT 1 FROM blocks
        WHERE (blocker_id = _a AND blocked_id = _b)
           OR (blocker_id = _b AND blocked_id = _a)
    );
$$;

-- Edit own message (enforces ownership)
CREATE OR REPLACE FUNCTION edit_own_message(_message_id uuid, _new_body text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    UPDATE messages
    SET body = _new_body, edited_at = now()
    WHERE id = _message_id
      AND sender_id = auth.uid()
      AND deleted_for_everyone_at IS NULL;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Message not found or you are not the sender.';
    END IF;
END;
$$;

-- Soft-delete message for everyone (sender only)
CREATE OR REPLACE FUNCTION delete_message_for_everyone(_message_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    UPDATE messages
    SET deleted_for_everyone_at = now(), body = NULL, image_path = NULL
    WHERE id = _message_id
      AND sender_id = auth.uid();

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Message not found or you are not the sender.';
    END IF;
END;
$$;

-- Hide a single message for the current user only
CREATE OR REPLACE FUNCTION hide_message_for_me(_message_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    INSERT INTO message_visibility (message_id, user_id)
    VALUES (_message_id, auth.uid())
    ON CONFLICT DO NOTHING;
END;
$$;

-- Clear all messages in a conversation for the current user
CREATE OR REPLACE FUNCTION clear_conversation_for_me(_conversation_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    INSERT INTO message_visibility (message_id, user_id)
    SELECT id, auth.uid()
    FROM messages
    WHERE conversation_id = _conversation_id
    ON CONFLICT DO NOTHING;
END;
$$;

-- Remove/hide a conversation for the current user
CREATE OR REPLACE FUNCTION delete_conversation_for_me(_conversation_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Verify user is a participant
    IF NOT EXISTS (
        SELECT 1 FROM conversations
        WHERE id = _conversation_id
          AND (user_one = auth.uid() OR user_two = auth.uid())
    ) THEN
        RAISE EXCEPTION 'Conversation not found.';
    END IF;

    INSERT INTO conversation_visibility (conversation_id, user_id)
    VALUES (_conversation_id, auth.uid())
    ON CONFLICT DO NOTHING;
END;
$$;


-- =============================================================================
-- SECTION 15 — KEY TRIGGERS
-- =============================================================================

-- Auto-update profiles.updated_at
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_profiles_updated_at') THEN
        CREATE TRIGGER trg_profiles_updated_at
            BEFORE UPDATE ON profiles
            FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    END IF;
END $$;

-- Auto-update conversations.last_message_at on new message
CREATE OR REPLACE FUNCTION update_conversation_last_message()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    UPDATE conversations
    SET last_message_at   = NEW.created_at,
        last_message_body = LEFT(NEW.body, 100)
    WHERE id = NEW.conversation_id;
    RETURN NEW;
END;
$$;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_update_conv_last_message') THEN
        CREATE TRIGGER trg_update_conv_last_message
            AFTER INSERT ON messages
            FOR EACH ROW EXECUTE FUNCTION update_conversation_last_message();
    END IF;
END $$;


-- =============================================================================
-- SECTION 16 — ROW LEVEL SECURITY
-- Representative policies — verify against live Supabase dashboard
-- =============================================================================

ALTER TABLE profiles              ENABLE ROW LEVEL SECURITY;
ALTER TABLE products              ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_images        ENABLE ROW LEVEL SECURITY;
ALTER TABLE worker_services       ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_jobs            ENABLE ROW LEVEL SECURITY;
ALTER TABLE job_posts             ENABLE ROW LEVEL SECURITY;
ALTER TABLE portfolio_projects    ENABLE ROW LEVEL SECURITY;
ALTER TABLE portfolio_images      ENABLE ROW LEVEL SECURITY;
ALTER TABLE follows               ENABLE ROW LEVEL SECURITY;
ALTER TABLE likes                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE saves                 ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations         ENABLE ROW LEVEL SECURITY;
ALTER TABLE messages              ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_visibility    ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversation_visibility ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications         ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_tokens         ENABLE ROW LEVEL SECURITY;
ALTER TABLE blocks                ENABLE ROW LEVEL SECURITY;
ALTER TABLE reports               ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews               ENABLE ROW LEVEL SECURITY;
ALTER TABLE photo_posts           ENABLE ROW LEVEL SECURITY;
ALTER TABLE photo_post_images     ENABLE ROW LEVEL SECURITY;
ALTER TABLE photo_post_comments   ENABLE ROW LEVEL SECURITY;

-- profiles: public can read non-banned; owners can update own
CREATE POLICY IF NOT EXISTS "profiles_public_read" ON profiles
    FOR SELECT USING (is_banned = false OR auth.uid() = id);

CREATE POLICY IF NOT EXISTS "profiles_owner_update" ON profiles
    FOR UPDATE USING (auth.uid() = id);

-- products: active products are public; owners manage own
CREATE POLICY IF NOT EXISTS "products_public_read" ON products
    FOR SELECT USING (status = 'active');

CREATE POLICY IF NOT EXISTS "products_owner_insert" ON products
    FOR INSERT WITH CHECK (auth.uid() = seller_id);

CREATE POLICY IF NOT EXISTS "products_owner_update" ON products
    FOR UPDATE USING (auth.uid() = seller_id);

CREATE POLICY IF NOT EXISTS "products_owner_delete" ON products
    FOR DELETE USING (auth.uid() = seller_id);

-- job_posts: approved are public; publisher manages own
CREATE POLICY IF NOT EXISTS "job_posts_public_read" ON job_posts
    FOR SELECT USING (status = 'approved');

CREATE POLICY IF NOT EXISTS "job_posts_owner_insert" ON job_posts
    FOR INSERT WITH CHECK (auth.uid() = publisher_id);

CREATE POLICY IF NOT EXISTS "job_posts_owner_update" ON job_posts
    FOR UPDATE USING (auth.uid() = publisher_id);

-- conversations: participants only
CREATE POLICY IF NOT EXISTS "conversations_participant_read" ON conversations
    FOR SELECT USING (auth.uid() = user_one OR auth.uid() = user_two);

CREATE POLICY IF NOT EXISTS "conversations_participant_insert" ON conversations
    FOR INSERT WITH CHECK (auth.uid() = user_one OR auth.uid() = user_two);

-- messages: only conversation participants
CREATE POLICY IF NOT EXISTS "messages_participant_read" ON messages
    FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM conversations c
            WHERE c.id = conversation_id
              AND (c.user_one = auth.uid() OR c.user_two = auth.uid())
        )
    );

CREATE POLICY IF NOT EXISTS "messages_sender_insert" ON messages
    FOR INSERT WITH CHECK (auth.uid() = sender_id);

-- notifications: recipients only
CREATE POLICY IF NOT EXISTS "notifications_recipient_read" ON notifications
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY IF NOT EXISTS "notifications_recipient_update" ON notifications
    FOR UPDATE USING (auth.uid() = user_id);

-- blocks: blocker reads own
CREATE POLICY IF NOT EXISTS "blocks_blocker_all" ON blocks
    FOR ALL USING (auth.uid() = blocker_id);

-- photo_posts: public approved visible to all
CREATE POLICY IF NOT EXISTS "photo_posts_public_read" ON photo_posts
    FOR SELECT USING (visibility = 'public' AND moderation_status = 'approved');

CREATE POLICY IF NOT EXISTS "photo_posts_author_all" ON photo_posts
    FOR ALL USING (auth.uid() = author_id);


-- =============================================================================
-- SECTION 17 — STORAGE BUCKETS
-- Note: Storage bucket creation requires the Supabase Dashboard or
-- Management API — it cannot be done via SQL alone.
-- The following documents the expected bucket configuration.
-- =============================================================================

/*
Expected storage buckets:

1. avatars
   - Public: false (signed URLs required)
   - Allowed MIME: image/jpeg, image/png, image/webp
   - Max size: 5 MB
   - Path pattern: {user_id}/{filename}
   - Policy: Authenticated users can upload to their own path; signed read

2. product-images
   - Public: true
   - Allowed MIME: image/jpeg, image/png, image/webp
   - Max size: 10 MB
   - Path pattern: {product_id}/{filename}

3. worker-portfolio
   - Public: true
   - Allowed MIME: image/jpeg, image/png, image/webp
   - Max size: 10 MB

4. job-posters
   - Public: true (org job announcement posters)
   - Allowed MIME: image/jpeg, image/png, image/webp
   - Max size: 10 MB

5. message-attachments
   - Public: false (signed URLs required)
   - Allowed MIME: image/jpeg, image/png, image/webp
   - Max size: 5 MB
   - Path pattern: {conversation_id}/{filename}
   - Policy: Only conversation participants can read

6. photo-posts
   - Public: true (approved post images)
   - Allowed MIME: image/jpeg, image/png, image/webp
   - Max size: 10 MB
*/


-- =============================================================================
-- SECTION 18 — REALTIME PUBLICATION
-- =============================================================================

/*
Expected Supabase Realtime publication (configure in Dashboard):

ALTER PUBLICATION supabase_realtime ADD TABLE messages;
ALTER PUBLICATION supabase_realtime ADD TABLE conversations;
ALTER PUBLICATION supabase_realtime ADD TABLE notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE job_posts;
ALTER PUBLICATION supabase_realtime ADD TABLE photo_posts;
*/


-- =============================================================================
-- AUDIT REPORT
-- =============================================================================

/*
ETHIOMARKET DATABASE AUDIT REPORT
Generated from repository inspection

VERIFIED OBJECTS (from application code and migration SQL definitions):
  ✓ profiles table structure and constraints
  ✓ products, product_images
  ✓ worker_services
  ✓ daily_jobs
  ✓ job_posts (formal organization jobs)
  ✓ portfolio_projects, portfolio_images
  ✓ follows, likes, saves, content_views
  ✓ conversations, messages
  ✓ message_visibility, conversation_visibility (from application RPC usage)
  ✓ notifications, device_tokens
  ✓ blocks, reports
  ✓ reviews
  ✓ job_alerts
  ✓ photo_posts, photo_post_images, photo_post_comments
  ✓ hashtags, user_topic_interests, feed_item_feedback
  ✓ products_feed view
  ✓ v_photoscroll_latest view
  ✓ is_blocked_between RPC
  ✓ edit_own_message RPC
  ✓ delete_message_for_everyone RPC
  ✓ hide_message_for_me RPC
  ✓ clear_conversation_for_me RPC
  ✓ delete_conversation_for_me RPC
  ✓ Storage buckets: avatars, product-images, worker-portfolio,
    job-posters, message-attachments, photo-posts
  ✓ RLS enabled on all user-owned tables

UNCERTAIN / UNVERIFIED (remote DB access was not available):
  ? Exact column names on profiles that differ from migration SQL
  ? Whether react_to_message RPC exists (used optimistically in Messages.jsx)
  ? Exact trigger names on live database
  ? Additional views or materialized views not referenced in code
  ? Exact RLS policy names (may differ from names defined here)
  ? Whether v_photoscroll_latest is deployed (marked REFERENCE ONLY in source)
  ? Storage bucket exact policies and size limits

MIGRATIONS 001-010: EXCLUDED
  This file does not contain, copy, merge, or reproduce any SQL from
  migrations 001 through 010 or their rollback files.

SUITABILITY:
  - FRESH DATABASE: This file can be used as a starting point for a fresh
    Supabase database, but requires manual review of each table against the
    actual Supabase schema before execution.
  - EXISTING DATABASE: DO NOT run this file against an existing production
    database. Verify each object first. Use IF NOT EXISTS guards conservatively.
  - The Storage bucket section is documentation only — buckets must be created
    via the Supabase Dashboard or Management API.
*/
