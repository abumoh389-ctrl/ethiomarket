-- =============================================================================
-- Rollback for Migration 004: Notifications Table Extensions
-- Reverses all changes made by 004_notifications.sql
-- Status: PREPARED — awaiting explicit approval before execution
-- =============================================================================
--
-- WARNING: Run this only if migration 005 has already been rolled back first,
-- because views and triggers in 005 reference the columns added in 004.
-- =============================================================================

-- Drop indexes first (indexes must be dropped before the columns they cover)
DROP INDEX IF EXISTS uq_notifications_user_event_key;
DROP INDEX IF EXISTS idx_notifications_user_created;
DROP INDEX IF EXISTS idx_notifications_user_unread;

-- Drop added columns
ALTER TABLE notifications DROP COLUMN IF EXISTS actor_id;
ALTER TABLE notifications DROP COLUMN IF EXISTS category;
ALTER TABLE notifications DROP COLUMN IF EXISTS target_type;
ALTER TABLE notifications DROP COLUMN IF EXISTS target_id;
ALTER TABLE notifications DROP COLUMN IF EXISTS event_key;
ALTER TABLE notifications DROP COLUMN IF EXISTS read_at;
