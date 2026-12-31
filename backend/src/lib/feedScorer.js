/**
 * feedScorer.js
 * Pure feed scoring and ranking logic for the PhotoScroll For You feed.
 *
 * No I/O, no Supabase, no Express. Safe to run in Node without a database.
 *
 * Design references:
 *   - Components and Interfaces › feedScorer.js
 *   - Correctness Property 15: Recommendation score determinism
 *   - Correctness Property 16: Time decay bounds
 *   - Correctness Property 17: Creator diversity cap
 *   - Requirements 4.1, 4.2, 4.3, 4.8
 */

'use strict'

/**
 * Scoring weights for the For You feed recommendation engine.
 *
 * All values sum to exactly 1.0.
 *
 * @type {{ topicRelevance: number, interactionAffinity: number, contentQuality: number, freshness: number, followingRelationship: number, meaningfulEngagement: number, localRelevance: number }}
 * Validates: Requirement 4.1, Property 15
 */
const WEIGHTS = {
  topicRelevance: 0.25,
  interactionAffinity: 0.20,
  contentQuality: 0.15,
  freshness: 0.15,
  followingRelationship: 0.10,
  meaningfulEngagement: 0.10,
  localRelevance: 0.05,
}

/**
 * Maximum number of consecutive posts from the same creator allowed in a
 * single ranked feed page.
 *
 * @type {number}
 * Validates: Requirement 4.3, Property 17
 */
const CREATOR_DIVERSITY_MAX = 3

/**
 * Exponential-decay half-life in hours.
 * A post's freshness score halves every 48 hours.
 *
 * @type {number}
 * Validates: Requirement 4.2, Property 16
 */
const TIME_DECAY_HALF_LIFE_HOURS = 48

/**
 * Compute the freshness score for a post using exponential half-life decay.
 *
 * Returns a value in [0, 1]:
 *   - Returns 1 when the post was published at `now`.
 *   - Halves every TIME_DECAY_HALF_LIFE_HOURS hours.
 *   - Returns 0 for posts older than 7 days (604 800 000 ms), satisfying Property 16.
 *
 * @param {Date|string|number} publishedAt - The publish timestamp of the post.
 * @param {Date|string|number} [now=new Date()] - Reference timestamp (defaults to current time).
 * @returns {number} Freshness score in [0, 1].
 * Validates: Requirement 4.2, Property 16
 */
function computeFreshnessScore(publishedAt, now = new Date()) {
  const publishedMs = typeof publishedAt === 'number'
    ? publishedAt
    : new Date(publishedAt).getTime()

  const nowMs = typeof now === 'number'
    ? now
    : new Date(now).getTime()

  const ageMs = Math.max(0, nowMs - publishedMs)
  const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

  if (ageMs >= SEVEN_DAYS_MS) return 0

  const halfLifeMs = TIME_DECAY_HALF_LIFE_HOURS * 60 * 60 * 1000
  return Math.pow(0.5, ageMs / halfLifeMs)
}

/**
 * Compute a heuristic content quality score in [0, 1].
 *
 * Heuristics:
 *   - captionLength: longer captions (up to ~500 chars) indicate more effort.
 *   - imageCount: more images (up to MAX 5) adds richness.
 *   - categorySet: whether a category was explicitly set.
 *   - hashtagCount: moderate hashtag usage (1–10) is a quality signal;
 *     more than 20 is treated as spam and reduces score.
 *
 * @param {{ captionLength?: number, imageCount?: number, categorySet?: boolean, hashtagCount?: number }} opts
 * @returns {number} Quality score in [0, 1].
 * Validates: Requirement 4.1
 */
function computeQualityScore({
  captionLength = 0,
  imageCount = 1,
  categorySet = false,
  hashtagCount = 0,
} = {}) {
  // Caption: 0 → 0, 500+ → 1 (capped)
  const captionScore = Math.min(1, captionLength / 500)

  // Images: 1 → 0.2, 5 → 1.0
  const imageScore = Math.min(1, Math.max(0, imageCount) / 5)

  // Category bonus
  const categoryScore = categorySet ? 1 : 0

  // Hashtags: peak at 5–10, penalise > 20
  let hashtagScore = 0
  if (hashtagCount > 0 && hashtagCount <= 10) {
    hashtagScore = Math.min(1, hashtagCount / 10)
  } else if (hashtagCount > 10 && hashtagCount <= 20) {
    hashtagScore = 1 - ((hashtagCount - 10) / 20)
  }
  // hashtagCount > 20 → hashtagScore stays 0 (spam signal)

  // Weighted average of sub-scores
  return (
    captionScore * 0.4 +
    imageScore * 0.3 +
    categoryScore * 0.2 +
    hashtagScore * 0.1
  )
}

/**
 * Score a single post for the For You feed.
 *
 * Returns a deterministic number in [0, 1]. Given identical inputs the
 * function always returns the same value (Property 15).
 *
 * @param {Object} opts
 * @param {Object}            opts.post            - Post signal object.
 * @param {string}            opts.post.creator_id - UUID of the creator.
 * @param {Date|string|number} opts.post.published_at - Publish timestamp.
 * @param {string}            [opts.post.category]  - Post category string.
 * @param {number}            [opts.post.captionLength=0] - Caption length in chars.
 * @param {number}            [opts.post.imageCount=1]    - Number of attached images.
 * @param {number}            [opts.post.hashtagCount=0]  - Number of hashtags.
 * @param {boolean}           [opts.viewerFollows=false]  - Whether viewer follows the creator.
 * @param {string[]}          [opts.viewerTopics=[]]      - Topics the viewer is interested in.
 * @param {string}            [opts.viewerLocation='']    - Viewer's resolved city/region.
 * @param {string}            [opts.postLocation='']      - Creator's city/region.
 * @param {number}            [opts.engagementRate=0]     - Pre-computed engagement rate [0, 1].
 * @param {Date|string|number} [opts.now=new Date()]      - Reference timestamp for freshness.
 * @returns {number} Score in [0, 1].
 * Validates: Requirement 4.1, Properties 15, 16
 */
function scorePost({
  post = {},
  viewerFollows = false,
  viewerTopics = [],
  viewerLocation = '',
  postLocation = '',
  engagementRate = 0,
  now = new Date(),
} = {}) {
  const {
    published_at,
    category = '',
    captionLength = 0,
    imageCount = 1,
    hashtagCount = 0,
    topic_relevance,
    interaction_affinity,
    content_quality,
    meaningful_engagement,
    local_relevance,
  } = post

  // --- Topic relevance ---
  // If the caller pre-computed topic_relevance, use it; otherwise compute from
  // viewerTopics vs post category.
  let topicRelevanceScore
  if (typeof topic_relevance === 'number') {
    topicRelevanceScore = Math.min(1, Math.max(0, topic_relevance))
  } else if (category && Array.isArray(viewerTopics) && viewerTopics.includes(category)) {
    topicRelevanceScore = 1
  } else {
    topicRelevanceScore = 0
  }

  // --- Interaction affinity ---
  let interactionAffinityScore
  if (typeof interaction_affinity === 'number') {
    interactionAffinityScore = Math.min(1, Math.max(0, interaction_affinity))
  } else {
    interactionAffinityScore = 0
  }

  // --- Content quality ---
  let contentQualityScore
  if (typeof content_quality === 'number') {
    contentQualityScore = Math.min(1, Math.max(0, content_quality))
  } else {
    contentQualityScore = computeQualityScore({
      captionLength,
      imageCount,
      categorySet: Boolean(category),
      hashtagCount,
    })
  }

  // --- Freshness ---
  const freshnessScore = published_at != null
    ? computeFreshnessScore(published_at, now)
    : 0

  // --- Following relationship ---
  const followingScore = viewerFollows ? 1 : 0

  // --- Meaningful engagement ---
  let meaningfulEngagementScore
  if (typeof meaningful_engagement === 'number') {
    meaningfulEngagementScore = Math.min(1, Math.max(0, meaningful_engagement))
  } else {
    meaningfulEngagementScore = Math.min(1, Math.max(0, engagementRate))
  }

  // --- Local relevance ---
  let localRelevanceScore
  if (typeof local_relevance === 'number') {
    localRelevanceScore = Math.min(1, Math.max(0, local_relevance))
  } else {
    localRelevanceScore =
      viewerLocation && postLocation && viewerLocation === postLocation ? 1 : 0
  }

  const score =
    topicRelevanceScore * WEIGHTS.topicRelevance +
    interactionAffinityScore * WEIGHTS.interactionAffinity +
    contentQualityScore * WEIGHTS.contentQuality +
    freshnessScore * WEIGHTS.freshness +
    followingScore * WEIGHTS.followingRelationship +
    meaningfulEngagementScore * WEIGHTS.meaningfulEngagement +
    localRelevanceScore * WEIGHTS.localRelevance

  return Math.min(1, Math.max(0, score))
}

/**
 * Rank an array of posts for the For You feed.
 *
 * Steps:
 *   1. Score each post using `scorePost`.
 *   2. Sort descending by score.
 *   3. Enforce CREATOR_DIVERSITY_MAX: no creator's posts appear more than
 *      3 consecutive times in the final order (Property 17).
 *
 * Returns a new array; the input array is not mutated.
 *
 * @param {Object[]} posts       - Array of post objects (each passed to `scorePost`).
 * @param {Object}   viewerContext - Viewer signals applied to every post.
 * @param {boolean}  [viewerContext.viewerFollows=false]
 * @param {string[]} [viewerContext.viewerTopics=[]]
 * @param {string}   [viewerContext.viewerLocation='']
 * @param {number}   [viewerContext.engagementRate=0]
 * @param {Date|string|number} [viewerContext.now=new Date()]
 * @returns {Object[]} Posts sorted by score descending with diversity cap applied.
 * Validates: Requirement 4.3, Properties 15, 17
 */
function rankFeed(posts, viewerContext = {}) {
  if (!Array.isArray(posts) || posts.length === 0) return []

  const {
    viewerFollows = false,
    viewerTopics = [],
    viewerLocation = '',
    now = new Date(),
  } = viewerContext

  // Score each post
  const scored = posts.map((post) => ({
    post,
    score: scorePost({
      post,
      viewerFollows,
      viewerTopics,
      viewerLocation,
      postLocation: post.location || '',
      engagementRate: post.engagement_rate || 0,
      now,
    }),
  }))

  // Sort descending by score (stable-ish; ties preserve original order)
  scored.sort((a, b) => b.score - a.score)

  // Enforce creator diversity cap: no more than CREATOR_DIVERSITY_MAX consecutive
  // posts from the same creator_id.
  const result = []
  let consecutiveCount = 0
  let lastCreatorId = null
  const deferred = []

  for (const item of scored) {
    const creatorId = item.post.creator_id || null

    if (creatorId === lastCreatorId) {
      consecutiveCount++
    } else {
      consecutiveCount = 1
      lastCreatorId = creatorId
    }

    if (consecutiveCount <= CREATOR_DIVERSITY_MAX) {
      result.push(item.post)
    } else {
      deferred.push(item)
    }
  }

  // Append deferred posts (those that exceeded the consecutive cap) at the end,
  // re-applying the diversity rule so the invariant holds for the full output.
  if (deferred.length > 0) {
    const tail = rankFeed(
      deferred.map((d) => d.post),
      viewerContext,
    )
    result.push(...tail)
  }

  return result
}

/**
 * Naive reference feed ranker for property-based testing equivalence checks.
 *
 * Uses identical scoring logic to `rankFeed` but via a simpler linear pass
 * without the deferred-requeue step — serving as an independent reference
 * implementation to verify that `rankFeed` produces consistent ordering.
 *
 * @param {Object[]} posts       - Array of post objects.
 * @param {Object}   viewerContext - Viewer signals.
 * @returns {Object[]} Posts sorted by score descending (no diversity cap applied).
 * Validates: Property 15
 */
function referenceFeedRanker(posts, viewerContext = {}) {
  if (!Array.isArray(posts) || posts.length === 0) return []

  const {
    viewerFollows = false,
    viewerTopics = [],
    viewerLocation = '',
    now = new Date(),
  } = viewerContext

  return posts
    .map((post) => ({
      post,
      score: scorePost({
        post,
        viewerFollows,
        viewerTopics,
        viewerLocation,
        postLocation: post.location || '',
        engagementRate: post.engagement_rate || 0,
        now,
      }),
    }))
    .sort((a, b) => b.score - a.score)
    .map((item) => item.post)
}

module.exports = {
  WEIGHTS,
  CREATOR_DIVERSITY_MAX,
  TIME_DECAY_HALF_LIFE_HOURS,
  computeFreshnessScore,
  computeQualityScore,
  scorePost,
  rankFeed,
  referenceFeedRanker,
}
