-- =============================================================================
-- Migration 002: Portfolio Tables
-- Affected tables: portfolio_profiles, portfolio_projects,
--                  portfolio_project_images, portfolio_progress_updates
-- Requirements: 5.1, 5.4, 6.1, 6.2, 6.5, 7.1, 7.2, 8.3
-- Status: PREPARED — awaiting explicit approval before execution
-- =============================================================================

-- -------------------------
-- TABLE: portfolio_profiles
-- -------------------------
-- One portfolio profile per user (enforced by UNIQUE on user_id).
-- Extends the user's worker identity with profession, skills, availability,
-- location, and visibility controls separate from worker_services.
-- phone_visibility defaults to 'private' matching the platform privacy precedent.
-- -------------------------
CREATE TABLE IF NOT EXISTS portfolio_profiles (
    id                  uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             uuid        UNIQUE NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    profession          text        NOT NULL,
    professional_title  text,
    biography           text,
    experience_years    int         CHECK (experience_years >= 0),
    skills              text[],
    qualifications      text[],
    certificates        text[],
    languages           text[],
    services_offered    text[],
    availability        text        CHECK (availability IN ('available', 'busy', 'unavailable')),
    region              text,
    city                text,
    working_location    text,
    contact_preference  text,
    visibility          text        NOT NULL DEFAULT 'public'
                                    CHECK (visibility IN ('public', 'followers', 'private')),
    phone_visibility    text        NOT NULL DEFAULT 'private',
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);

-- Index for joining from projects back to the owning profile
CREATE INDEX IF NOT EXISTS idx_portfolio_profiles_user_id ON portfolio_profiles (user_id);

-- -------------------------
-- TABLE: portfolio_projects
-- -------------------------
-- Individual work projects owned by a portfolio profile.
-- status and visibility use constrained text columns (not enums) for
-- forward-compatible ALTER migrations.
-- published_at is set when the project is first made public, enabling
-- feed ordering by publication date.
-- -------------------------
CREATE TABLE IF NOT EXISTS portfolio_projects (
    id                   uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    portfolio_profile_id uuid        NOT NULL REFERENCES portfolio_profiles(id) ON DELETE CASCADE,
    title                text        NOT NULL,
    description          text,
    category             text,
    cover_image_path     text,
    location             text,
    start_date           date,
    completion_date      date,
    status               text        NOT NULL DEFAULT 'planning'
                                     CHECK (status IN ('planning', 'in_progress', 'completed', 'archived')),
    progress_percent     int         CHECK (progress_percent BETWEEN 0 AND 100),
    visibility           text        NOT NULL DEFAULT 'public'
                                     CHECK (visibility IN ('public', 'followers', 'private')),
    published_at         timestamptz,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now()
);

-- Index for feed queries: all projects for a profile ordered by publication time
CREATE INDEX IF NOT EXISTS idx_portfolio_projects_profile_published
    ON portfolio_projects (portfolio_profile_id, published_at DESC);

-- -------------------------
-- TABLE: portfolio_project_images
-- -------------------------
-- Images attached to a project, categorised by kind.
-- display_order controls gallery presentation order.
-- Cascade delete removes images when the parent project is deleted.
-- -------------------------
CREATE TABLE IF NOT EXISTS portfolio_project_images (
    id            uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id    uuid        NOT NULL REFERENCES portfolio_projects(id) ON DELETE CASCADE,
    image_path    text        NOT NULL,
    caption       text,
    kind          text        NOT NULL DEFAULT 'gallery'
                              CHECK (kind IN ('gallery', 'before', 'after', 'progress')),
    display_order int         NOT NULL DEFAULT 0,
    created_at    timestamptz NOT NULL DEFAULT now()
);

-- Index to fetch images for a project in display order
CREATE INDEX IF NOT EXISTS idx_portfolio_project_images_project_id
    ON portfolio_project_images (project_id, display_order);

-- -------------------------
-- TABLE: portfolio_progress_updates
-- -------------------------
-- Timestamped log of project progress, including photos and optional status
-- transitions. author_id must match the portfolio owner (enforced by RLS).
-- -------------------------
CREATE TABLE IF NOT EXISTS portfolio_progress_updates (
    id               uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id       uuid        NOT NULL REFERENCES portfolio_projects(id) ON DELETE CASCADE,
    author_id        uuid        NOT NULL REFERENCES profiles(id),
    body             text        NOT NULL,
    photos           text[],
    status_after     text        CHECK (status_after IN ('planning', 'in_progress', 'completed', 'archived')),
    progress_percent int         CHECK (progress_percent BETWEEN 0 AND 100),
    created_at       timestamptz NOT NULL DEFAULT now()
);

-- Index for timeline display: all updates for a project in chronological order
CREATE INDEX IF NOT EXISTS idx_portfolio_progress_updates_project_created
    ON portfolio_progress_updates (project_id, created_at);

-- =============================================================================
-- ROW-LEVEL SECURITY
-- =============================================================================

-- portfolio_profiles ----------------------------------------------------
ALTER TABLE portfolio_profiles ENABLE ROW LEVEL SECURITY;

-- Owner: full CRUD
CREATE POLICY portfolio_profiles_owner_all
    ON portfolio_profiles
    FOR ALL
    TO authenticated
    USING     (user_id = auth.uid())
    WITH CHECK (user_id = auth.uid());

-- Public: read rows where visibility is 'public'
CREATE POLICY portfolio_profiles_public_read
    ON portfolio_profiles
    FOR SELECT
    TO public
    USING (visibility = 'public');

-- portfolio_projects ----------------------------------------------------
ALTER TABLE portfolio_projects ENABLE ROW LEVEL SECURITY;

-- Owner: full CRUD (joins through portfolio_profiles to verify ownership)
CREATE POLICY portfolio_projects_owner_all
    ON portfolio_projects
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM portfolio_profiles pp
            WHERE pp.id = portfolio_projects.portfolio_profile_id
              AND pp.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM portfolio_profiles pp
            WHERE pp.id = portfolio_projects.portfolio_profile_id
              AND pp.user_id = auth.uid()
        )
    );

-- Public: read projects where both project and parent profile are public
CREATE POLICY portfolio_projects_public_read
    ON portfolio_projects
    FOR SELECT
    TO public
    USING (
        visibility = 'public'
        AND EXISTS (
            SELECT 1 FROM portfolio_profiles pp
            WHERE pp.id = portfolio_projects.portfolio_profile_id
              AND pp.visibility = 'public'
        )
    );

-- portfolio_project_images ----------------------------------------------
ALTER TABLE portfolio_project_images ENABLE ROW LEVEL SECURITY;

-- Owner: full CRUD (double-join: image → project → profile → user)
CREATE POLICY portfolio_project_images_owner_all
    ON portfolio_project_images
    FOR ALL
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM portfolio_projects proj
            JOIN portfolio_profiles pp ON pp.id = proj.portfolio_profile_id
            WHERE proj.id = portfolio_project_images.project_id
              AND pp.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM portfolio_projects proj
            JOIN portfolio_profiles pp ON pp.id = proj.portfolio_profile_id
            WHERE proj.id = portfolio_project_images.project_id
              AND pp.user_id = auth.uid()
        )
    );

-- Public: read images where both parent project and profile are public
CREATE POLICY portfolio_project_images_public_read
    ON portfolio_project_images
    FOR SELECT
    TO public
    USING (
        EXISTS (
            SELECT 1
            FROM portfolio_projects proj
            JOIN portfolio_profiles pp ON pp.id = proj.portfolio_profile_id
            WHERE proj.id = portfolio_project_images.project_id
              AND proj.visibility = 'public'
              AND pp.visibility  = 'public'
        )
    );

-- portfolio_progress_updates --------------------------------------------
ALTER TABLE portfolio_progress_updates ENABLE ROW LEVEL SECURITY;

-- Owner: full CRUD (author_id check covers insert; project ownership covers
-- updates and deletes on existing rows)
CREATE POLICY portfolio_progress_updates_owner_all
    ON portfolio_progress_updates
    FOR ALL
    TO authenticated
    USING (
        author_id = auth.uid()
        OR EXISTS (
            SELECT 1
            FROM portfolio_projects proj
            JOIN portfolio_profiles pp ON pp.id = proj.portfolio_profile_id
            WHERE proj.id = portfolio_progress_updates.project_id
              AND pp.user_id = auth.uid()
        )
    )
    WITH CHECK (
        author_id = auth.uid()
    );

-- Public: read updates where the parent project and profile are public
CREATE POLICY portfolio_progress_updates_public_read
    ON portfolio_progress_updates
    FOR SELECT
    TO public
    USING (
        EXISTS (
            SELECT 1
            FROM portfolio_projects proj
            JOIN portfolio_profiles pp ON pp.id = proj.portfolio_profile_id
            WHERE proj.id = portfolio_progress_updates.project_id
              AND proj.visibility = 'public'
              AND pp.visibility  = 'public'
        )
    );
