/**
 * privacyPayload.js
 *
 * Dependency-free ES module implementing phone-visibility and
 * portfolio-visibility payload filtering.  Shared by profile, feed,
 * search, and analytics builders throughout the frontend.
 *
 * Implements:
 *   - Requirement 3.2  — private phones omitted from all public queries
 *   - Requirement 16.2 — owner controls phone exposure; private → omit
 *   - Requirement 15.4 — public profiles keep private settings hidden
 *   - Property 9       — public payload privacy (fast-check verified)
 */

// ---------------------------------------------------------------------------
// Visibility constants
// ---------------------------------------------------------------------------

/**
 * Phone-visibility options.
 * Requirement 16.2 — public or private.
 */
export const PHONE_VISIBILITY = Object.freeze({
  PUBLIC: "public",
  PRIVATE: "private",
});

/**
 * Portfolio-visibility options.
 * Requirement 16.3 — public, followers-only, or private.
 */
export const PORTFOLIO_VISIBILITY = Object.freeze({
  PUBLIC: "public",
  FOLLOWERS: "followers",
  PRIVATE: "private",
});

/**
 * Profile-visibility options.
 * Requirement 16.3 — public or private.
 */
export const PROFILE_VISIBILITY = Object.freeze({
  PUBLIC: "public",
  PRIVATE: "private",
});

// ---------------------------------------------------------------------------
// Phone exposure predicate
// ---------------------------------------------------------------------------

/**
 * Returns true only when the profile-like object advertises public phone
 * visibility.  Checks both naming conventions used in the existing schema
 * (`phone_visibility` on profiles/portfolio_profiles and
 * `seller_phone_visibility` on feed views).
 *
 * Requirement 3.2, 16.2 — Property 9
 *
 * @param {object} profileLike - Any object that may carry phone visibility.
 * @returns {boolean}
 */
export function canExposePhone(profileLike) {
  if (!profileLike || typeof profileLike !== "object") {
    return false;
  }
  const raw =
    profileLike.phone_visibility ||
    profileLike.seller_phone_visibility ||
    "";
  return raw.toLowerCase() === PHONE_VISIBILITY.PUBLIC;
}

// ---------------------------------------------------------------------------
// Private field lists
// ---------------------------------------------------------------------------

/** Phone-related keys that must be nulled when visibility is not public. */
const PHONE_KEYS = [
  "phone",
  "seller_phone",
  "contact_phone",
  "phone_number",
];

/**
 * Preference keys that must be omitted entirely from public payloads.
 * Covers both notify_* booleans and password-adjacent fields.
 * Requirement 15.4 — keep private settings off public payloads.
 */
const PRIVATE_KEY_PREFIXES = ["notify_", "password"];

function isPrivateKey(key) {
  return PRIVATE_KEY_PREFIXES.some((prefix) => key.startsWith(prefix));
}

// ---------------------------------------------------------------------------
// Public profile payload filter
// ---------------------------------------------------------------------------

/**
 * Returns a shallow copy of `payload` suitable for public consumption.
 *
 * Rules applied (never mutates input):
 *   1. Phone fields (phone, seller_phone, contact_phone, phone_number) are set
 *      to null when phone visibility is not public.
 *   2. Keys that start with "notify_" or "password" are omitted entirely.
 *
 * Requirement 3.2, 15.4, 16.2 — Property 9
 *
 * @param {object} payload - The raw payload object (profile, search result, …).
 * @returns {object} A new object safe for public exposure.
 */
export function filterPublicProfilePayload(payload) {
  if (!payload || typeof payload !== "object") {
    return payload;
  }

  const exposePhone = canExposePhone(payload);
  const result = {};

  for (const key of Object.keys(payload)) {
    // Always drop private/preference keys
    if (isPrivateKey(key)) {
      continue;
    }

    if (PHONE_KEYS.includes(key) && !exposePhone) {
      result[key] = null;
    } else {
      result[key] = payload[key];
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Portfolio access filter
// ---------------------------------------------------------------------------

/**
 * Determines whether a viewer can see a portfolio profile and a specific
 * portfolio project, based on visibility configuration and viewer relationship.
 *
 * Visibility semantics (Requirement 16.3, 15.4 — Property 9):
 *   - "public"    → visible to everyone
 *   - "followers" → visible to owner or any follower of the portfolio owner
 *   - "private"   → visible to owner only
 *
 * @param {object} opts
 * @param {"public"|"followers"|"private"} opts.portfolioVisibility
 * @param {"public"|"followers"|"private"} opts.projectVisibility
 * @param {boolean} opts.viewerFollowsAuthor
 * @param {boolean} opts.isOwner
 * @returns {{ canViewProfile: boolean, canViewProject: boolean }}
 */
export function filterPortfolioAccess({
  portfolioVisibility,
  projectVisibility,
  viewerFollowsAuthor,
  isOwner,
}) {
  function isVisible(visibility) {
    switch (visibility) {
      case PORTFOLIO_VISIBILITY.PUBLIC:
        return true;
      case PORTFOLIO_VISIBILITY.FOLLOWERS:
        return isOwner || viewerFollowsAuthor;
      case PORTFOLIO_VISIBILITY.PRIVATE:
        return isOwner;
      default:
        // Unknown/missing visibility defaults to private (fail-closed)
        return isOwner;
    }
  }

  const canViewProfile = isVisible(portfolioVisibility);
  // A project is only accessible when both the containing portfolio and the
  // project itself permit access.
  const canViewProject = canViewProfile && isVisible(projectVisibility);

  return { canViewProfile, canViewProject };
}

// ---------------------------------------------------------------------------
// Feed item payload filter
// ---------------------------------------------------------------------------

/**
 * Keys on a feed item that hold embedded poster/seller contact information.
 * These get the same phone-nulling treatment as top-level profile payloads.
 */
const FEED_CONTACT_EMBED_KEYS = ["poster", "seller", "worker", "author"];

/**
 * Portfolio content keys that must be nulled when the embedded visibility is
 * not public.  Requirement 5.1, 16.2 — Property 9.
 */
const PORTFOLIO_CONTENT_KEYS = [
  "portfolio_content",
  "portfolio_items",
  "portfolio_projects",
  "portfolio_updates",
  "portfolio_data",
];

/**
 * Applies privacy filtering to a single feed item:
 *   - Nulls phone fields on embedded poster/seller/worker/author objects when
 *     their phone visibility is not public.
 *   - Nulls portfolio content keys when the item's embedded portfolio
 *     visibility is "followers" or "private".
 *
 * Never mutates the input object.
 *
 * Requirement 3.2, 16.2 — Property 9
 *
 * @param {object} item - A feed item object.
 * @returns {object} A filtered copy.
 */
export function filterFeedItemPayload(item) {
  if (!item || typeof item !== "object") {
    return item;
  }

  const result = { ...item };

  // Apply phone filtering to embedded contact objects
  for (const embedKey of FEED_CONTACT_EMBED_KEYS) {
    if (result[embedKey] && typeof result[embedKey] === "object") {
      result[embedKey] = filterPublicProfilePayload(result[embedKey]);
    }
  }

  // Null portfolio content when portfolio visibility is followers or private
  const portfolioVis = (
    result.portfolio_visibility ||
    result.visibility ||
    ""
  ).toLowerCase();

  if (
    portfolioVis === PORTFOLIO_VISIBILITY.FOLLOWERS ||
    portfolioVis === PORTFOLIO_VISIBILITY.PRIVATE
  ) {
    for (const contentKey of PORTFOLIO_CONTENT_KEYS) {
      if (Object.prototype.hasOwnProperty.call(result, contentKey)) {
        result[contentKey] = null;
      }
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Analytics-safe payload filter
// ---------------------------------------------------------------------------

/**
 * Strips viewer identity fields from an analytics payload so that owner
 * analytics never expose individual viewer identities.
 *
 * Requirement 13.6 — viewer identities stay absent from owner payloads.
 * Property 9 — analytics responses omit viewer identification.
 *
 * Keys removed: viewer_id, viewerKey, viewer_key
 *
 * @param {object} payload - Raw analytics payload from the backend.
 * @returns {object} A new object with viewer identity keys absent.
 */
export function analyticsSafePayload(payload) {
  if (!payload || typeof payload !== "object") {
    return payload;
  }

  const VIEWER_IDENTITY_KEYS = ["viewer_id", "viewerKey", "viewer_key"];

  const result = {};
  for (const key of Object.keys(payload)) {
    if (!VIEWER_IDENTITY_KEYS.includes(key)) {
      result[key] = payload[key];
    }
  }

  return result;
}
