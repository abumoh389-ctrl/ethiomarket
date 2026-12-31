-- =============================================================================
-- Migration 001: Social Engagement Tables
-- Affected tables: follows, likes, content_views, view_counts
-- Requirements: 9.1, 9.2, 13.2, 13.5, 21.1, 21.4
-- Status: PREPARED — awaiting explicit approval before execution
-- =============================================================================

-- -------------------------
-- TABLE: follows
-- -------------------------
-- Stores directed follow relationships between profiles.
-- Unique constraint enforces one relationship per ordered pair.
-- Self-follow check constraint prevents follower_id = followed_id.
-- Both FK columns have cascade deletes so removing a profile removes all
-- follow rows in which that profile participates.
-- -------------------------
CREATE TABLE IF NOT EXISTS follows (
    id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    follower_id  uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    followed_id  uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    created_at   timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT uq_follows_pair     UNIQUE (follower_id, followed_id),
    CONSTRAINT chk_no_self_follow  CHECK  (follower_id <> followed_id)
);

-- Index to look up "who does user X follow?"
CREATE INDEX IF NOT EXISTS idx_follows_follower_id ON follows (follower_id);

-- Index to look up "who follows user X?"
CREATE INDEX IF NOT EXISTS idx_follows_followed_id ON follows (followed_id);

-- -------------------------
-- TABLE: likes
-- -------------------------
-- Polymorphic engagement table covering six content types.
-- Unique constraint (user_id, item_type, item_id) enforces one like per
-- user per item, satisfying Property 7 (like idempotence and uniqueness).
-- -------------------------
CREATE TABLE IF NOT EXISTS likes (
    id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    item_type  text        NOT NULL,
    item_id    uuid        NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT uq_likes_user_item        UNIQUE (user_id, item_type, item_id),
    CONSTRAINT chk_likes_item_type CHECK (item_type IN (
        'product',
        'worker_service',
        'daily_job',
        'organization_job',
        'portfolio_project',
        'portfolio_update'
    ))
);

-- Composite index for per-item count queries (counts by type+id, not by user)
CREATE INDEX IF NOT EXISTS idx_likes_item ON likes (item_type, item_id);

-- -------------------------
-- TABLE: content_views
-- -------------------------
-- Records one deduplicated view per (viewer_key, item_type, item_id, viewed_date)
-- window, satisfying Property 8 (view deduplication idempotence).
-- viewer_id is nullable to allow anonymous views; viewer_key carries a hashed
-- anonymous identifier so deduplication still works for guests.
-- -------------------------
CREATE TABLE IF NOT EXISTS content_views (
    id          uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    viewer_id   uuid        REFERENCES profiles(id) ON DELETE SET NULL,
    viewer_key  text        NOT NULL,
    item_type   text        NOT NULL,
    item_id     uuid        NOT NULL,
    viewed_date date        NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT uq_content_views_window UNIQUE (viewer_key, item_type, item_id, viewed_date),
    CONSTRAINT chk_content_views_item_type CHECK (item_type IN (
        'product',
        'worker_service',
        'daily_job',
        'organization_job',
        'portfolio_project',
        'profile'
    ))
);

-- Index for per-item aggregation queries (total and unique views per item)
CREATE INDEX IF NOT EXISTS idx_content_views_item ON content_views (item_type, item_id);

-- Index to fetch a viewer's own view history
CREATE INDEX IF NOT EXISTS idx_content_views_viewer_id ON content_views (viewer_id);

-- -------------------------
-- TABLE: view_counts
-- -------------------------
-- Materialized counts maintained by trigger on content_views inserts.
-- Primary key is (item_type, item_id) so the trigger can UPSERT cheaply.
-- -------------------------
CREATE TABLE IF NOT EXISTS view_counts (
    item_type      text        NOT NULL,
    item_id        uuid        NOT NULL,
    total_views    bigint      NOT NULL DEFAULT 0,
    unique_viewers bigint      NOT NULL DEFAULT 0,
    updated_at     timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT pk_view_counts PRIMARY KEY (item_type, item_id)
);

-- =============================================================================
-- ROW-LEVEL SECURITY
-- =============================================================================

-- follows ---------------------------------------------------------------
ALTER TABLE follows ENABLE ROW LEVEL SECURITY;

-- Any authenticated user may follow another (inserts own follower_id only)
CREATE POLICY follows_insert_own
    ON follows
    FOR INSERT
    TO authenticated
    WITH CHECK (follower_id = auth.uid());

-- Users may remove their own follow relationships
CREATE POLICY follows_delete_own
    ON follows
    FOR DELETE
    TO authenticated
    USING (follower_id = auth.uid());

-- Follow relationships are publicly visible (needed for follower-count displays)
CREATE POLICY follows_select_public
    ON follows
    FOR SELECT
    TO public
    USING (true);

-- likes -----------------------------------------------------------------
ALTER TABLE likes ENABLE ROW LEVEL SECURITY;

-- Authenticated users may insert, update, and delete their own like rows
CREATE POLICY likes_insert_own
    ON likes
    FOR INSERT
    TO authenticated
    WITH CHECK (user_id = auth.uid());

CREATE POLICY likes_update_own
    ON likes
    FOR UPDATE
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

CREATE POLICY likes_delete_own
    ON likes
    FOR DELETE
    TO authenticated
    USING (user_id = auth.uid());

-- Anyone may read likes for display and aggregate count purposes
CREATE POLICY likes_select_public
    ON likes
    FOR SELECT
    TO public
    USING (true);

-- content_views ---------------------------------------------------------
ALTER TABLE content_views ENABLE ROW LEVEL SECURITY;

-- Authenticated users may insert view rows where viewer_id matches their uid
CREATE POLICY content_views_insert_authenticated
    ON content_views
    FOR INSERT
    TO authenticated
    WITH CHECK (viewer_id = auth.uid());

-- Anonymous users may insert view rows where viewer_id is null
CREATE POLICY content_views_insert_anon
    ON content_views
    FOR INSERT
    TO anon
    WITH CHECK (viewer_id IS NULL);

-- A viewer may read their own view rows; content owners see rows for their
-- items via the owner analytics views defined in migration 005.
CREATE POLICY content_views_select_own
    ON content_views
    FOR SELECT
    TO authenticated
    USING (viewer_id = auth.uid());

-- view_counts -----------------------------------------------------------
ALTER TABLE view_counts ENABLE ROW LEVEL SECURITY;

-- Counts are publicly readable (displayed on cards and detail pages)
CREATE POLICY view_counts_select_public
    ON view_counts
    FOR SELECT
    TO public
    USING (true);

-- Only the trigger function (running as definer/service role) may write counts.
-- No explicit INSERT/UPDATE policy is created for authenticated or anon roles;
-- direct writes from the client are intentionally denied.
