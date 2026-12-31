/**
 * hashtagNormaliser.js
 * Pure hashtag normalisation and validation logic.
 *
 * No I/O, no Supabase, no Express. Safe to run in Node without a database.
 *
 * Design references:
 *   - Components and Interfaces › hashtagNormaliser.js
 *   - Correctness Property 6: Hashtag normalisation round trip (idempotent)
 *   - Correctness Property 7: Hashtag list deduplication and bounds
 *   - Requirements 2.6, 2.7, 6.2, 6.3
 */

'use strict'

/**
 * Maximum number of hashtags allowed per photo post.
 *
 * @type {number}
 * Validates: Requirement 2.6, Property 7
 */
const MAX_TAGS_PER_POST = 30

/**
 * Maximum length of a single hashtag after normalisation.
 *
 * @type {number}
 * Validates: Requirement 2.6, Property 7
 */
const MAX_TAG_LENGTH = 50

/**
 * Pattern that a valid hashtag must match after normalisation.
 *
 * Allows ASCII alphanumerics, underscores, and the Ethiopic (Amharic)
 * Unicode block U+1200–U+137F.
 *
 * @type {RegExp}
 * Validates: Requirements 2.7, 6.2
 */
const HASHTAG_REGEX = /^[a-zA-Z0-9\u1200-\u137F_]+$/

/**
 * Normalise a single raw hashtag string.
 *
 * Steps applied in order:
 *   1. Trim leading/trailing whitespace.
 *   2. Strip any number of leading `#` characters.
 *   3. Convert ASCII letters to lowercase (Ethiopic codepoints are case-invariant).
 *
 * The function is idempotent: `normaliseTag(normaliseTag(x)) === normaliseTag(x)`.
 *
 * @param {string} raw - A raw hashtag string, optionally prefixed with `#`.
 * @returns {string} The normalised tag string.
 * Validates: Requirements 2.7, 6.2, Property 6
 */
function normaliseTag(raw) {
  if (typeof raw !== 'string') return ''
  return raw
    .trim()
    .replace(/^#+/, '')  // strip leading '#' characters
    .toLowerCase()       // lowercase Latin; Ethiopic unaffected
}

/**
 * Validate a single normalised (or raw) tag.
 *
 * A tag is valid when, after normalisation, it:
 *   - is non-empty,
 *   - has at most MAX_TAG_LENGTH characters,
 *   - matches HASHTAG_REGEX.
 *
 * @param {string} raw - The tag to validate (may be raw or already normalised).
 * @returns {{ valid: boolean, error?: string }}
 * Validates: Requirements 2.6, 2.7, Properties 6, 7
 */
function validateTag(raw) {
  const tag = normaliseTag(raw)

  if (tag.length === 0) {
    return { valid: false, error: 'Hashtag must not be empty after normalisation.' }
  }

  if (tag.length > MAX_TAG_LENGTH) {
    return {
      valid: false,
      error: `Hashtag exceeds the maximum length of ${MAX_TAG_LENGTH} characters.`,
    }
  }

  if (!HASHTAG_REGEX.test(tag)) {
    return {
      valid: false,
      error: 'Hashtag contains characters that are not allowed.',
    }
  }

  return { valid: true }
}

/**
 * Normalise an array of raw hashtag strings.
 *
 * The returned array satisfies all four guarantees of Property 7:
 *   (a) every element is a normalised tag (stripped `#`, trimmed, lowercase),
 *   (b) all elements are distinct,
 *   (c) the array length is at most MAX_TAGS_PER_POST (30),
 *   (d) every element has at most MAX_TAG_LENGTH (50) characters.
 *
 * Invalid or empty tags (after normalisation) are silently filtered out.
 *
 * @param {string[]} rawArray - Array of raw hashtag strings from user input.
 * @returns {string[]} Deduplicated, normalised, and bounded array of valid tags.
 * Validates: Requirements 2.6, 2.7, 6.3, Properties 6, 7
 */
function normaliseTags(rawArray) {
  if (!Array.isArray(rawArray)) return []

  const seen = new Set()
  const result = []

  for (const raw of rawArray) {
    if (result.length >= MAX_TAGS_PER_POST) break

    const tag = normaliseTag(raw)
    const { valid } = validateTag(tag)

    if (valid && !seen.has(tag)) {
      seen.add(tag)
      result.push(tag)
    }
  }

  return result
}

/**
 * Extract and normalise hashtags found in a plain-text string.
 *
 * Matches tokens of the form `#<word>` where `<word>` satisfies HASHTAG_REGEX.
 * The returned array is deduplicated and normalised exactly as `normaliseTags` would produce.
 *
 * @param {string} text - The caption or body text to scan for hashtags.
 * @returns {string[]} Normalised, deduplicated array of extracted hashtags.
 * Validates: Requirements 2.7, 6.2
 */
function extractHashtags(text) {
  if (typeof text !== 'string') return []

  // Match '#' followed by one or more allowed characters.
  const pattern = /#([a-zA-Z0-9\u1200-\u137F_]+)/g
  const raw = []
  let match

  while ((match = pattern.exec(text)) !== null) {
    raw.push(match[1]) // already stripped of '#'
  }

  return normaliseTags(raw)
}

module.exports = {
  MAX_TAGS_PER_POST,
  MAX_TAG_LENGTH,
  HASHTAG_REGEX,
  normaliseTag,
  normaliseTags,
  extractHashtags,
  validateTag,
}
