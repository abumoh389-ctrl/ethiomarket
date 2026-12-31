/**
 * dedupe.js — Notification recipient computation, preference intersection,
 * event-key deduplication, and view dedupe windowing.
 *
 * Dependency-free ES module. All functions are pure; no I/O is performed.
 *
 * Requirements satisfied:
 *   - 11.1  Notifications are delivered to eligible followers only.
 *   - 11.2  Duplicate notification rows for the same (user, event) are suppressed.
 *   - 11.5  Per-category notification preferences gate delivery.
 *   - 13.5  Repeated views within the daily dedupe window count as one.
 *
 * Design Properties addressed:
 *   - Property 5  Notification recipient exactness and deduplication.
 *   - Property 6  Preference suppression.
 *   - Property 8  View deduplication idempotence.
 */

// ---------------------------------------------------------------------------
// Notification categories
// ---------------------------------------------------------------------------

/**
 * Ordered list of all supported notification categories.
 *
 * Maps to the `notify_*` columns added to `user_settings` by migration
 * 003_alerts_and_settings.sql (Requirements 11.5).
 *
 * @type {string[]}
 */
export const NOTIFICATION_CATEGORIES = [
  "new_follower",
  "post_like",
  "followed_posts",
  "portfolio_updates",
  "completed_projects",
  "daily_jobs",
  "organization_jobs",
  "messages",
  "reviews",
  "job_alerts",
];

// ---------------------------------------------------------------------------
// Preference helpers
// ---------------------------------------------------------------------------

/**
 * Returns whether a given notification category is enabled in a preferences
 * object.
 *
 * Rules (Requirements 11.5 — Property 6):
 *   - A null/undefined preferences argument is treated as "all enabled" so
 *     that users who have never touched settings still receive notifications.
 *   - An explicit boolean value for the category is honoured directly.
 *   - A missing key for a known or unknown category defaults to enabled.
 *
 * @param {Object|null|undefined} preferences - User notification preferences.
 *   Keys follow the category names; values are booleans.
 * @param {string} category - One of {@link NOTIFICATION_CATEGORIES} (or any
 *   string — unknown categories are enabled by default).
 * @returns {boolean} `true` when the category is enabled.
 */
export function preferencesEnabled(preferences, category) {
  if (preferences == null) {
    return true;
  }
  const value = preferences[category];
  if (typeof value === "boolean") {
    return value;
  }
  // Missing key → default enabled (Requirements 11.5).
  return true;
}

// ---------------------------------------------------------------------------
// Recipient computation
// ---------------------------------------------------------------------------

/**
 * Computes the set of follower user-ids that should receive a notification for
 * a given category, intersecting the follower list with per-user preferences.
 *
 * Requirements 11.1, 11.2 — Property 5:
 *   - Only followers are eligible recipients.
 *   - A follower is excluded when their preferences explicitly disable the
 *     category.
 *   - The returned array contains each user-id at most once (no duplicates).
 *
 * @param {Object} params
 * @param {Array<{userId?: string, user_id?: string}|string>} params.followers
 *   Follower records. Each element may be a plain string (the user-id) or an
 *   object carrying `userId` or `user_id`.
 * @param {Object.<string, Object>} params.preferencesByUser
 *   Map from user-id to that user's preferences object. Missing entries are
 *   treated as "all enabled".
 * @param {string} params.category
 *   The notification category to test against each follower's preferences.
 * @returns {string[]} Deduplicated array of user-id strings.
 */
export function computeNotificationRecipients({ followers, preferencesByUser, category }) {
  const seen = new Set();
  const result = [];

  for (const follower of followers) {
    const userId =
      typeof follower === "string"
        ? follower
        : (follower.userId ?? follower.user_id ?? null);

    if (userId == null) {
      continue;
    }

    // Deduplicate within the follower list (Requirements 11.2).
    if (seen.has(userId)) {
      continue;
    }
    seen.add(userId);

    const prefs = preferencesByUser != null ? preferencesByUser[userId] : undefined;
    if (preferencesEnabled(prefs, category)) {
      result.push(userId);
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Event-key construction
// ---------------------------------------------------------------------------

/**
 * Produces a canonical event key for a notification row.
 *
 * The key is used for `(user_id, event_key)` uniqueness in the `notifications`
 * table (Requirements 11.2 — Property 5). It encodes the event type, the
 * target that was acted upon, and the actor that performed the action.
 *
 * @param {Object} params
 * @param {string} params.type     - Event type (e.g. `"post_like"`).
 * @param {string} params.targetId - UUID of the target resource.
 * @param {string|null|undefined} params.actorId
 *   UUID of the acting user. When absent (system events) an empty string is
 *   used so the key remains deterministic.
 * @returns {string} `"${type}:${targetId}:${actorId ?? ""}"`
 */
export function eventKeyFor({ type, targetId, actorId }) {
  return `${type}:${targetId}:${actorId ?? ""}`;
}

// ---------------------------------------------------------------------------
// Notification row deduplication
// ---------------------------------------------------------------------------

/**
 * Filters a list of candidate notification rows against an existing set,
 * returning only the candidates that are not already represented and are not
 * duplicated within the candidates themselves (first occurrence wins).
 *
 * Requirements 11.2 — Property 5:
 *   - A candidate row is suppressed when any existing row shares the same
 *     `(userId, eventKey)` pair.
 *   - Within the candidates list, only the first row for a given
 *     `(userId, eventKey)` pair is kept.
 *
 * Row shape (both lists):
 *   `{ userId?: string, user_id?: string, eventKey?: string, event_key?: string }`
 *
 * @param {Array<Object>} existingRows  - Rows already persisted.
 * @param {Array<Object>} candidateRows - New rows to evaluate.
 * @returns {Array<Object>} Subset of `candidateRows` that should be inserted.
 */
export function dedupeNotifications(existingRows, candidateRows) {
  /**
   * @param {Object} row
   * @returns {string}
   */
  function rowKey(row) {
    const userId = row.userId ?? row.user_id ?? "";
    const eventKey = row.eventKey ?? row.event_key ?? "";
    return `${userId}::${eventKey}`;
  }

  const existingKeys = new Set(existingRows.map(rowKey));
  const seenInCandidates = new Set();
  const result = [];

  for (const candidate of candidateRows) {
    const key = rowKey(candidate);
    if (existingKeys.has(key) || seenInCandidates.has(key)) {
      continue;
    }
    seenInCandidates.add(key);
    result.push(candidate);
  }

  return result;
}

// ---------------------------------------------------------------------------
// View dedupe windowing
// ---------------------------------------------------------------------------

/**
 * Named dedupe-window constants.
 *
 * Requirements 13.5 — Property 8:
 *   Only one view per viewer per item is counted within the named window.
 *
 * @type {{ DAY: string }}
 */
export const VIEW_DEDUPE_WINDOW = {
  DAY: "day",
};

/**
 * Derives a stable viewer identity string from a viewer descriptor.
 *
 * Requirements 13.5 — Property 8:
 *   Anonymous viewers are identified by a hashed key; authenticated viewers
 *   by their user-id. When both are present, `viewerId` takes precedence so
 *   that an authenticated session is not double-counted against an anonymous
 *   session on the same device.
 *
 * @param {Object} params
 * @param {string|null|undefined} params.viewerId  - Authenticated user id.
 * @param {string} params.viewerKey - Hashed anonymous viewer key.
 * @returns {string} `"${viewerId ?? viewerKey}"`
 */
export function viewIdentity({ viewerKey, viewerId }) {
  return `${viewerId ?? viewerKey}`;
}

/**
 * Checks whether a view event would be a duplicate within the daily window.
 *
 * Requirements 13.5 — Property 8:
 *   The `content_views` table enforces a unique constraint on
 *   `(viewer_key, item_type, item_id, viewed_date)`. This function replicates
 *   that check in pure JavaScript for use in front-end optimistic suppression
 *   and in property tests.
 *
 * @param {Object} params
 * @param {Array<Object>} params.existingRecords
 *   Records already in `content_views`. Each record has:
 *   `viewer_key`, `viewer_id`, `item_type`, `item_id`, `viewed_date`.
 * @param {string|null|undefined} params.viewerId  - Authenticated user id of the new view.
 * @param {string} params.viewerKey - Hashed key of the new view.
 * @param {string} params.itemType  - Content type of the new view.
 * @param {string} params.itemId    - UUID of the target item.
 * @param {string} params.viewedDate - ISO date string (`YYYY-MM-DD`).
 * @returns {boolean} `true` when an equivalent record already exists.
 */
export function isDuplicateView({ existingRecords, viewerId, viewerKey, itemType, itemId, viewedDate }) {
  const identity = viewIdentity({ viewerKey, viewerId });

  return existingRecords.some((record) => {
    const recordIdentity = viewIdentity({
      viewerKey: record.viewer_key,
      viewerId: record.viewer_id,
    });
    return (
      recordIdentity === identity &&
      record.item_type === itemType &&
      record.item_id === itemId &&
      record.viewed_date === viewedDate
    );
  });
}

// ---------------------------------------------------------------------------
// View aggregation reference model
// ---------------------------------------------------------------------------

/**
 * Aggregates a flat array of raw view records into per-item statistics.
 *
 * This is the reference model used by Property 8 and Property 13 tests to
 * assert that database aggregates match a straightforward computation
 * (Requirements 13.5, 14.2 — Properties 8, 13).
 *
 * Deduplication mirrors the unique constraint in `content_views`:
 *   one record per `(viewer_identity, item_type, item_id, viewed_date)`.
 *   After deduplication, `totalViews` counts all deduplicated rows and
 *   `uniqueViewers` counts distinct viewer identities.
 *
 * @param {Array<{
 *   viewer_id?: string|null,
 *   viewer_key: string,
 *   item_type: string,
 *   item_id: string,
 *   viewed_date: string
 * }>} rawViewRecords - Possibly-duplicate raw records as they might arrive
 *   before database constraint enforcement.
 * @returns {Map<string, { totalViews: number, uniqueViewers: number }>}
 *   Map keyed by `"${itemType}:${itemId}"`. Missing items are absent rather
 *   than zero-valued so callers can distinguish "no data" from zero.
 */
export function dedupeAndCountViews(rawViewRecords) {
  // Step 1: deduplicate by (identity, itemType, itemId, viewedDate).
  const dedupedSet = new Set();
  const dedupedRows = [];

  for (const record of rawViewRecords) {
    const identity = viewIdentity({
      viewerKey: record.viewer_key,
      viewerId: record.viewer_id,
    });
    const dedupeKey = `${identity}::${record.item_type}::${record.item_id}::${record.viewed_date}`;
    if (!dedupedSet.has(dedupeKey)) {
      dedupedSet.add(dedupeKey);
      dedupedRows.push({ ...record, _identity: identity });
    }
  }

  // Step 2: aggregate per item.
  /** @type {Map<string, { totalViews: number, uniqueViewers: Set<string> }>} */
  const accum = new Map();

  for (const row of dedupedRows) {
    const itemKey = `${row.item_type}:${row.item_id}`;
    if (!accum.has(itemKey)) {
      accum.set(itemKey, { totalViews: 0, uniqueViewers: new Set() });
    }
    const entry = accum.get(itemKey);
    entry.totalViews += 1;
    entry.uniqueViewers.add(row._identity);
  }

  // Step 3: convert Sets to counts.
  /** @type {Map<string, { totalViews: number, uniqueViewers: number }>} */
  const result = new Map();
  for (const [key, { totalViews, uniqueViewers }] of accum) {
    result.set(key, { totalViews, uniqueViewers: uniqueViewers.size });
  }

  return result;
}
