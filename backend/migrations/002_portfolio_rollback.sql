-- =============================================================================
-- Rollback for Migration 002: Portfolio Tables
-- Drops tables in reverse dependency order:
--   portfolio_progress_updates → portfolio_project_images
--   → portfolio_projects → portfolio_profiles
-- portfolio_profiles is last because the other three all reference it via
-- portfolio_projects (cascade chain).
-- =============================================================================

-- Drop RLS policies (belt-and-suspenders; DROP TABLE removes them anyway)

-- portfolio_progress_updates
DROP POLICY IF EXISTS portfolio_progress_updates_public_read ON portfolio_progress_updates;
DROP POLICY IF EXISTS portfolio_progress_updates_owner_all  ON portfolio_progress_updates;

-- portfolio_project_images
DROP POLICY IF EXISTS portfolio_project_images_public_read ON portfolio_project_images;
DROP POLICY IF EXISTS portfolio_project_images_owner_all   ON portfolio_project_images;

-- portfolio_projects
DROP POLICY IF EXISTS portfolio_projects_public_read ON portfolio_projects;
DROP POLICY IF EXISTS portfolio_projects_owner_all   ON portfolio_projects;

-- portfolio_profiles
DROP POLICY IF EXISTS portfolio_profiles_public_read ON portfolio_profiles;
DROP POLICY IF EXISTS portfolio_profiles_owner_all   ON portfolio_profiles;

-- Drop indexes
DROP INDEX IF EXISTS idx_portfolio_progress_updates_project_created;
DROP INDEX IF EXISTS idx_portfolio_project_images_project_id;
DROP INDEX IF EXISTS idx_portfolio_projects_profile_published;
DROP INDEX IF EXISTS idx_portfolio_profiles_user_id;

-- Drop tables in reverse dependency order
DROP TABLE IF EXISTS portfolio_progress_updates;
DROP TABLE IF EXISTS portfolio_project_images;
DROP TABLE IF EXISTS portfolio_projects;
DROP TABLE IF EXISTS portfolio_profiles;
