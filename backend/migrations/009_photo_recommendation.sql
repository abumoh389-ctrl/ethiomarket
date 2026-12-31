-- =============================================================================
-- Migration 009: Photo Recommendation Signals and Scores
-- Affected tables: user_topic_preferences, post_scores (both created)
-- Requirements: 6.4, 6.5, 7.4, 7.5
-- Status: ⚠️ AWAITING APPROVAL — NOT EXECUTED
-- Apply after: 008_photo_interactions.sql
-- =============================================================================

-- -------------------------
-- 1. TABLE: user_topic_preferences
-- -------------------------
-- Per-user affinity weights for the photo post categories defined in
-- migration 007. Weight 1.0 is neutral; 0 mutes a category, 2 maximally boosts
-- it. The composite primary key (user_id, category) makes upserts of a single
-- preference idempotent.
-- -------------------------
CREATE TABLE IF NOT EXISTS user_topic_preferences (
    user_id    uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    category   text        NOT NULL,
    weight     numeric(5,4) NOT NULL DEFAULT 1.0
                             CHECK (weight BETWEEN 0 AND 2),
    updated_at timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT pk_user_topic_preferences PRIMARY KEY (user_id, category)
);

-- -------------------------
-- 2. TABLE: post_scores
-- -------------------------
-- Materialised ranking output for the photo feed. One row per photo post
-- (post_id is the primary key and cascades from photo_posts). The service role
-- recomputes rows; clients only read them. `score` combines the freshness,
-- quality, and engagement_rate components; numeric precision keeps the ranking
-- stable across recomputes.
-- -------------------------
CREATE TABLE IF NOT EXISTS post_scores (
    post_id         uuid         PRIMARY KEY REFERENCES photo_posts(id) ON DELETE CASCADE,
    score           numeric(8,6) NOT NULL DEFAULT 0,
    freshness       numeric(5,4),
    quality         numeric(5,4),
    engagement_rate numeric(8,6),
    scored_at       timestamptz  NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_post_scores_score_desc
    ON post_scores (score DESC);

-- =============================================================================
-- ROW-LEVEL SECURITY
-- =============================================================================

-- user_topic_preferences: owner-only CRUD. Preference weights are personal
-- data derived from a user's behaviour; no other role may read or alter them.
ALTER TABLE user_topic_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_topic_preferences_select_own  ON user_topic_preferences;
DROP POLICY IF EXISTS user_topic_preferences_insert_own  ON user_topic_preferences;
DROP POLICY IF EXISTS user_topic_preferences_update_own  ON user_topic_preferences;
DROP POLICY IF EXISTS user_topic_preferences_delete_own  ON user_topic_preferences;

CREATE POLICY user_topic_preferences_select_own
    ON user_topic_preferences
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

CREATE POLICY user_topic_preferences_insert_own
    ON user_topic_preferences
    FOR INSERT
    TO authenticated
    WITH CHECK (user_id = auth.uid());

CREATE POLICY user_topic_preferences_update_own
    ON user_topic_preferences
    FOR UPDATE
    TO authenticated
    USING (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

CREATE POLICY user_topic_preferences_delete_own
    ON user_topic_preferences
    FOR DELETE
    TO authenticated
    USING (user_id = auth.uid());

-- post_scores: publicly readable ranking metadata only. No write policies exist
-- for client roles — score recomputation runs exclusively as the service role,
-- so clients cannot inflate or suppress a post's ranking.
ALTER TABLE post_scores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS post_scores_select_public ON post_scores;
CREATE POLICY post_scores_select_public
    ON post_scores
    FOR SELECT
    TO public
    USING (true);
