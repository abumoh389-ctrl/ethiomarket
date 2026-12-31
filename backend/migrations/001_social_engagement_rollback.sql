-- =============================================================================
-- Rollback for Migration 001: Social Engagement Tables
-- Drops tables in reverse dependency order to satisfy foreign-key constraints.
-- view_counts and content_views reference no other new tables, so they can
-- be dropped first; follows has two FKs into profiles (not new) and can be
-- dropped at any point.
-- =============================================================================

-- Drop RLS policies before dropping tables (belt-and-suspenders; DROP TABLE
-- removes policies automatically, but explicit drops make rollback readable)

-- view_counts
DROP POLICY IF EXISTS view_counts_select_public          ON view_counts;

-- content_views
DROP POLICY IF EXISTS content_views_select_own           ON content_views;
DROP POLICY IF EXISTS content_views_insert_anon          ON content_views;
DROP POLICY IF EXISTS content_views_insert_authenticated ON content_views;

-- likes
DROP POLICY IF EXISTS likes_select_public  ON likes;
DROP POLICY IF EXISTS likes_delete_own     ON likes;
DROP POLICY IF EXISTS likes_update_own     ON likes;
DROP POLICY IF EXISTS likes_insert_own     ON likes;

-- follows
DROP POLICY IF EXISTS follows_select_public ON follows;
DROP POLICY IF EXISTS follows_delete_own    ON follows;
DROP POLICY IF EXISTS follows_insert_own    ON follows;

-- Drop indexes (redundant when dropping tables, but explicit for clarity)
DROP INDEX IF EXISTS idx_content_views_viewer_id;
DROP INDEX IF EXISTS idx_content_views_item;
DROP INDEX IF EXISTS idx_likes_item;
DROP INDEX IF EXISTS idx_follows_followed_id;
DROP INDEX IF EXISTS idx_follows_follower_id;

-- Drop tables in reverse dependency order
DROP TABLE IF EXISTS view_counts;
DROP TABLE IF EXISTS content_views;
DROP TABLE IF EXISTS likes;
DROP TABLE IF EXISTS follows;
