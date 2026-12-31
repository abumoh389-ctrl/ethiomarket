/**
 * postInputValidator.js
 * Pure photo post input validation and sanitisation logic.
 *
 * No I/O, no Supabase, no Express. Safe to run in Node without a database.
 *
 * Design references:
 *   - Components and Interfaces (Photo_Post_System input rules)
 *   - Correctness Property 5: Caption length constraint
 *   - Correctness Property 8: Category and visibility validation against fixed sets
 *   - Requirements 2.5, 2.6, 2.7, 2.8, 2.9
 */

'use strict'

const { normaliseTags, validateTag, MAX_TAGS_PER_POST } = require('./hashtagNormaliser')

/**
 * Maximum number of characters allowed in a photo post caption.
 *
 * @type {number}
 * Validates: Requirement 2.5, Property 5
 */
const MAX_CAPTION_LENGTH = 2200

/**
 * Minimum caption length (captions are optional; an empty caption is valid).
 *
 * @type {number}
 * Validates: Requirement 2.5
 */
const MIN_CAPTION_LENGTH = 0

/**
 * Exhaustive set of valid post categories.
 *
 * Note: the design spec database migration uses `daily_life` and
 * `professional_work` / `business_discovery` with underscores; the
 * frontend-facing API accepts hyphenated strings as listed here, which
 * are stored after normalisation. Both forms are listed for completeness;
 * this validator uses the hyphenated API surface.
 *
 * @type {string[]}
 * Validates: Requirement 2.8, Property 8
 */
const POST_CATEGORIES = [
  'humor',
  'motivation',
  'education',
  'nature',
  'photography',
  'daily-life',
  'food',
  'professional',
  'business',
  'other',
]

/**
 * Exhaustive set of valid visibility values.
 *
 * @type {string[]}
 * Validates: Requirement 2.9, Property 8
 */
const POST_VISIBILITY = ['public', 'followers', 'private']

/**
 * Validate a photo post caption.
 *
 * A caption is valid when it is either `null` / `undefined` (omitted)
 * or a string of at most MAX_CAPTION_LENGTH characters. An empty string
 * is explicitly allowed (captions are optional per Requirement 2.5).
 *
 * @param {string|null|undefined} text
 * @returns {{ valid: boolean, error?: string }}
 * Validates: Requirement 2.5, Property 5
 */
function validateCaption(text) {
  if (text === null || text === undefined) {
    return { valid: true }
  }

  if (typeof text !== 'string') {
    return { valid: false, error: 'Caption must be a string.' }
  }

  if (text.length > MAX_CAPTION_LENGTH) {
    return {
      valid: false,
      error: `Caption exceeds the maximum length of ${MAX_CAPTION_LENGTH} characters.`,
    }
  }

  return { valid: true }
}

/**
 * Validate a post category string.
 *
 * The category must be one of the values in POST_CATEGORIES.
 *
 * @param {string} cat
 * @returns {{ valid: boolean, error?: string }}
 * Validates: Requirement 2.8, Property 8
 */
function validateCategory(cat) {
  if (typeof cat !== 'string' || cat.trim() === '') {
    return { valid: false, error: 'Category is required.' }
  }

  if (!POST_CATEGORIES.includes(cat.trim())) {
    return {
      valid: false,
      error: `Category "${cat}" is not valid. Allowed values: ${POST_CATEGORIES.join(', ')}.`,
    }
  }

  return { valid: true }
}

/**
 * Validate a post visibility string.
 *
 * The visibility must be one of the values in POST_VISIBILITY.
 *
 * @param {string} vis
 * @returns {{ valid: boolean, error?: string }}
 * Validates: Requirement 2.9, Property 8
 */
function validateVisibility(vis) {
  if (typeof vis !== 'string' || vis.trim() === '') {
    return { valid: false, error: 'Visibility is required.' }
  }

  if (!POST_VISIBILITY.includes(vis.trim())) {
    return {
      valid: false,
      error: `Visibility "${vis}" is not valid. Allowed values: ${POST_VISIBILITY.join(', ')}.`,
    }
  }

  return { valid: true }
}

/**
 * Validate all scalar inputs for a photo post creation or edit request.
 *
 * Runs caption, category, visibility, hashtag, and image-count checks.
 * Returns `{ valid: true, errors: [] }` when every check passes, or
 * `{ valid: false, errors: string[] }` with one entry per failure.
 *
 * Hashtag validation delegates to `hashtagNormaliser.normaliseTags` for
 * deduplication and length bounds, and `hashtagNormaliser.validateTag`
 * for per-tag character validation.
 *
 * @param {Object} opts
 * @param {string|null|undefined} [opts.caption]    - Post caption text.
 * @param {string}                [opts.category]   - Category string.
 * @param {string}                [opts.visibility] - Visibility string.
 * @param {string[]}              [opts.hashtags=[]] - Array of raw hashtag strings.
 * @param {number}                [opts.imageCount]  - Number of images in the post.
 * @returns {{ valid: boolean, errors: string[] }}
 * Validates: Requirements 2.5–2.9, Properties 5, 7, 8
 */
function validatePostInput({
  caption,
  category,
  visibility,
  hashtags = [],
  imageCount,
} = {}) {
  const errors = []

  // Caption
  const captionResult = validateCaption(caption)
  if (!captionResult.valid) errors.push(captionResult.error)

  // Category
  const categoryResult = validateCategory(category)
  if (!categoryResult.valid) errors.push(categoryResult.error)

  // Visibility
  const visibilityResult = validateVisibility(visibility)
  if (!visibilityResult.valid) errors.push(visibilityResult.error)

  // Hashtags — per-tag validation (count/dedup handled by normaliseTags at storage time)
  if (!Array.isArray(hashtags)) {
    errors.push('Hashtags must be an array.')
  } else {
    if (hashtags.length > MAX_TAGS_PER_POST) {
      errors.push(
        `Too many hashtags: ${hashtags.length} provided, maximum is ${MAX_TAGS_PER_POST}.`,
      )
    }

    for (const raw of hashtags) {
      const tagResult = validateTag(raw)
      if (!tagResult.valid) {
        errors.push(`Invalid hashtag "${raw}": ${tagResult.error}`)
      }
    }
  }

  // Image count (optional check; full count boundary enforced by imageValidator)
  if (imageCount !== undefined) {
    if (typeof imageCount !== 'number' || !Number.isInteger(imageCount)) {
      errors.push('Image count must be an integer.')
    } else if (imageCount < 1) {
      errors.push('A photo post must contain at least 1 image.')
    } else if (imageCount > 5) {
      errors.push('A photo post may contain at most 5 images.')
    }
  }

  return { valid: errors.length === 0, errors }
}

/**
 * Sanitise a caption string for safe storage and display.
 *
 * Steps applied:
 *   1. Trim leading/trailing whitespace.
 *   2. Strip null bytes (`\0`) which can cause issues in some databases.
 *   3. Collapse runs of more than 2 consecutive newlines down to 2 newlines,
 *      preventing excessive blank lines in rendered output.
 *
 * Returns an empty string for `null` or `undefined` input.
 *
 * @param {string|null|undefined} text
 * @returns {string} Sanitised caption string.
 * Validates: Requirement 2.5
 */
function sanitiseCaption(text) {
  if (text === null || text === undefined) return ''
  if (typeof text !== 'string') return ''

  return text
    .trim()
    .replace(/\0/g, '')             // strip null bytes
    .replace(/\n{3,}/g, '\n\n')     // collapse excess blank lines
}

module.exports = {
  MAX_CAPTION_LENGTH,
  MIN_CAPTION_LENGTH,
  POST_CATEGORIES,
  POST_VISIBILITY,
  validateCaption,
  validateCategory,
  validateVisibility,
  validatePostInput,
  sanitiseCaption,
}
