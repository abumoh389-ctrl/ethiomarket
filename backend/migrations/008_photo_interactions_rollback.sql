-- =============================================================================
-- Rollback for Migration 008: Photo Interactions
-- Status: ⚠️ AWAITING APPROVAL — NOT EXECUTED
-- Prerequisites: run rollbacks for 010 → 009 first — migration 010 adds
-- reports.comment_id referencing photo_comments, and 009's post_scores is
-- independent but must still roll back in strict reverse order.
-- =============================================================================

-- Drop tables in reverse dependency order (photo_comments is referenced by
-- reports.comment_id added in migration 010, which must already be rolled back).
DROP TABLE IF EXISTS recommendation_feedback;
DROP TABLE IF EXISTS mutes;
DROP TABLE IF EXISTS reposts;
DROP TABLE IF EXISTS saves;
DROP TABLE IF EXISTS photo_comments;
