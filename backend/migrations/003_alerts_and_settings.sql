-- =============================================================================
-- Migration 003: Job Alerts and User Settings Extensions
-- Affected tables: job_alerts (new), user_settings (altered)
-- Requirements: 11.5, 12.1, 16.3, 16.4, 21.1
-- Status: PREPARED — awaiting explicit approval before execution
-- =============================================================================

-- -------------------------
-- TABLE: job_alerts
-- -------------------------
-- Stores saved job search criteria for a user.
-- Multi-value filter dimensions (profession, category, job_type) are stored
-- as text arrays so the alert-matching function can use the && (overlap)
-- operator.  Single-value dimensions (location, organization_id) use scalar
-- columns.  enabled allows toggling without deletion.
-- -------------------------
CREATE TABLE IF NOT EXISTS job_alerts (
    id              uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    name            text        NOT NULL,
    profession      text[],
    category        text[],
    location        text,
    organization_id uuid        REFERENCES profiles(id),
    job_type        text[],
    enabled         boolean     NOT NULL DEFAULT true,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

-- Index for the common query: fetch all alerts for a given user
CREATE INDEX IF NOT EXISTS idx_job_alerts_user_id ON job_alerts (user_id);

-- =============================================================================
-- ROW-LEVEL SECURITY: job_alerts
-- Owner-only on all operations — alerts expose personal preferences.
-- =============================================================================
ALTER TABLE job_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY job_alerts_owner_all
    ON job_alerts
    FOR ALL
    TO authenticated
    USING     (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- =============================================================================
-- ALTER TABLE user_settings — notification preferences and profile visibility
-- =============================================================================
-- All columns use ADD COLUMN IF NOT EXISTS so the migration is idempotent
-- (safe to re-run against a schema that was partially migrated).
-- Defaults match the design spec: all notification categories default to true,
-- profile_visibility defaults to 'public'.
-- =============================================================================

ALTER TABLE user_settings
    ADD COLUMN IF NOT EXISTS notify_followers          boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS notify_likes              boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS notify_followed_posts     boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS notify_portfolio_updates  boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS notify_completed_projects boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS notify_daily_jobs         boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS notify_organization_jobs  boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS notify_messages           boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS notify_reviews            boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS profile_visibility        text    NOT NULL DEFAULT 'public'
                                                       CHECK (profile_visibility IN ('public', 'private'));

-- Note: user_settings already has owner-only RLS in the existing schema
-- (upsert path in Settings.jsx and Profile.jsx uses auth.uid() = user_id).
-- No new RLS policies are added here; the existing policy covers the new
-- columns automatically because Postgres RLS policies apply at the row level,
-- not the column level.
