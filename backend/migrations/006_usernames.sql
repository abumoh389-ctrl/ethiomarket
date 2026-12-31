-- =============================================================================
-- Migration 006: Usernames on profiles + reserved usernames
-- Affected tables: profiles (extended), reserved_usernames (created)
-- Requirements: 1.1, 1.3, 1.5, 1.7
-- Status: ⚠️ AWAITING APPROVAL — NOT EXECUTED
-- Apply after: 005_views_and_triggers.sql
-- =============================================================================

-- -------------------------
-- 1. Extend profiles table
-- -------------------------
-- `username` stores the profile's chosen handle in its normalised form
-- (lowercase, [a-z0-9_], 3–30 chars — enforced by the application validator in
-- backend/src/lib/usernameValidator.js). Uniqueness is enforced case-
-- insensitively by the functional index below, so any casing variant collides.
-- `username_set_at` records when the handle was last (re)claimed; the API uses
-- it to rate-limit how often a username may be changed.
-- -------------------------
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS username        text;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS username_set_at timestamptz;

-- -------------------------
-- 2. Reserved usernames
-- -------------------------
-- Seeds the reserved-name list so availability checks and uniqueness
-- enforcement can consult the database, not only the application constant.
-- Values mirror RESERVED_NAMES in backend/src/lib/usernameValidator.js.
-- -------------------------
CREATE TABLE IF NOT EXISTS reserved_usernames (
    name       text        PRIMARY KEY,
    reason     text,
    created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO reserved_usernames (name, reason) VALUES
    ('admin',       'reserved'),
    ('root',        'reserved'),
    ('support',     'reserved'),
    ('help',        'reserved'),
    ('photoscroll', 'reserved'),
    ('ethiomarket', 'reserved'),
    ('moderator',   'reserved'),
    ('system',      'reserved'),
    ('official',    'reserved'),
    ('staff',       'reserved'),
    ('team',        'reserved'),
    ('info',        'reserved'),
    ('contact',     'reserved'),
    ('feedback',    'reserved'),
    ('security',    'reserved'),
    ('abuse',       'reserved'),
    ('legal',       'reserved')
ON CONFLICT (name) DO NOTHING;

-- -------------------------
-- 3. Indexes
-- -------------------------
-- Case-insensitive uniqueness: two profiles may never hold usernames that are
-- equal after lowercasing. Partial index keeps NULL (unset) rows excluded.
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_username_lower
    ON profiles (lower(username))
    WHERE username IS NOT NULL;

-- Plain b-tree index for exact-lookup and prefix scans on the stored
-- (already normalised, lowercase) username value.
CREATE INDEX IF NOT EXISTS idx_profiles_username
    ON profiles (username)
    WHERE username IS NOT NULL;

-- -------------------------
-- 4. Row-Level Security
-- -------------------------
-- OWNERSHIP RULE: the username columns on `profiles` are updatable ONLY by the
-- owning profile, i.e. UPDATE ... WHERE auth.uid() = profiles.id. No client
-- role may set another user's username. Reads of the handle are public so
-- profile pages and handle lookups resolve without authentication; the
-- existing public SELECT policy on `profiles` continues to cover reads.
-- -------------------------
ALTER TABLE reserved_usernames ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS reserved_usernames_select_public ON reserved_usernames;
CREATE POLICY reserved_usernames_select_public
    ON reserved_usernames
    FOR SELECT
    TO public
    USING (true);

DROP POLICY IF EXISTS profiles_update_own_username ON profiles;
CREATE POLICY profiles_update_own_username
    ON profiles
    FOR UPDATE
    TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- reserved_usernames is read-only for every client role: no INSERT, UPDATE,
-- or DELETE policy exists, so only the service role (migrations/admin tooling)
-- can modify the reserved list.
