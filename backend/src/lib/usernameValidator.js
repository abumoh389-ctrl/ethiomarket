/**
 * usernameValidator.js
 * Pure username validation and normalisation logic.
 *
 * No I/O, no Supabase, no Express. Safe to run in Node without a database.
 *
 * Design references:
 *   - Components and Interfaces › usernameValidator.js
 *   - Correctness Property 1: Username normalisation is lowercase-idempotent
 *   - Correctness Property 2: Username validation accepts exactly the allowed pattern
 *   - Requirements 1.1, 1.3, 1.5, 1.7
 */

'use strict'

/**
 * Reserved usernames that may not be claimed by any user.
 * Checked after normalisation (all lowercase).
 *
 * @type {Set<string>}
 * Validates: Requirement 1.3
 */
const RESERVED_NAMES = new Set([
  'admin',
  'root',
  'support',
  'help',
  'photoscroll',
  'ethiomarket',
  'moderator',
  'system',
  'official',
  'staff',
  'team',
  'info',
  'contact',
  'feedback',
  'security',
  'abuse',
  'legal',
])

/**
 * Allowed pattern after normalisation.
 * 3–30 characters; only lowercase ASCII letters, digits, and underscores.
 *
 * @type {RegExp}
 * Validates: Requirement 1.7, Property 2
 */
const USERNAME_REGEX = /^[a-z0-9_]{3,30}$/

/**
 * Normalise a raw username string.
 *
 * Steps applied in order:
 *   1. Trim leading/trailing whitespace.
 *   2. Convert to lowercase.
 *   3. Collapse repeated consecutive underscores into a single underscore.
 *   4. Strip leading and trailing underscores.
 *
 * The function is idempotent: `normaliseUsername(normaliseUsername(x)) === normaliseUsername(x)`.
 *
 * @param {string} raw - The raw username string provided by the client.
 * @returns {string} The normalised username.
 * Validates: Requirement 1.5, Property 1
 */
function normaliseUsername(raw) {
  if (typeof raw !== 'string') return ''
  return raw
    .trim()
    .toLowerCase()
    .replace(/__+/g, '_')   // collapse repeated underscores
    .replace(/^_+|_+$/g, '') // strip leading/trailing underscores
}

/**
 * Validate a raw username string.
 *
 * Returns `{ valid: true }` when the normalised form:
 *   - is 3–30 characters long,
 *   - matches USERNAME_REGEX (only `[a-z0-9_]`),
 *   - does not contain consecutive underscores after normalisation,
 *   - is not a reserved name.
 *
 * Returns `{ valid: false, error: '<reason>' }` otherwise.
 *
 * @param {string} raw - The raw username string provided by the client.
 * @returns {{ valid: boolean, error?: string }}
 * Validates: Requirements 1.3, 1.7, Properties 1, 2
 */
function validateUsername(raw) {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return { valid: false, error: 'Username must be a non-empty string.' }
  }

  const normalised = normaliseUsername(raw)

  if (normalised.length < 3) {
    return { valid: false, error: 'Username must be at least 3 characters long.' }
  }

  if (normalised.length > 30) {
    return { valid: false, error: 'Username must be at most 30 characters long.' }
  }

  if (!USERNAME_REGEX.test(normalised)) {
    return { valid: false, error: 'Username may only contain lowercase letters, digits, and underscores.' }
  }

  if (/__/.test(normalised)) {
    return { valid: false, error: 'Username may not contain consecutive underscores.' }
  }

  if (RESERVED_NAMES.has(normalised)) {
    return { valid: false, error: `The username "${normalised}" is reserved and cannot be used.` }
  }

  return { valid: true }
}

/**
 * Produce the rate-limit cache key for username availability checks.
 *
 * The key is used by the in-process sliding-window counter on the
 * `POST /api/usernames/check` endpoint (Requirement 1.4).
 *
 * @param {string} userId - The authenticated user's UUID.
 * @returns {string} A string key suitable for a rate-limit store.
 * Validates: Requirement 1.4
 */
function isAvailabilityRateLimitKey(userId) {
  return `username-check:${userId}`
}

module.exports = {
  RESERVED_NAMES,
  USERNAME_REGEX,
  normaliseUsername,
  validateUsername,
  isAvailabilityRateLimitKey,
}
