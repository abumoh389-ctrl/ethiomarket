-- =============================================================================
-- Rollback for Migration 007: Photo Posts
-- Status: ⚠️ AWAITING APPROVAL — NOT EXECUTED
-- Prerequisites: run rollbacks for 010 → 008 first — those migrations create
-- tables whose foreign keys reference photo_posts and photo_comments.
-- =============================================================================

-- 1. Drop tables in reverse dependency order.
--    (Policies go with the tables; indexes and constraints go with them too.)
DROP TABLE IF EXISTS post_hashtags;
DROP TABLE IF EXISTS hashtags;
DROP TABLE IF EXISTS photo_post_images;
DROP TABLE IF EXISTS photo_posts;

-- 2. Restore the pre-photo CHECK domains on the polymorphic engagement tables
--    created by migration 001.
ALTER TABLE likes DROP CONSTRAINT IF EXISTS likes_item_type_check;

ALTER TABLE likes ADD CONSTRAINT likes_item_type_check
    CHECK (item_type IN (
        'product',
        'worker_service',
        'daily_job',
        'organization_job',
        'portfolio_project',
        'portfolio_update'
    ));

ALTER TABLE content_views DROP CONSTRAINT IF EXISTS chk_content_views_item_type;

ALTER TABLE content_views ADD CONSTRAINT chk_content_views_item_type
    CHECK (item_type IN (
        'product',
        'worker_service',
        'daily_job',
        'organization_job',
        'portfolio_project',
        'profile'
    ));
