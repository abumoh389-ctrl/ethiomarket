-- =============================================================================
-- Rollback for Migration 006: Usernames on profiles + reserved usernames
-- Status: ⚠️ AWAITING APPROVAL — NOT EXECUTED
-- Prerequisites: run rollbacks for 007–010 first (photo tables reference
-- profiles only by id, but keep strict reverse order 010 → 006).
-- =============================================================================

-- 1. Drop RLS policies (tables/columns they depend on are removed next).
DROP POLICY IF EXISTS profiles_update_own_username       ON profiles;
DROP POLICY IF EXISTS reserved_usernames_select_public    ON reserved_usernames;

-- 2. Drop indexes before dropping the columns they reference.
DROP INDEX IF EXISTS idx_profiles_username;
DROP INDEX IF EXISTS idx_profiles_username_lower;

-- 3. Drop the reserved usernames table.
DROP TABLE IF EXISTS reserved_usernames;

-- 4. Drop the columns added to profiles.
ALTER TABLE profiles DROP COLUMN IF EXISTS username_set_at;
ALTER TABLE profiles DROP COLUMN IF EXISTS username;
