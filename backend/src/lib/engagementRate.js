/**
 * engagementRate.js
 * Pure engagement metric computation logic.
 *
 * No I/O, no Supabase, no Express. Safe to run in Node without a database.
 *
 * Design references:
 *   - Components and Interfaces › engagementRate.js
 *   - Correctness Property 21: Engagement rate formula
 *   - Requirements 9.1, 9.6
 */

'use strict'

/**
 * Per-interaction weights used to compute a weighted engagement total.
 *
 * These weights reflect the relative value of each interaction type:
 *   - like   : 1 (passive positive signal)
 *   - comment: 2 (active engagement)
 *   - save   : 3 (high-intent archival)
 *   - share  : 2 (active distribution)
 *   - repost : 2 (active distribution with attribution)
 *
 * @type {{ like: number, comment: number, save: number, share: number, repost: number }}
 * Validates: Requirement 9.6
 */
const WEIGHT = {
  like: 1,
  comment: 2,
  save: 3,
  share: 2,
  repost: 2,
}

/**
 * Compute the weighted sum of engagement interactions.
 *
 * Missing keys default to 0. Negative values are clamped to 0.
 *
 * @param {{ likes?: number, comments?: number, saves?: number, shares?: number, reposts?: number }} metrics
 * @returns {number} Non-negative weighted engagement total.
 * Validates: Requirement 9.6
 */
function computeEngagement({ likes = 0, comments = 0, saves = 0, shares = 0, reposts = 0 } = {}) {
  const l = Math.max(0, likes)
  const c = Math.max(0, comments)
  const s = Math.max(0, saves)
  const sh = Math.max(0, shares)
  const r = Math.max(0, reposts)

  return (
    l * WEIGHT.like +
    c * WEIGHT.comment +
    s * WEIGHT.save +
    sh * WEIGHT.share +
    r * WEIGHT.repost
  )
}

/**
 * Compute the engagement rate as a number in [0, 1].
 *
 * Formula: `engagementScore / impressions` when `impressions > 0`, else `0`.
 *
 * The engagement score is computed by `computeEngagement` using the weighted
 * interaction counts. When impressions is 0 or negative, the function returns
 * exactly 0 to avoid division by zero.
 *
 * Note: the design spec also references a simpler "reference" formula of
 * `(likes + comments + saves + shares) / views` (Property 21). That formula
 * is exposed separately as `referenceEngagementRate` for property-based testing
 * equivalence checks.
 *
 * @param {{ likes?: number, comments?: number, saves?: number, shares?: number, reposts?: number, impressions?: number }} metrics
 * @returns {number} Engagement rate in the range [0, ∞) — typically 0–1 for real data.
 * Validates: Requirement 9.6, Property 21
 */
function computeEngagementRate({
  likes = 0,
  comments = 0,
  saves = 0,
  shares = 0,
  reposts = 0,
  impressions = 0,
} = {}) {
  if (impressions <= 0) return 0

  const engagement = computeEngagement({ likes, comments, saves, shares, reposts })
  return engagement / impressions
}

/**
 * Classify an engagement rate into a qualitative tier.
 *
 * Thresholds:
 *   - rate < 0.01  → 'low'
 *   - rate < 0.05  → 'medium'
 *   - rate < 0.15  → 'high'
 *   - rate >= 0.15 → 'viral'
 *
 * @param {number} rate - An engagement rate value (output of `computeEngagementRate`).
 * @returns {'low'|'medium'|'high'|'viral'}
 * Validates: Requirement 9.1
 */
function computeEngagementTier(rate) {
  if (rate >= 0.15) return 'viral'
  if (rate >= 0.05) return 'high'
  if (rate >= 0.01) return 'medium'
  return 'low'
}

/**
 * Reference engagement rate model for property-based testing.
 *
 * Uses the simpler unweighted formula from Property 21:
 *   `(likes + comments + saves + shares) / views`
 *
 * This provides a naive baseline to verify that the full
 * `computeEngagementRate` function behaves equivalently when all
 * weights are 1 and `impressions` is used in place of `views`.
 *
 * @param {{ likes?: number, comments?: number, saves?: number, shares?: number }} interactions
 * @param {number} impressions - Total view/impression count.
 * @returns {number} Unweighted engagement rate, or 0 when impressions <= 0.
 * Validates: Property 21
 */
function referenceEngagementRate(interactions = {}, impressions = 0) {
  if (impressions <= 0) return 0

  const { likes = 0, comments = 0, saves = 0, shares = 0 } = interactions
  return (
    Math.max(0, likes) +
    Math.max(0, comments) +
    Math.max(0, saves) +
    Math.max(0, shares)
  ) / impressions
}

module.exports = {
  WEIGHT,
  computeEngagement,
  computeEngagementRate,
  computeEngagementTier,
  referenceEngagementRate,
}
