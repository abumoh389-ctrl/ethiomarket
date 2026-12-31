-- =============================================================================
-- Rollback for Migration 010: Photo Moderation
-- Status: ⚠️ AWAITING APPROVAL — NOT EXECUTED
-- Prerequisites: none — this is the newest migration; roll it back first.
-- =============================================================================

-- 1. Drop the admin-only RLS policies, then the audit table.
DROP POLICY IF EXISTS photo_moderation_actions_delete_admin ON photo_moderation_actions;
DROP POLICY IF EXISTS photo_moderation_actions_update_admin ON photo_moderation_actions;
DROP POLICY IF EXISTS photo_moderation_actions_insert_admin ON photo_moderation_actions;
DROP POLICY IF EXISTS photo_moderation_actions_select_admin ON photo_moderation_actions;

DROP TABLE IF EXISTS photo_moderation_actions;

-- 2. Drop the target columns added to reports.
ALTER TABLE reports DROP COLUMN IF EXISTS comment_id;
ALTER TABLE reports DROP COLUMN IF EXISTS photo_post_id;
