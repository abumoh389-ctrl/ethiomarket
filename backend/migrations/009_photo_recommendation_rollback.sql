-- =============================================================================
-- Rollback for Migration 009: Photo Recommendation Signals and Scores
-- Status: ⚠️ AWAITING APPROVAL — NOT EXECUTED
-- Prerequisites: run rollbacks for 010 and 008 first (strict reverse order).
-- =============================================================================

DROP TABLE IF EXISTS post_scores;
DROP TABLE IF EXISTS user_topic_preferences;
