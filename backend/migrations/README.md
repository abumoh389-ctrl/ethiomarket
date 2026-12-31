# EthioMarket Database Migrations

> ## ⚠️ AWAITING APPROVAL
>
> **None of these migrations have been executed against any database.**
> Run them only after receiving explicit written approval.
> Apply them in ascending numeric order (001 → 005).
> Roll back in reverse order (005 → 001) using the paired `_rollback.sql` files.

---

## Overview

| File | Purpose | Status |
|------|---------|--------|
| `001_social_engagement.sql` | Creates `follows`, `likes`, `content_views`, `view_counts` | Prepared, not executed |
| `001_social_engagement_rollback.sql` | Reverses migration 001 | Prepared, not executed |
| `002_portfolio.sql` | Creates `portfolio_profiles`, `portfolio_projects`, `portfolio_project_images`, `portfolio_progress_updates` | Prepared, not executed |
| `002_portfolio_rollback.sql` | Reverses migration 002 | Prepared, not executed |
| `003_alerts_and_settings.sql` | Creates `job_alerts`; extends `user_settings` with notification-preference and visibility columns | Prepared, not executed |
| `003_alerts_and_settings_rollback.sql` | Reverses migration 003 | Prepared, not executed |
| `004_notifications.sql` | Extends `notifications` with actor/category/target/event-key/read-at columns and deduplication indexes | Prepared, not executed |
| `004_notifications_rollback.sql` | Reverses migration 004 | Prepared, not executed |
| `005_views_and_triggers.sql` | Creates `public_profiles`, `portfolio_discovery`, analytics views, `get_following_feed` function, and notification fan-out triggers | Prepared, not executed |
| `005_views_and_triggers_rollback.sql` | Reverses migration 005 | Prepared, not executed |

---

## Migration 001 — Social Engagement

**File:** `001_social_engagement.sql`
**Requirements:** 9.1, 9.2, 13.2, 13.5, 21.1, 21.4

### Tables Affected

#### `follows` (created)
| Column | Type | Notes |
|--------|------|-------|
| `id` | `uuid` PK | `gen_random_uuid()` default |
| `follower_id` | `uuid NOT NULL` | FK → `profiles(id)` ON DELETE CASCADE |
| `followed_id` | `uuid NOT NULL` | FK → `profiles(id)` ON DELETE CASCADE |
| `created_at` | `timestamptz NOT NULL` | `now()` default |

**Constraints:**
- `UNIQUE (follower_id, followed_id)` — one relationship per ordered pair
- `CHECK (follower_id <> followed_id)` — prevents self-follows

**Indexes:**
- `idx_follows_follower_id ON follows(follower_id)` — "who does X follow?"
- `idx_follows_followed_id ON follows(followed_id)` — "who follows X?"

**Foreign keys:**
- `follower_id → profiles(id)` CASCADE DELETE
- `followed_id → profiles(id)` CASCADE DELETE

#### `likes` (created)
| Column | Type | Notes |
|--------|------|-------|
| `id` | `uuid` PK | |
| `user_id` | `uuid NOT NULL` | FK → `profiles(id)` CASCADE |
| `item_type` | `text NOT NULL` | CHECK: `product`, `worker_service`, `daily_job`, `organization_job`, `portfolio_project`, `portfolio_update` |
| `item_id` | `uuid NOT NULL` | Polymorphic reference |
| `created_at` | `timestamptz NOT NULL` | |

**Constraints:**
- `UNIQUE (user_id, item_type, item_id)` — one like per user per item

**Indexes:**
- `idx_likes_item ON likes(item_type, item_id)` — per-item count queries

#### `content_views` (created)
| Column | Type | Notes |
|--------|------|-------|
| `id` | `uuid` PK | |
| `viewer_id` | `uuid NULL` | FK → `profiles(id)` ON DELETE SET NULL; null = anonymous |
| `viewer_key` | `text NOT NULL` | Hashed identifier enabling deduplication for guests |
| `item_type` | `text NOT NULL` | CHECK: same domain as likes plus `profile` |
| `item_id` | `uuid NOT NULL` | |
| `viewed_date` | `date NOT NULL` | Date window for daily deduplication |
| `created_at` | `timestamptz NOT NULL` | |

**Constraints:**
- `UNIQUE (viewer_key, item_type, item_id, viewed_date)` — one view record per viewer per item per day

**Indexes:**
- `idx_content_views_item ON content_views(item_type, item_id)` — per-item aggregation
- `idx_content_views_viewer_id ON content_views(viewer_id)` — viewer history

#### `view_counts` (created)
| Column | Type | Notes |
|--------|------|-------|
| `item_type` | `text NOT NULL` | Part of composite PK |
| `item_id` | `uuid NOT NULL` | Part of composite PK |
| `total_views` | `bigint NOT NULL` | Maintained by trigger |
| `unique_viewers` | `bigint NOT NULL` | Maintained by trigger |
| `updated_at` | `timestamptz NOT NULL` | |

### RLS Policies (Migration 001)

| Table | Policy | Role | Action | Rule |
|-------|--------|------|--------|------|
| `follows` | `follows_insert_own` | `authenticated` | INSERT | `follower_id = auth.uid()` |
| `follows` | `follows_delete_own` | `authenticated` | DELETE | `follower_id = auth.uid()` |
| `follows` | `follows_select_public` | `public` | SELECT | `true` |
| `likes` | `likes_insert_own` | `authenticated` | INSERT | `user_id = auth.uid()` |
| `likes` | `likes_update_own` | `authenticated` | UPDATE | `user_id = auth.uid()` |
| `likes` | `likes_delete_own` | `authenticated` | DELETE | `user_id = auth.uid()` |
| `likes` | `likes_select_public` | `public` | SELECT | `true` |
| `content_views` | `content_views_insert_authenticated` | `authenticated` | INSERT | `viewer_id = auth.uid()` |
| `content_views` | `content_views_insert_anon` | `anon` | INSERT | `viewer_id IS NULL` |
| `content_views` | `content_views_select_own` | `authenticated` | SELECT | `viewer_id = auth.uid()` |
| `view_counts` | `view_counts_select_public` | `public` | SELECT | `true` |

**Security explanation:** Follows and likes are publicly readable so follower counts and engagement counts can be displayed without authentication. All writes are strictly scoped to the authenticated caller's own id. Anonymous view recording is permitted (viewer_id = null) to track content reach without requiring sign-in; the daily `viewer_key` deduplication window prevents inflation. Direct writes to `view_counts` are denied to all client roles; only the trigger function (running as SECURITY DEFINER at the service role) may update counts.

### Rollback (Migration 001)
Run `001_social_engagement_rollback.sql`. Drops `view_counts`, `content_views`, `likes`, `follows` in that order (reverse dependency order). Data in these tables is permanently deleted.

---

## Migration 002 — Portfolio System

**File:** `002_portfolio.sql`
**Requirements:** 5.1, 5.4, 6.1, 6.2, 6.5, 7.1, 7.2, 8.3

### Tables Affected

#### `portfolio_profiles` (created)
One portfolio profile per worker. Linked 1-to-1 with `profiles` via `user_id UNIQUE`.

Key columns: `profession`, `professional_title`, `biography`, `experience_years` (CHECK ≥ 0), `skills text[]`, `qualifications text[]`, `certificates text[]`, `languages text[]`, `services_offered text[]`, `availability` (CHECK: `available|busy|unavailable`), `region`, `city`, `working_location`, `contact_preference`, `visibility` (CHECK: `public|followers|private`, default `public`), `phone_visibility` (default `private`).

**Foreign keys:** `user_id → profiles(id)` CASCADE DELETE

#### `portfolio_projects` (created)
Belongs to a `portfolio_profiles` row.

Key columns: `title`, `description`, `category`, `cover_image_path`, `location`, `start_date`, `completion_date`, `status` (CHECK: `planning|in_progress|completed|archived`, default `planning`), `progress_percent` (CHECK 0–100), `visibility` (CHECK: `public|followers|private`, default `public`), `published_at`.

**Indexes:** `(portfolio_profile_id, published_at DESC)` for feed ordering.

**Foreign keys:** `portfolio_profile_id → portfolio_profiles(id)` CASCADE DELETE

#### `portfolio_project_images` (created)
Key columns: `image_path`, `caption`, `kind` (CHECK: `gallery|before|after|progress`, default `gallery`), `display_order` (default 0).

**Foreign keys:** `project_id → portfolio_projects(id)` CASCADE DELETE

#### `portfolio_progress_updates` (created)
Key columns: `body`, `photos text[]`, `status_after` (same domain as project status), `progress_percent`.

**Foreign keys:**
- `project_id → portfolio_projects(id)` CASCADE DELETE
- `author_id → profiles(id)` (no cascade — update survives author account changes)

### RLS Policies (Migration 002)

All four tables follow the same pattern: owner has full CRUD (WHERE `user_id = auth.uid()` or via join to portfolio_profiles); public read is scoped to rows where both the portfolio profile and the project have `visibility = 'public'`.

**Security explanation:** Portfolio content is private by default. The `visibility` check at both the portfolio-profile and project level means workers explicitly opt individual projects into public view. The cascade hierarchy means deleting a portfolio profile removes all its projects, images, and updates atomically, so no orphaned data can persist after account deletion.

### Rollback (Migration 002)
Run `002_portfolio_rollback.sql`. Drops `portfolio_progress_updates`, `portfolio_project_images`, `portfolio_projects`, `portfolio_profiles` in that order. Must be run before migration 005 rollback because the views in 005 join against these tables.

---

## Migration 003 — Job Alerts and Settings Extensions

**File:** `003_alerts_and_settings.sql`
**Requirements:** 11.5, 12.1, 16.3, 16.4, 21.1

### Tables Affected

#### `job_alerts` (created)
| Column | Type | Notes |
|--------|------|-------|
| `id` | `uuid` PK | |
| `user_id` | `uuid NOT NULL` | FK → `profiles(id)` CASCADE DELETE |
| `name` | `text NOT NULL` | User-defined alert name |
| `profession` | `text[]` | Matched profession tags |
| `category` | `text[]` | Matched category tags |
| `location` | `text` | Location filter |
| `organization_id` | `uuid` | FK → `profiles(id)` (optional org filter) |
| `job_type` | `text[]` | e.g. `full_time`, `part_time` |
| `enabled` | `boolean` | default `true` |
| `created_at` | `timestamptz` | |
| `updated_at` | `timestamptz` | |

**Foreign keys:** `user_id → profiles(id)` CASCADE DELETE; `organization_id → profiles(id)` (nullable)

#### `user_settings` (extended — existing table)
Added boolean columns (all default `true`):
`notify_followers`, `notify_likes`, `notify_followed_posts`, `notify_portfolio_updates`, `notify_completed_projects`, `notify_daily_jobs`, `notify_organization_jobs`, `notify_messages`, `notify_reviews`

Added visibility columns:
`profile_visibility` (CHECK: `public|private`, default `public`), `phone_visibility` (CHECK: `public|private`, default `private`)

All additions use `ADD COLUMN IF NOT EXISTS` to preserve re-entrancy.

### RLS Policies (Migration 003)
`job_alerts`: owner-only CRUD — all operations gated on `user_id = auth.uid()`.
`user_settings`: inherits existing owner-only policy (no new policies needed).

**Security explanation:** Alert configurations and notification preferences are personal data. Owner-only RLS means a user cannot read or modify another user's alert rules or notification settings, even with a valid session token. The `notify_*` defaults being `true` means users receive notifications without having to configure anything, and can opt out individually.

### Rollback (Migration 003)
Run `003_alerts_and_settings_rollback.sql`. Drops `job_alerts`; drops each added column from `user_settings` with `DROP COLUMN IF EXISTS`. Must be run before migration 005 rollback because trigger functions read `user_settings.notify_*` columns.

---

## Migration 004 — Notifications Table Extensions

**File:** `004_notifications.sql`
**Requirements:** 11.1, 11.2, 11.3, 11.4, 1.3

### Tables Affected

#### `notifications` (extended — existing table)

Added columns (all use `ADD COLUMN IF NOT EXISTS`):

| Column | Type | Notes |
|--------|------|-------|
| `actor_id` | `uuid` | FK → `profiles(id)` ON DELETE SET NULL — the profile that caused this notification |
| `category` | `text` | Event category: `new_follower`, `new_like`, `new_post`, `portfolio_update`, `job_alert` |
| `target_type` | `text` | Content type the notification links to |
| `target_id` | `uuid` | UUID of the target content row |
| `event_key` | `text` | Deterministic deduplication key, e.g. `like:product:abc:def` |
| `read_at` | `timestamptz` | Timestamp of explicit read; NULL = unread |

**Foreign keys:**
- `actor_id → profiles(id)` ON DELETE SET NULL — notification row survives actor deletion; actor_id becomes null

### Indexes (Migration 004)

| Name | Definition | Purpose |
|------|------------|---------|
| `uq_notifications_user_event_key` | `UNIQUE (user_id, event_key) WHERE event_key IS NOT NULL` | Deduplication — trigger inserts use `ON CONFLICT DO NOTHING` |
| `idx_notifications_user_created` | `(user_id, created_at DESC)` | Paginated per-user notification listing |
| `idx_notifications_user_unread` | `(user_id) WHERE is_read = false` | Unread-count badge query |

### RLS Policies (Migration 004)
No new policies. The existing `notifications` RLS policies (owner-read, owner-write for mark-read) continue to work without change because they filter on `user_id`, which is unmodified.

**Security explanation:** The partial unique index on `(user_id, event_key) WHERE event_key IS NOT NULL` enforces deduplication at the database level, complementing the `ON CONFLICT DO NOTHING` in trigger functions. This means even if a trigger is invoked multiple times for the same logical event (e.g., due to a replay), the recipient's notification inbox never accumulates duplicates. The `actor_id` SET NULL cascade means deleting a user account does not cascade-delete notifications addressed to others.

### Rollback (Migration 004)
**Prerequisites:** Run `005_views_and_triggers_rollback.sql` first, because the trigger functions defined in 005 reference the columns added here. Attempting to drop these columns while dependent triggers exist will fail.

Run `004_notifications_rollback.sql`:
1. Drops `uq_notifications_user_event_key`, `idx_notifications_user_created`, `idx_notifications_user_unread`.
2. Drops columns `actor_id`, `category`, `target_type`, `target_id`, `event_key`, `read_at` from `notifications`.

The existing table structure, its data, and original policies are unaffected.

---

## Migration 005 — Views, Functions, and Notification Triggers

**File:** `005_views_and_triggers.sql`
**Requirements:** 7.3, 10.1, 10.2, 11.1, 11.2, 12.2, 12.4, 14.1, 14.2, 15.1, 16.2, 18.1

### Views Created

#### `public_profiles`
Safe public projection of `profiles` joined with `portfolio_profiles` and `user_settings`.

**Columns exposed:** `id`, `full_name`, `avatar_path`, `bio`, `region`, `city`, `is_verified`, `phone` (NULL unless `user_settings.phone_visibility = 'public'`), `profession`, `professional_title`, `portfolio_visibility`, `profile_visibility`.

**Purpose:** Centralises phone-privacy logic so every surface (feed, search, public profile page, analytics) reads the same view rather than duplicating the CASE expression. Mirrors the existing `seller_phone_visibility` join pattern in `products_feed`.

**Security explanation:** Phone numbers are private by default. The CASE expression inside the view ensures the phone column is set to NULL for any profile that has not explicitly opted in, so even if a frontend query selects `*` from this view, private phone numbers cannot leak. This satisfies Requirements 3.2, 16.2, and 15.4.

#### `portfolio_discovery`
Filterable listing of public portfolios with aggregated completed-project counts.

**Columns:** All `portfolio_profiles` fields (excluding private rows via `WHERE pp.visibility = 'public'`), `full_name`, `avatar_path` from `profiles`, `project_count` (count of `completed` + `public` portfolio projects).

**Security explanation:** `WHERE pp.visibility = 'public'` in the view definition means workers on `followers` or `private` visibility never appear in discovery listings.

#### Analytics views (`product_analytics`, `worker_service_analytics`, `daily_job_analytics`, `portfolio_project_analytics`, `profile_analytics`)
Each view joins a content table with `view_counts` and an aggregated `likes` subquery to present ownership-grouped engagement statistics.

**Security explanation:** These views are SECURITY INVOKER (the default). A user querying `product_analytics` sees only the rows that the RLS policies on `products` and `view_counts` permit for their session — in practice, only their own products. The `view_counts` SELECT public policy means counts themselves are always readable; only the ownership join to the content table restricts which items are visible.

### Functions Created

#### `get_following_feed(p_user_id uuid, p_limit int, p_cursor timestamptz)`
Returns a time-ordered union of recent public content from `products`, `worker_services`, `jobs`, `job_posts`, `portfolio_projects`, and `portfolio_progress_updates` for all accounts followed by `p_user_id`. Supports keyset pagination via `p_cursor` (a `timestamptz`).

Declared `SECURITY INVOKER STABLE` — it runs as the calling role, so the caller's RLS policies on `follows` and content tables are enforced automatically.

#### `notify_new_content()` — trigger function
Fires AFTER INSERT on `products`, `worker_services`, `jobs`, `job_posts`, `portfolio_projects`, `portfolio_progress_updates`. Looks up the posting user's followers, filters by `user_settings.notify_followed_posts` (defaults to `true`), and inserts one notification per eligible follower using `ON CONFLICT (user_id, event_key) DO NOTHING`.

Declared `SECURITY DEFINER` — runs as the function owner (service role) so it can read `follows` and `user_settings` across all users regardless of the caller's RLS context. The function performs no writes beyond the `notifications` table.

#### `notify_like()` — trigger function
Fires AFTER INSERT on `likes`. Resolves content owner by `item_type`, skips self-likes, checks `user_settings.notify_likes`, then inserts one notification. `event_key = 'like:<type>:<item_id>:<liker_id>'`.

Declared `SECURITY DEFINER` for the same cross-user read reason as `notify_new_content`.

#### `notify_follow()` — trigger function
Fires AFTER INSERT on `follows`. Checks `user_settings.notify_followers` for the followed user, then inserts one notification. `event_key = 'follow:<follower_id>:<followed_id>'`.

Declared `SECURITY DEFINER`.

### Triggers Created

| Trigger name | Table | Timing | Function called |
|---|---|---|---|
| `trg_notify_products` | `products` | AFTER INSERT | `notify_new_content()` |
| `trg_notify_worker_services` | `worker_services` | AFTER INSERT | `notify_new_content()` |
| `trg_notify_jobs` | `jobs` | AFTER INSERT | `notify_new_content()` |
| `trg_notify_job_posts` | `job_posts` | AFTER INSERT | `notify_new_content()` |
| `trg_notify_portfolio_projects` | `portfolio_projects` | AFTER INSERT | `notify_new_content()` |
| `trg_notify_portfolio_progress_updates` | `portfolio_progress_updates` | AFTER INSERT | `notify_new_content()` |
| `trg_notify_likes` | `likes` | AFTER INSERT | `notify_like()` |
| `trg_notify_follows` | `follows` | AFTER INSERT | `notify_follow()` |

All triggers are created with `DROP TRIGGER IF EXISTS` before `CREATE TRIGGER` so the migration is re-entrant.

### RLS Policies (Migration 005)
No new RLS policies. All views and functions operate through the existing policies on their underlying tables.

**Security explanation:** `SECURITY DEFINER` trigger functions are the narrowest possible privilege escalation: they only read preferences and follow relationships to decide whom to notify, and they only write to `notifications`. They do not expose data to callers — they run server-side in response to writes, invisible to the client. The `SECURITY INVOKER` classification on `get_following_feed` and the analytics views ensures callers cannot see data beyond what their own session permits.

### Rollback (Migration 005)
**Prerequisites:** This must be rolled back BEFORE migration 004 rollback, because the trigger functions reference columns added by migration 004.

Run `005_views_and_triggers_rollback.sql`:
1. Drops all eight triggers with `DROP TRIGGER IF EXISTS`.
2. Drops `notify_new_content`, `notify_like`, `notify_follow` functions.
3. Drops `get_following_feed` function.
4. Drops `profile_analytics`, `portfolio_project_analytics`, `daily_job_analytics`, `worker_service_analytics`, `product_analytics`, `portfolio_discovery`, `public_profiles` views.

---

## Applying All Migrations

```bash
# Apply in order (requires psql and appropriate credentials):
psql "$DATABASE_URL" -f backend/migrations/001_social_engagement.sql
psql "$DATABASE_URL" -f backend/migrations/002_portfolio.sql
psql "$DATABASE_URL" -f backend/migrations/003_alerts_and_settings.sql
psql "$DATABASE_URL" -f backend/migrations/004_notifications.sql
psql "$DATABASE_URL" -f backend/migrations/005_views_and_triggers.sql
```

## Rolling Back All Migrations

```bash
# Roll back in reverse order:
psql "$DATABASE_URL" -f backend/migrations/005_views_and_triggers_rollback.sql
psql "$DATABASE_URL" -f backend/migrations/004_notifications_rollback.sql
psql "$DATABASE_URL" -f backend/migrations/003_alerts_and_settings_rollback.sql
psql "$DATABASE_URL" -f backend/migrations/002_portfolio_rollback.sql
psql "$DATABASE_URL" -f backend/migrations/001_social_engagement_rollback.sql
```

> **Reminder:** None of the above commands should be run until explicit approval is granted. These migrations create, alter, and in rollback drop tables and production data permanently.

---

## Migrations 006–010 — PhotoScroll Usernames, Photo Feed, Interactions, Recommendation, Moderation

> ### ⚠️ AWAITING APPROVAL — NOT EXECUTED
>
> **Migrations 006 through 010 have not been executed against any database.**
> They extend the apply order to `001 → 010` and the rollback order to `010 → 001`.
> Each entry below lists its purpose, affected tables/columns, paired rollback
> file, and security impact.

| File | Purpose | Status |
|------|---------|--------|
| `006_usernames.sql` | Adds `username` columns to `profiles`; creates `reserved_usernames` | ⚠️ AWAITING APPROVAL — NOT EXECUTED |
| `006_usernames_rollback.sql` | Reverses migration 006 | ⚠️ AWAITING APPROVAL — NOT EXECUTED |
| `007_photo_posts.sql` | Creates `photo_posts`, `photo_post_images`, `hashtags`, `post_hashtags`; extends `likes`/`content_views` CHECK domains with `photo_post` | ⚠️ AWAITING APPROVAL — NOT EXECUTED |
| `007_photo_posts_rollback.sql` | Reverses migration 007 | ⚠️ AWAITING APPROVAL — NOT EXECUTED |
| `008_photo_interactions.sql` | Creates `photo_comments`, `saves`, `reposts`, `mutes`, `recommendation_feedback` | ⚠️ AWAITING APPROVAL — NOT EXECUTED |
| `008_photo_interactions_rollback.sql` | Reverses migration 008 | ⚠️ AWAITING APPROVAL — NOT EXECUTED |
| `009_photo_recommendation.sql` | Creates `user_topic_preferences`, `post_scores` | ⚠️ AWAITING APPROVAL — NOT EXECUTED |
| `009_photo_recommendation_rollback.sql` | Reverses migration 009 | ⚠️ AWAITING APPROVAL — NOT EXECUTED |
| `010_photo_moderation.sql` | Extends `reports` with photo targets; creates `photo_moderation_actions` | ⚠️ AWAITING APPROVAL — NOT EXECUTED |
| `010_photo_moderation_rollback.sql` | Reverses migration 010 | ⚠️ AWAITING APPROVAL — NOT EXECUTED |

---

## Migration 006 — Usernames on Profiles — ⚠️ AWAITING APPROVAL — NOT EXECUTED

**File:** `006_usernames.sql` · **Rollback:** `006_usernames_rollback.sql`

**Purpose:** Introduces claimable usernames for photo-feed profile links and public handle lookups, with a database-enforced reserved list.

**Affected tables/columns:**
- `profiles` (extended): `username text` (normalised lowercase `[a-z0-9_]{3,30}` per `usernameValidator.js`), `username_set_at timestamptz` (change-rate limiting).
- `reserved_usernames` (created): `name` PK, `reason`, `created_at`; seeded with the 17 `RESERVED_NAMES` values (`admin`, `root`, `support`, `help`, `photoscroll`, `ethiomarket`, `moderator`, `system`, `official`, `staff`, `team`, `info`, `contact`, `feedback`, `security`, `abuse`, `legal`) with reason `reserved`.

**Indexes:** `idx_profiles_username_lower` — UNIQUE on `lower(username)` partial (`WHERE username IS NOT NULL`) for case-insensitive uniqueness; `idx_profiles_username` — plain index on `username` for exact/prefix lookups.

**Security impact:** Ownership rule is enforced by RLS: only the owning profile may update its username (`auth.uid() = id` policy `profiles_update_own_username`). Username reads ride the existing public SELECT policy on `profiles`, so handles resolve without authentication. `reserved_usernames` is public-read and read-only for every client role — only the service role can amend the reserved list — so impersonation handles such as `admin` can never be claimed even if application validation is bypassed. Unique partial index guarantees no two profiles share a handle in any casing.

---

## Migration 007 — Photo Posts — ⚠️ AWAITING APPROVAL — NOT EXECUTED

**File:** `007_photo_posts.sql` · **Rollback:** `007_photo_posts_rollback.sql` (drops `post_hashtags`, `hashtags`, `photo_post_images`, `photo_posts`; restores the migration-001 CHECK domains on `likes` and `content_views`).

**Purpose:** Core PhotoScroll content storage: posts, per-post image metadata, the global hashtag dictionary, and the post↔tag join table.

**Affected tables/columns:**
- `likes`, `content_views` (extended, constraint-level): CHECK `item_type` domains recreated with `photo_post` appended so likes and deduplicated views work for photo posts.
- `photo_posts` (created): `id` PK (`gen_random_uuid()`), `author_id → profiles(id)` CASCADE, `caption` (≤ 2200 chars, matching `MAX_CAPTION_LENGTH`), `category` CHECK across the ten values `humor, motivation, education, nature, photography, daily-life, food, professional, business, other`, `visibility` (`public|followers|private`, default `public`), `moderation_status` (`pending|approved|rejected|removed`, default `approved`), denormalised counters `like_count`, `comment_count`, `save_count`, `share_count`, `repost_count`, `view_count`, `downloads_enabled` (default `true`), `location_text`, `published_at`, `created_at`, `updated_at`. `updated_at` is intended to be refreshed by an ON UPDATE trigger; the trigger is registered by a later trigger migration, so this file stays structural.
- `photo_post_images` (created): `post_id → photo_posts(id)` CASCADE, `storage_path`, `display_order` (UNIQUE per `(post_id, display_order)`), `width`, `height`, `mime_type`, `thumbnail_path`, `created_at`.
- `hashtags` (created): `tag` UNIQUE with length bound 1–50 (matching `MAX_TAG_LENGTH`), `post_count`, `created_at`.
- `post_hashtags` (created): composite PK `(post_id, hashtag_id)`; both FKs CASCADE. The per-post 30-tag cap (`MAX_TAGS_PER_POST`) is enforced at the application boundary.

**Indexes:** `(author_id, published_at DESC)`, `(category, published_at DESC)`, `(moderation_status, published_at DESC)` on `photo_posts`; `(post_id)` on `photo_post_images`; `(tag)` on `hashtags`; `(hashtag_id)` on `post_hashtags`.

**Security impact:** Owner-write/public-read RLS. Inserts/updates/deletes on `photo_posts` are gated on `author_id = auth.uid()`; public SELECT returns only `visibility = 'public' AND moderation_status = 'approved'` rows while authors retain full read of their own rows, including pending/rejected ones. Image rows inherit post visibility via EXISTS subqueries against `photo_posts`. `hashtags` and `post_hashtags` are public-read; neither has client-write policies, so tag rows can only be written by the service role inside post creation.

---

## Migration 008 — Photo Interactions — ⚠️ AWAITING APPROVAL — NOT EXECUTED

**File:** `008_photo_interactions.sql` · **Rollback:** `008_photo_interactions_rollback.sql` (drops `recommendation_feedback`, `mutes`, `reposts`, `saves`, `photo_comments` in reverse dependency order).

**Purpose:** Engagement and preference actions on photo posts: threaded comments, saves, reposts, creator mutes, and explicit negative recommendation signals.

**Affected tables/columns (all created):**
- `photo_comments`: `post_id → photo_posts(id)` CASCADE, `author_id → profiles(id)` CASCADE, self-referencing `parent_id → photo_comments(id)` CASCADE for replies, `body` CHECK `char_length(body) BETWEEN 1 AND 1000`, `is_deleted` soft-delete flag, `created_at`, `updated_at`; indexes `(post_id, created_at)` and `(parent_id)`.
- `saves`: `user_id`, `post_id` (both CASCADE), `collection_name` default `'default'`, `created_at`, UNIQUE `(user_id, post_id)`.
- `reposts`: `user_id`, `original_post_id` (both CASCADE), optional `caption`, `created_at`, UNIQUE `(user_id, original_post_id)`.
- `mutes`: `muter_id`, `muted_id` (both CASCADE), `created_at`, UNIQUE `(muter_id, muted_id)`, CHECK `muter_id <> muted_id`.
- `recommendation_feedback`: `user_id`, `post_id` (both CASCADE), `signal` CHECK across `not_interested, hide, mute_creator, unfollow`, `created_at`, UNIQUE `(user_id, post_id, signal)` for idempotent upserts.

**Security impact:** Owner-only RLS throughout. Every write policy checks the acting column (`author_id` / `user_id` / `muter_id`) equals `auth.uid()`, and every personal table (saves, reposts, mutes, recommendation feedback) is SELECT-restricted to the owner — a user's saved posts, mute list, and "not interested" history are invisible to everyone else. The single public-read exception is `photo_comments`: comments on public approved posts are readable without authentication so guest feed pages can render threads; comment authors can additionally read their own comments on non-public posts.

---

## Migration 009 — Photo Recommendation Signals and Scores — ⚠️ AWAITING APPROVAL — NOT EXECUTED

**File:** `009_photo_recommendation.sql` · **Rollback:** `009_photo_recommendation_rollback.sql` (drops `post_scores`, then `user_topic_preferences`).

**Purpose:** Storage for the personalised photo feed: per-user category affinities and the materialised per-post ranking output.

**Affected tables/columns (both created):**
- `user_topic_preferences`: composite PK `(user_id, category)`, `user_id → profiles(id)` CASCADE, `weight numeric(5,4)` default `1.0` CHECK between 0 and 2 (0 suppresses a category, 2 maximally boosts it), `updated_at`.
- `post_scores`: `post_id` PK `→ photo_posts(id)` CASCADE, `score numeric(8,6)` default 0, component columns `freshness numeric(5,4)`, `quality numeric(5,4)`, `engagement_rate numeric(8,6)`, `scored_at`; index `idx_post_scores_score_desc` on `score DESC` for feed-order scans.

**Security impact:** `user_topic_preferences` is owner-only for all four operations — preference weights are personal behavioural data and cannot be read or altered by another session. `post_scores` is public-read ranking metadata only; it has no client-write policies, so recomputation runs exclusively as the service role and clients cannot inflate or suppress a post's ranking.

---

## Migration 010 — Photo Moderation — ⚠️ AWAITING APPROVAL — NOT EXECUTED

**File:** `010_photo_moderation.sql` · **Rollback:** `010_photo_moderation_rollback.sql` (drops the admin policies and `photo_moderation_actions`, then drops `reports.comment_id` and `reports.photo_post_id`).

**Purpose:** Wires photo posts and photo comments into the abuse-reporting flow and records an append-only audit log of moderation decisions.

**Affected tables/columns:**
- `reports` (extended): `photo_post_id uuid → photo_posts(id)` ON DELETE SET NULL and `comment_id uuid → photo_comments(id)` ON DELETE SET NULL. SET NULL preserves the report and its audit trail when reported content is deleted.
- `photo_moderation_actions` (created): `moderator_id → profiles(id)` ON DELETE SET NULL, `target_type` CHECK across `post, comment, user`, `target_id` (polymorphic), `action` CHECK across `approve, restrict, remove, warn, ban`, `reason`, `evidence jsonb`, `created_at`; indexes `(target_type, target_id)` and `(moderator_id, created_at DESC)`.

**Security impact:** Admin-only RLS. All four policies on `photo_moderation_actions` require an `admin` row in `user_roles` for `auth.uid()` — the same source of truth the backend `requireAdmin` middleware consults — so reporters and moderators' identities/evidence stay shielded from ordinary users. `reports` keeps its existing policies; the two new nullable target columns inherit them and change no visibility rules.

---

## Applying / Rolling Back Migrations 006–010 (when approved)

```bash
# Extend the forward pass (after 001–005):
psql "$DATABASE_URL" -f backend/migrations/006_usernames.sql
psql "$DATABASE_URL" -f backend/migrations/007_photo_posts.sql
psql "$DATABASE_URL" -f backend/migrations/008_photo_interactions.sql
psql "$DATABASE_URL" -f backend/migrations/009_photo_recommendation.sql
psql "$DATABASE_URL" -f backend/migrations/010_photo_moderation.sql

# Extend the reverse pass (before rolling back 005–001):
psql "$DATABASE_URL" -f backend/migrations/010_photo_moderation_rollback.sql
psql "$DATABASE_URL" -f backend/migrations/009_photo_recommendation_rollback.sql
psql "$DATABASE_URL" -f backend/migrations/008_photo_interactions_rollback.sql
psql "$DATABASE_URL" -f backend/migrations/007_photo_posts_rollback.sql
psql "$DATABASE_URL" -f backend/migrations/006_usernames_rollback.sql
```

> **Reminder (006–010):** These commands must not be run until explicit approval is granted. The photo migrations create tables and the rollbacks drop them and their data permanently.
