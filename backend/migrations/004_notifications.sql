-- =============================================================================
-- Migration 004: Notifications Table Extensions
-- Affected tables: notifications (existing)
-- Requirements: 11.1, 11.2, 11.3, 11.4, 1.3
-- Status: PREPARED — awaiting explicit approval before execution
-- =============================================================================
--
-- This migration extends the existing `notifications` table with new columns
-- that support actor identity, categorisation, polymorphic target linking,
-- event-key deduplication, and timestamped read state.
--
-- The existing columns (user_id, is_read, created_at, and any others already
-- present) are NEVER dropped or redefined here; all additions use
-- IF NOT EXISTS / DO NOTHING guards so the migration is re-entrant.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- COLUMN ADDITIONS
-- ---------------------------------------------------------------------------

-- actor_id: the profile that caused this notification (the person who liked,
-- followed, posted, etc.). Nullable because system-generated notifications may
-- have no single actor. Cascade-nulled when the actor profile is deleted so
-- existing notification rows are preserved.
ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS actor_id uuid
        REFERENCES profiles(id) ON DELETE SET NULL;

-- category: human-readable event category used for filter tabs in the UI and
-- for preference suppression in trigger logic.
-- Examples: 'new_follower', 'new_like', 'new_post', 'new_message',
--           'portfolio_update', 'job_alert'.
ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS category text;

-- target_type: the content type the notification refers to.
-- Examples: 'product', 'portfolio_project', 'daily_job', 'profile'.
ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS target_type text;

-- target_id: the uuid of the content row the notification refers to.
-- Combined with target_type this gives the UI enough information to build a
-- deep-link to the relevant page without additional queries.
ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS target_id uuid;

-- event_key: a deterministic string that uniquely identifies one logical event
-- for one recipient, e.g. 'like:product:abc123:def456'.
-- The unique index below uses this column to enforce deduplication so that
-- ON CONFLICT DO NOTHING in trigger functions prevents duplicate rows.
-- Nullable because legacy rows were created before this column existed.
ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS event_key text;

-- read_at: the timestamp when the user explicitly read this notification.
-- NULL means unread. Provides a richer read state than the boolean is_read
-- column (the boolean is kept for backward compatibility).
ALTER TABLE notifications
    ADD COLUMN IF NOT EXISTS read_at timestamptz;

-- ---------------------------------------------------------------------------
-- INDEXES
-- ---------------------------------------------------------------------------

-- Unique index on (user_id, event_key) WHERE event_key IS NOT NULL.
-- This is a partial unique index so that legacy rows where event_key is null
-- are ignored and do not conflict with each other.
-- Triggers use ON CONFLICT (user_id, event_key) DO NOTHING to deduplicate.
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_user_event_key
    ON notifications (user_id, event_key)
    WHERE event_key IS NOT NULL;

-- Index on (user_id, created_at DESC) for efficient per-user listing queries
-- ordered by most-recent-first, covering pagination via keyset cursors.
CREATE INDEX IF NOT EXISTS idx_notifications_user_created
    ON notifications (user_id, created_at DESC);

-- Partial index on (user_id) filtered to unread rows only.
-- Used for the unread-count badge query: WHERE is_read = false.
-- Partial index keeps it small because the majority of rows are read over time.
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
    ON notifications (user_id)
    WHERE is_read = false;

-- ---------------------------------------------------------------------------
-- NOTE ON RLS
-- ---------------------------------------------------------------------------
-- The existing RLS policies on `notifications` (owner-read, owner-write for
-- mark-read) continue to work without change because they filter on user_id,
-- which is an existing column unmodified by this migration.
-- No new policies are added here; policy additions for the new columns are
-- handled transparently by the existing owner-scoped policies.

-- =============================================================================
-- ROLLBACK INSTRUCTIONS  (see README.md — do not execute without approval)
-- =============================================================================
-- To reverse this migration run 004_notifications_rollback.sql, which:
--   1. Drops the three indexes created above.
--   2. Drops each added column with DROP COLUMN IF EXISTS.
-- The existing table, its data, and original RLS policies are unaffected.
-- =============================================================================
