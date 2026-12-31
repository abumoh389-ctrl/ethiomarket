/**
 * Pure feed-assembly logic for the Following Feed.
 *
 * This module is dependency-free on purpose: it must be importable by
 * property tests (Vitest + fast-check) without a Supabase client or any
 * React runtime. It never fabricates poster names, images, or feed items;
 * every field it emits comes from the input rows passed in by the caller
 * (the Supabase-backed feed view or backend route).
 *
 * Serves design Properties 3 (Following Feed Membership and Ordering) and
 * 4 (Content Type Identity Round Trip), and requirement clauses:
 * - 2.1: each content kind keeps its own identity; items are never merged
 *   into a generic entity, only tagged with their original type.
 * - 2.2: content-type identity is preserved through assembly and mapping.
 * - 10.1: the feed shows newly published public content from followed
 *   accounts, ordered by publication time.
 * - 10.3: no invented poster names, images, or feed items; unknown display
 *   fields pass through as null rather than being fabricated.
 */

/**
 * The distinct feed-item kinds kept separate throughout the platform.
 * Portfolio Projects and Progress Updates are separate entities from the
 * four marketplace content types and are listed here only because they also
 * appear in the Following Feed stream.
 * @type {string[]}
 */
export const CONTENT_TYPES = [
  "product",
  "worker_service",
  "daily_job",
  "organization_job",
  "portfolio_project",
  "portfolio_update",
];

/**
 * Default recency window for the Following Feed: seven days.
 * @type {number}
 */
export const DEFAULT_RECENCY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Resolve a publication timestamp to epoch milliseconds.
 * Accepts epoch numbers, Date instances, and parseable ISO strings.
 * Returns null when the value is missing or unparseable.
 * @param {number|Date|string|null|undefined} value
 * @returns {number|null}
 */
function toTimestampMs(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    const time = value.getTime();
    return Number.isNaN(time) ? null : time;
  }
  if (typeof value === "number") return Number.isNaN(value) ? null : value;
  if (typeof value === "string") {
    const time = Date.parse(value);
    return Number.isNaN(time) ? null : time;
  }
  return null;
}

/**
 * An item is feed-eligible for a viewer when it is authored by a followed
 * account and is not private. Content rows without an explicit visibility
 * column (the four marketplace content types) are public by construction of
 * the underlying feed views, so a missing value is treated as public.
 * "followers" visibility stays visible here because the viewer follows the
 * author; "private" rows are always excluded.
 * @param {object} item
 * @param {Set<string>} followedSet
 * @returns {boolean}
 */
function isFeedEligible(item, followedSet) {
  if (!item || typeof item !== "object") return false;
  if (!followedSet.has(item.authorId)) return false;
  return item.visibility !== "private";
}

/**
 * Compare two feed items for descending publication time with a
 * deterministic ascending tie-break on id, so equal timestamps never
 * produce input-order-dependent output.
 * @param {{ resolvedAt: number, id: string }} a
 * @param {{ resolvedAt: number, id: string }} b
 * @returns {number}
 */
function compareFeedItems(a, b) {
  if (b.resolvedAt !== a.resolvedAt) return b.resolvedAt - a.resolvedAt;
  if (a.id < b.id) return -1;
  if (a.id > b.id) return 1;
  return 0;
}

/**
 * Assemble the Following Feed from real content rows.
 *
 * Membership: only items authored by an id in `followedIds`, never private,
 * published within `recencyWindowMs` of `now`, and carrying a resolvable
 * publication timestamp (items without any timestamp cannot be ordered or
 * windowed and are dropped rather than guessed at).
 * Ordering: descending publication time with ascending id tie-break.
 *
 * @param {object} options
 * @param {string[]|Set<string>} [options.followedIds] ids of followed accounts
 * @param {Array<object>} [options.items] content rows from the four content
 *   tables plus portfolio projects and progress updates
 * @param {number|Date|string} [options.now=Date.now()] current time
 * @param {number} [options.recencyWindowMs=DEFAULT_RECENCY_WINDOW_MS]
 * @returns {object[]}
 */
export function assembleFollowingFeed({
  followedIds = [],
  items = [],
  now = Date.now(),
  recencyWindowMs = DEFAULT_RECENCY_WINDOW_MS,
} = {}) {
  const followedSet = new Set(followedIds);
  const nowMs = toTimestampMs(now) ?? Date.now();
  const windowStart = nowMs - recencyWindowMs;

  const eligible = [];
  for (const item of items) {
    if (!isFeedEligible(item, followedSet)) continue;
    const publishedAt =
      toTimestampMs(item.publishedAt) ?? toTimestampMs(item.createdAt);
    if (publishedAt === null) continue;
    if (publishedAt < windowStart || publishedAt > nowMs) continue;
    eligible.push({ item, resolvedAt: publishedAt });
  }

  eligible.sort(compareFeedItems);

  return eligible.map((entry) => entry.item);
}

/**
 * Deliberately naive reference model of the Following Feed, computing the
 * same membership and ordering as `assembleFollowingFeed` through the most
 * straightforward implementation possible (repeated linear scans, plain
 * arrays, no shared helpers beyond timestamp parsing). Property tests assert
 * that the production assembler and this model agree on every generated
 * input, so no assembler shortcut can silently change feed membership.
 *
 * @param {object} options same shape as `assembleFollowingFeed`
 * @returns {object[]}
 */
export function referenceFeedModel({
  followedIds = [],
  items = [],
  now = Date.now(),
  recencyWindowMs = DEFAULT_RECENCY_WINDOW_MS,
} = {}) {
  const nowMs = toTimestampMs(now) ?? Date.now();
  const windowStart = nowMs - recencyWindowMs;
  const result = [];

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    let isFollowed = false;
    for (let j = 0; j < followedIds.length; j += 1) {
      if (followedIds[j] === item.authorId) {
        isFollowed = true;
        break;
      }
    }
    if (!isFollowed) continue;
    if (item.visibility === "private") continue;
    const publishedAt =
      toTimestampMs(item.publishedAt) ?? toTimestampMs(item.createdAt);
    if (publishedAt === null) continue;
    if (publishedAt < windowStart || publishedAt > nowMs) continue;
    result.push({ item, resolvedAt: publishedAt });
  }

  result.sort((a, b) => {
    if (b.resolvedAt !== a.resolvedAt) return b.resolvedAt - a.resolvedAt;
    if (a.item.id < b.item.id) return -1;
    if (a.item.id > b.item.id) return 1;
    return 0;
  });

  return result.map((entry) => entry.item);
}

/**
 * Aliases emitted by older feed sources (backend fallback queries,
 * demonstration-era card props) mapped onto the canonical CONTENT_TYPES
 * values. Canonical values map to themselves.
 * @type {Object.<string, string>}
 */
export const FEED_TYPE_ALIASES = {
  product: "product",
  products: "product",
  service: "worker_service",
  services: "worker_service",
  worker_service: "worker_service",
  worker: "worker_service",
  workers: "worker_service",
  daily: "daily_job",
  daily_job: "daily_job",
  organization: "organization_job",
  organization_job: "organization_job",
  organizations: "organization_job",
  portfolio: "portfolio_project",
  portfolio_project: "portfolio_project",
  portfolio_update: "portfolio_update",
  update: "portfolio_update",
};

/**
 * Resolve a feed row's content type to a canonical CONTENT_TYPES value.
 * Returns null for unknown, missing, or unmapped types.
 * @param {object} row
 * @returns {string|null}
 */
function resolveFeedType(row) {
  const raw =
    row.type !== undefined && row.type !== null
      ? row.type
      : row.item_type !== undefined && row.item_type !== null
        ? row.item_type
        : null;

  if (raw === null) return null;

  const canonical = FEED_TYPE_ALIASES[String(raw).toLowerCase()];

  if (!canonical || !CONTENT_TYPES.includes(canonical)) return null;

  return canonical;
}

/**
 * Normalize a raw backend feed row (either the `get_following_feed` RPC
 * shape — `item_type`, `item_id`, `poster_id`, `published_at` — or the
 * controller's manual fallback shape — `type`, `id`, owner column,
 * `created_at`) into the canonical item shape consumed by `mapFeedItem`.
 *
 * Identity fields are taken from the row exactly as received; nothing is
 * invented. Unknown display fields resolve to explicit nulls.
 *
 * @param {object} row raw feed row from GET /feed/following
 * @returns {object|null} normalized item, or null for non-object rows
 */
export function normalizeFeedRow(row) {
  if (!row || typeof row !== "object") return null;

  const type = resolveFeedType(row);

  const id =
    row.item_id !== undefined && row.item_id !== null
      ? row.item_id
      : row.id !== undefined && row.id !== null
        ? row.id
        : null;

  const authorId =
    row.poster_id ??
    row.authorId ??
    row.seller_id ??
    row.worker_id ??
    row.posted_by ??
    row.owner_id ??
    row.publisher_id ??
    row.user_id ??
    null;

  const publishedAt =
    row.published_at !== undefined && row.published_at !== null
      ? row.published_at
      : row.createdAt !== undefined && row.createdAt !== null
        ? row.createdAt
        : row.created_at !== undefined && row.created_at !== null
          ? row.created_at
          : null;

  const city = row.city ?? null;
  const region = row.region ?? null;
  const location =
    row.location ??
    row.location_detail ??
    (city || region ? [city, region].filter(Boolean).join(", ") : null);

  const title =
    row.title ??
    row.name ??
    row.service_name ??
    row.position ??
    row.organization_name ??
    null;

  return {
    ...row,
    id,
    type,
    authorId,
    publishedAt,
    title,
    description: row.description ?? row.body ?? null,
    location,
    category: row.category ?? null,
    coverImagePath:
      row.coverImagePath ??
      row.coverImage ??
      row.cover_path ??
      row.cover_image_path ??
      row.image_url ??
      null,
    visibility: row.visibility ?? "public",
  };
}

/**
 * Map a raw feed row to a render-ready feed item while preserving the
 * database identity fields exactly as received: `id`, `type`, `authorId`,
 * and the publication timestamp (`publishedAt`, falling back to
 * `createdAt`) are passed through unchanged. Arbitrary display fields are
 * preserved; known display fields are normalized to explicit nulls when the
 * row does not carry them, so renderers never substitute invented poster
 * names, images, or previews.
 *
 * @param {object} item a raw content row carrying id, type, authorId, and a
 *   publication timestamp plus display fields
 * @returns {object|null} render-ready item, or null for non-object input
 */
export function mapFeedItem(item) {
  if (!item || typeof item !== "object") return null;

  const publishedAt =
    item.publishedAt !== undefined && item.publishedAt !== null
      ? item.publishedAt
      : item.createdAt !== undefined && item.createdAt !== null
        ? item.createdAt
        : null;

  const mapped = {
    ...item,
    id: item.id,
    type: item.type,
    authorId: item.authorId,
    publishedAt,
    posterName: item.posterName ?? null,
    posterPhotoPath: item.posterPhotoPath ?? item.posterPhoto ?? null,
    title: item.title ?? null,
    description: item.description ?? null,
    location: item.location ?? null,
    category: item.category ?? null,
    coverImagePath: item.coverImagePath ?? item.coverImage ?? null,
  };

  return mapped;
}
