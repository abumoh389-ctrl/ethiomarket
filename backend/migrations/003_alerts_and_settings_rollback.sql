-- =============================================================================
-- Rollback for Migration 003: Job Alerts and User Settings Extensions
-- Steps (reverse order of the forward migration):
--   1. Drop the notification-preference and visibility columns from user_settings.
--   2. Drop job_alerts RLS policy.
--   3. Drop job_alerts table.
-- =============================================================================

-- -------------------------
-- Revert user_settings columns
-- -------------------------
-- DROP COLUMN IF EXISTS is used so the rollback is idempotent.
ALTER TABLE user_settings
    DROP COLUMN IF EXISTS profile_visibility,
    DROP COLUMN IF EXISTS notify_reviews,
    DROP COLUMN IF EXISTS notify_messages,
    DROP COLUMN IF EXISTS notify_organization_jobs,
    DROP COLUMN IF EXISTS notify_daily_jobs,
    DROP COLUMN IF EXISTS notify_completed_projects,
    DROP COLUMN IF EXISTS notify_portfolio_updates,
    DROP COLUMN IF EXISTS notify_followed_posts,
    DROP COLUMN IF EXISTS notify_likes,
    DROP COLUMN IF EXISTS notify_followers;

-- -------------------------
-- Drop job_alerts RLS and table
-- -------------------------
DROP POLICY IF EXISTS job_alerts_owner_all ON job_alerts;

DROP INDEX IF EXISTS idx_job_alerts_user_id;

DROP TABLE IF EXISTS job_alerts;
