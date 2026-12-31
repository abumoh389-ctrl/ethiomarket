-- =============================================================================
-- Migration 007: Photo Posts (PhotoScroll feed content)
-- Affected tables: likes (constraint extended), content_views (constraint
--                  extended), photo_posts, photo_post_images, hashtags,
--                  post_hashtags (all created)
-- Requirements: 2.1–2.7, 6.1–6.3
-- Status: ⚠️ AWAITING APPROVAL — NOT EXECUTED
-- Apply after: 006_usernames.sql
-- =============================================================================

-- -------------------------
-- 1. Extend polymorphic engagement tables with the photo_post type
-- -------------------------
-- The CHECK domains created in migration 001 enumerated the pre-photo content
-- types. Recreate them (idempotently) with 'photo_post' appended so likes and
-- deduplicated content_views rows can reference photo posts.
-- -------------------------
ALTER TABLE likes DROP CONSTRAINT IF EXISTS likes_item_type_check;

ALTER TABLE likes ADD CONSTRAINT likes_item_type_check
    CHECK (item_type IN (
        'product',
        'worker_service',
        'daily_job',
        'organization_job',
        'portfolio_project',
        'portfolio_update',
        'photo_post'
    ));

ALTER TABLE content_views DROP CONSTRAINT IF EXISTS chk_content_views_item_type;

ALTER TABLE content_views ADD CONSTRAINT chk_content_views_item_type
    CHECK (item_type IN (
        'product',
        'worker_service',
        'daily_job',
        'organization_job',
        'portfolio_project',
        'portfolio_update',
        'photo_post',
        'profile'
    ));

-- -------------------------
-- 2. TABLE: photo_posts
-- -------------------------
-- One row per photo post. Category domain mirrors CATEGORY values in
-- backend/src/lib/postInputValidator.js; caption length bound (2200) mirrors
-- MAX_CAPTION_LENGTH in the same validator. Denormalised *_count columns are
-- engagement aggregates maintained by the service layer / triggers.
--
-- updated_at TRIGGER NOTE: updated_at defaults to now() and is expected to be
-- refreshed by an ON UPDATE trigger (set updated_at = now() on every UPDATE).
-- The trigger is intentionally NOT created here; it is registered by the
-- platform's trigger migration once the photo write path is finalised, so this
-- migration stays purely structural.
-- -------------------------
CREATE TABLE IF NOT EXISTS photo_posts (
    id                uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id         uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    caption           text        CHECK (char_length(caption) <= 2200),
    category          text        NOT NULL CHECK (category IN (
                                      'humor',
                                      'motivation',
                                      'education',
                                      'nature',
                                      'photography',
                                      'daily-life',
                                      'food',
                                      'professional',
                                      'business',
                                      'other'
                                  )),
    visibility        text        NOT NULL DEFAULT 'public'
                                  CHECK (visibility IN ('public', 'followers', 'private')),
    moderation_status text        NOT NULL DEFAULT 'approved'
                                  CHECK (moderation_status IN ('pending', 'approved', 'rejected', 'removed')),
    like_count        int         NOT NULL DEFAULT 0,
    comment_count     int         NOT NULL DEFAULT 0,
    save_count        int         NOT NULL DEFAULT 0,
    share_count       int         NOT NULL DEFAULT 0,
    repost_count      int         NOT NULL DEFAULT 0,
    view_count        int         NOT NULL DEFAULT 0,
    downloads_enabled boolean     NOT NULL DEFAULT true,
    location_text     text,
    published_at      timestamptz NOT NULL DEFAULT now(),
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_photo_posts_author_published
    ON photo_posts (author_id, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_photo_posts_category_published
    ON photo_posts (category, published_at DESC);

CREATE INDEX IF NOT EXISTS idx_photo_posts_moderation_published
    ON photo_posts (moderation_status, published_at DESC);

-- -------------------------
-- 3. TABLE: photo_post_images
-- -------------------------
-- Per-post image metadata. UNIQUE (post_id, display_order) keeps the carousel
-- ordering strict — no two images of one post can claim the same slot.
-- -------------------------
CREATE TABLE IF NOT EXISTS photo_post_images (
    id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id        uuid        NOT NULL REFERENCES photo_posts(id) ON DELETE CASCADE,
    storage_path   text        NOT NULL,
    display_order  int         NOT NULL DEFAULT 0,
    width          int,
    height         int,
    mime_type      text,
    thumbnail_path text,
    created_at     timestamptz NOT NULL DEFAULT now(),

    CONSTRAINT uq_photo_post_images_slot UNIQUE (post_id, display_order)
);

CREATE INDEX IF NOT EXISTS idx_photo_post_images_post_id
    ON photo_post_images (post_id);

-- -------------------------
-- 4. TABLE: hashtags
-- -------------------------
-- Global tag dictionary. `tag` is stored in the normalised form produced by
-- backend/src/lib/hashtagNormaliser.js (lowercase, '#' stripped); the length
-- bound mirrors MAX_TAG_LENGTH (50). post_count is an aggregate maintained by
-- the service layer when post_hashtags rows change.
-- -------------------------
CREATE TABLE IF NOT EXISTS hashtags (
    id         uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
    tag        text        NOT NULL UNIQUE
                            CHECK (char_length(tag) BETWEEN 1 AND 50),
    post_count int         NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hashtags_tag
    ON hashtags (tag);

-- -------------------------
-- 5. TABLE: post_hashtags
-- -------------------------
-- Join table between posts and tags. The composite primary key makes the
-- (post_id, hashtag_id) pair unique, so a post cannot attach the same tag
-- twice. The per-post maximum of 30 tags (MAX_TAGS_PER_POST in
-- hashtagNormaliser.js) is enforced at the application boundary.
-- -------------------------
CREATE TABLE IF NOT EXISTS post_hashtags (
    post_id    uuid NOT NULL REFERENCES photo_posts(id) ON DELETE CASCADE,
    hashtag_id uuid NOT NULL REFERENCES hashtags(id)   ON DELETE CASCADE,

    CONSTRAINT pk_post_hashtags PRIMARY KEY (post_id, hashtag_id)
);

CREATE INDEX IF NOT EXISTS idx_post_hashtags_hashtag_id
    ON post_hashtags (hashtag_id);

-- =============================================================================
-- ROW-LEVEL SECURITY
-- =============================================================================

-- photo_posts ------------------------------------------------------------
ALTER TABLE photo_posts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS photo_posts_insert_own   ON photo_posts;
DROP POLICY IF EXISTS photo_posts_update_own  ON photo_posts;
DROP POLICY IF EXISTS photo_posts_delete_own  ON photo_posts;
DROP POLICY IF EXISTS photo_posts_select_public ON photo_posts;
DROP POLICY IF EXISTS photo_posts_select_own  ON photo_posts;

-- Owner-write: only the author may create or modify their posts.
CREATE POLICY photo_posts_insert_own
    ON photo_posts
    FOR INSERT
    TO authenticated
    WITH CHECK (author_id = auth.uid());

CREATE POLICY photo_posts_update_own
    ON photo_posts
    FOR UPDATE
    TO authenticated
    USING (author_id = auth.uid())
    WITH CHECK (author_id = auth.uid());

CREATE POLICY photo_posts_delete_own
    ON photo_posts
    FOR DELETE
    TO authenticated
    USING (author_id = auth.uid());

-- Public-read: unauthenticated feed browsing sees approved public posts only.
CREATE POLICY photo_posts_select_public
    ON photo_posts
    FOR SELECT
    TO public
    USING (visibility = 'public' AND moderation_status = 'approved');

-- Authors can always read their own posts, including pending/rejected ones.
CREATE POLICY photo_posts_select_own
    ON photo_posts
    FOR SELECT
    TO authenticated
    USING (author_id = auth.uid());

-- photo_post_images --------------------------------------------------------
ALTER TABLE photo_post_images ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS photo_post_images_select_public ON photo_post_images;
DROP POLICY IF EXISTS photo_post_images_select_own    ON photo_post_images;
DROP POLICY IF EXISTS photo_post_images_insert_own   ON photo_post_images;
DROP POLICY IF EXISTS photo_post_images_delete_own    ON photo_post_images;

CREATE POLICY photo_post_images_select_public
    ON photo_post_images
    FOR SELECT
    TO public
    USING (
        EXISTS (
            SELECT 1 FROM photo_posts p
            WHERE p.id = photo_post_images.post_id
              AND p.visibility = 'public'
              AND p.moderation_status = 'approved'
        )
    );

CREATE POLICY photo_post_images_select_own
    ON photo_post_images
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM photo_posts p
            WHERE p.id = photo_post_images.post_id
              AND p.author_id = auth.uid()
        )
    );

CREATE POLICY photo_post_images_insert_own
    ON photo_post_images
    FOR INSERT
    TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM photo_posts p
            WHERE p.id = photo_post_images.post_id
              AND p.author_id = auth.uid()
        )
    );

CREATE POLICY photo_post_images_update_own
    ON photo_post_images
    FOR UPDATE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM photo_posts p
            WHERE p.id = photo_post_images.post_id
              AND p.author_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1 FROM photo_posts p
            WHERE p.id = photo_post_images.post_id
              AND p.author_id = auth.uid()
        )
    );

CREATE POLICY photo_post_images_delete_own
    ON photo_post_images
    FOR DELETE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM photo_posts p
            WHERE p.id = photo_post_images.post_id
              AND p.author_id = auth.uid()
        )
    );

-- hashtags / post_hashtags ---------------------------------------------------
-- Tag data is derived from public post captions; readable by everyone,
-- writable only by the service role (writes happen inside post creation).
ALTER TABLE hashtags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS hashtags_select_public ON hashtags;
CREATE POLICY hashtags_select_public
    ON hashtags
    FOR SELECT
    TO public
    USING (true);

ALTER TABLE post_hashtags ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS post_hashtags_select_public ON post_hashtags;
CREATE POLICY post_hashtags_select_public
    ON post_hashtags
    FOR SELECT
    TO public
    USING (
        EXISTS (
            SELECT 1 FROM photo_posts p
            WHERE p.id = post_hashtags.post_id
              AND p.visibility = 'public'
              AND p.moderation_status = 'approved'
        )
    );
