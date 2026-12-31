-- =============================================================================
-- Rollback for Migration 005: Views, Functions, and Notification Triggers
-- Reverses all changes made by 005_views_and_triggers.sql
-- Status: PREPARED — awaiting explicit approval before execution
-- =============================================================================
--
-- WARNING: Run this rollback BEFORE 004_notifications_rollback.sql because
-- the trigger functions defined in 005 reference columns (event_key, actor_id,
-- category, target_type, target_id) that were added by migration 004.
-- Dropping 004 columns while triggers that reference them still exist will
-- produce errors.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. Drop triggers (must be done before dropping the functions they call)
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_notify_products               ON products;
DROP TRIGGER IF EXISTS trg_notify_worker_services        ON worker_services;
DROP TRIGGER IF EXISTS trg_notify_jobs                   ON jobs;
DROP TRIGGER IF EXISTS trg_notify_job_posts              ON job_posts;
DROP TRIGGER IF EXISTS trg_notify_portfolio_projects     ON portfolio_projects;
DROP TRIGGER IF EXISTS trg_notify_portfolio_progress_updates ON portfolio_progress_updates;
DROP TRIGGER IF EXISTS trg_notify_likes                  ON likes;
DROP TRIGGER IF EXISTS trg_notify_follows                ON follows;

-- ---------------------------------------------------------------------------
-- 2. Drop trigger functions
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS notify_new_content();
DROP FUNCTION IF EXISTS notify_like();
DROP FUNCTION IF EXISTS notify_follow();

-- ---------------------------------------------------------------------------
-- 3. Drop functions
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS get_following_feed(uuid, int, timestamptz);

-- ---------------------------------------------------------------------------
-- 4. Drop views (analytics views and public views)
-- ---------------------------------------------------------------------------
DROP VIEW IF EXISTS profile_analytics;
DROP VIEW IF EXISTS portfolio_project_analytics;
DROP VIEW IF EXISTS daily_job_analytics;
DROP VIEW IF EXISTS worker_service_analytics;
DROP VIEW IF EXISTS product_analytics;
DROP VIEW IF EXISTS portfolio_discovery;
DROP VIEW IF EXISTS public_profiles;
