-- =============================================================================
-- Migration 008: Photo Interactions (comments, saves, reposts, mutes, feedback)
-- Affected tables: photo_comments, saves, reposts, mutes,
--                  recommendation_feedback (all created)
-- Requirements: 3.1–3.4, 4.1–4.4, 5.1–5.4, 8.1–8.4
-- Status: ⚠️ AWAITING APPROVAL — NOT EXECUTED
-- Apply after: 007_photo_posts.sql
-- =============================================================================

-- -------------------------
-- 1. TABLE: photo_comments
-- -------------------------
-- Threaded comments on photo posts. parent_id is self-referencing to support
-- one level of reply nesting; deleting a comment cascades to its replies.
-- Soft-delete flag keeps threads readable while hiding removed content.
-- -------------------------
CREATE TABLE IF NOT EXISTS photo_comments (
    id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id    uuid        NOT NULL REFERENCES photo_posts(id) ON DELETE CASCADE,
    author_id  uuid        NOT NULL REFERENCES profiles(id)   ON DELETE CASCADE,
    parent_id  uuid        REFERENCES photo_comments(id)      ON DELETE CASCADE,
    body       text        NOT NULL
                           CHECK (char_length(body) BETWEEN 1 AND 1000),
    is_deleted boolean     NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_photo_comments_post_created
    ON photo_comments (post_id, created_at);

CREATE INDEX IF NOT EXISTS idx_photo_comments_parent
    ON photo_comments (parent_id);

-- -------------------------
-- 2. TABLE: saves
-- -------------------------
-- One save per (user, post); collection_name groups saves client-side.
-- -------------------------
CREATE TABLE IF NOT EXISTS saves (
    id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         uuid        NOT NULL REFERENCES profiles(id)    ON DELETE CASCADE,
    post_id         uuid        NOT NULL REFERENCES photo_posts(id) ON DELETE CASCADE,
    collection_name text        NOT NULL DEFAULT 'default',
    created_at      timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT uq_saves_user_post UNIQUE (user_id, post_id)
);

-- -------------------------
-- 3. TABLE: reposts
-- -------------------------
-- One repost per (user, original post); caption is optional commentary.
-- -------------------------
CREATE TABLE IF NOT EXISTS reposts (
    id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           uuid        NOT NULL REFERENCES profiles(id)    ON DELETE CASCADE,
    original_post_id  uuid        NOT NULL REFERENCES photo_posts(id) ON DELETE CASCADE,
    caption           text,
    created_at        timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT uq_reposts_user_post UNIQUE (user_id, original_post_id)
);

-- -------------------------
-- 4. TABLE: mutes
-- -------------------------
-- Account-level mutes used by the feed ranker to suppress a creator's posts.
-- CHECK constraint blocks self-mutes at the database level.
-- -------------------------
CREATE TABLE IF NOT EXISTS mutes (
    id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    muter_id   uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    muted_id   uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT uq_mutes_pair UNIQUE (muter_id, muted_id),
    CONSTRAINT chk_no_self_mute CHECK (muter_id <> muted_id)
);

-- -------------------------
-- 5. TABLE: recommendation_feedback
-- -------------------------
-- Explicit negative signals consumed by the recommendation pipeline
-- (migration 009). UNIQUE (user_id, post_id, signal) keeps one row per signal
-- per post so feedback writes can upsert idempotently.
-- -------------------------
CREATE TABLE IF NOT EXISTS recommendation_feedback (
    id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id    uuid        NOT NULL REFERENCES profiles(id)    ON DELETE CASCADE,
    post_id    uuid        NOT NULL REFERENCES photo_posts(id) ON DELETE CASCADE,
    signal     text        NOT NULL
                           CHECK (signal IN (
                               'not_interested',
                               'hide',
                               'mute_creator',
                               'unfollow'
                           )),
    created_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT uq_recommendation_feedback UNIQUE (user_id, post_id, signal)
);

-- =============================================================================
-- ROW-LEVEL SECURITY — owner-only throughout
-- =============================================================================

-- photo_comments -------------------------------------------------------------
ALTER TABLE photo_comments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS photo_comments_insert_own   ON photo_comments;
DROP POLICY IF EXISTS photo_comments_update_own   ON photo_comments;
DROP POLICY IF EXISTS photo_comments_delete_own   ON photo_comments;
DROP POLICY IF EXISTS photo_comments_select_public ON photo_comments;
DROP POLICY IF EXISTS photo_comments_select_own   ON photo_comments;

-- Public read: comments on public approved posts are readable without auth so
-- feed detail pages can render threads for guests.
CREATE POLICY photo_comments_select_public
    ON photo_comments
    FOR SELECT
    TO public
    USING (
        EXISTS (
            SELECT 1 FROM photo_posts p
            WHERE p.id = photo_comments.post_id
              AND p.visibility = 'public'
              AND p.moderation_status = 'approved'
        )
    );

-- Authors can always read their own comments, even on non-public posts.
CREATE POLICY photo_comments_select_own
    ON photo_comments
    FOR SELECT
    TO authenticated
    USING (author_id = auth.uid());

CREATE POLICY photo_comments_insert_own
    ON photo_comments
    FOR INSERT
    TO authenticated
    WITH CHECK (author_id = auth.uid());

CREATE POLICY photo_comments_update_own
    ON photo_comments
    FOR UPDATE
    TO authenticated
    USING (author_id = auth.uid())
    WITH CHECK (author_id = auth.uid());

CREATE POLICY photo_comments_delete_own
    ON photo_comments
    FOR DELETE
    TO authenticated
    USING (author_id = auth.uid());

-- saves ----------------------------------------------------------------------
ALTER TABLE saves ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS saves_insert_own ON saves;
DROP POLICY IF EXISTS saves_delete_own ON saves;
DROP POLICY IF EXISTS saves_update_own ON saves;
DROP POLICY IF EXISTS saves_select_own ON saves;

CREATE POLICY saves_select_own
    ON saves
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

CREATE POLICY saves_insert_own
    ON saves
    FOR INSERT
    TO authenticated
    WITH CHECK (user_id = auth.uid());

CREATE POLICY saves_update_own
    ON saves
    FOR UPDATE
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

CREATE POLICY saves_delete_own
    ON saves
    FOR DELETE
    TO authenticated
    USING (user_id = auth.uid());

-- reposts --------------------------------------------------------------------
ALTER TABLE reposts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS reposts_select_own ON reposts;
DROP POLICY IF EXISTS reposts_insert_own ON reposts;
DROP POLICY IF EXISTS reposts_update_own ON reposts;
DROP POLICY IF EXISTS reposts_delete_own ON reposts;

CREATE POLICY reposts_select_own
    ON reposts
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

CREATE POLICY reposts_insert_own
    ON reposts
    FOR INSERT
    TO authenticated
    WITH CHECK (user_id = auth.uid());

CREATE POLICY reposts_update_own
    ON reposts
    FOR UPDATE
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

CREATE POLICY reposts_delete_own
    ON reposts
    FOR DELETE
    TO authenticated
    USING (user_id = auth.uid());

-- mutes ----------------------------------------------------------------------
ALTER TABLE mutes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mutes_select_own ON mutes;
DROP POLICY IF EXISTS mutes_insert_own ON mutes;
DROP POLICY IF EXISTS mutes_delete_own ON mutes;

CREATE POLICY mutes_select_own
    ON mutes
    FOR SELECT
    TO authenticated
    USING (muter_id = auth.uid());

CREATE POLICY mutes_insert_own
    ON mutes
    FOR INSERT
    TO authenticated
    WITH CHECK (muter_id = auth.uid());

CREATE POLICY mutes_delete_own
    ON mutes
    FOR DELETE
    TO authenticated
    USING (muter_id = auth.uid());

-- recommendation_feedback ------------------------------------------------------
ALTER TABLE recommendation_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS recommendation_feedback_select_own    ON recommendation_feedback;
DROP POLICY IF EXISTS recommendation_feedback_insert_own   ON recommendation_feedback;
DROP POLICY IF EXISTS recommendation_feedback_delete_own   ON recommendation_feedback;

CREATE POLICY recommendation_feedback_select_own
    ON recommendation_feedback
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

CREATE POLICY recommendation_feedback_insert_own
    ON recommendation_feedback
    FOR INSERT
    TO authenticated
    WITH CHECK (user_id = auth.uid());

CREATE POLICY recommendation_feedback_delete_own
    ON recommendation_feedback
    FOR DELETE
    TO authenticated
    USING (user_id = auth.uid());
