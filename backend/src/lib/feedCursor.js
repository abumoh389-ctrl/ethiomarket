/**
 * feedCursor.js
 * Pure base64-JSON cursor encoding/decoding for keyset pagination.
 *
 * No I/O, no Supabase, no Express. Safe to run in Node without a database.
 *
 * Guarantees:
 *   - encodeCursor(decodeCursor(encodeCursor(obj))) === encodeCursor(obj)
 *     (an exact round trip for any JSON-serialisable object).
 *   - decodeCursor returns null for any invalid input (non-string, empty
 *     string, non-base64 content, non-JSON content, JSON scalars).
 */

'use strict';

/**
 * Encode an object as an opaque pagination cursor token.
 *
 * @param {Object} obj - Any JSON-serialisable cursor payload.
 * @returns {string} Base64-encoded JSON string.
 */
function encodeCursor(obj) {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64')
}

/**
 * Decode a cursor token produced by encodeCursor.
 *
 * @param {string} token - The cursor token from a client request.
 * @returns {Object|null} The decoded cursor object, or null when the token is
 *                        missing, malformed, or decodes to a non-object value.
 */
function decodeCursor(token) {
  if (typeof token !== 'string' || token.length === 0) return null

  let json
  try {
    json = Buffer.from(token, 'base64').toString('utf8')
  } catch {
    return null
  }

  let parsed
  try {
    parsed = JSON.parse(json)
  } catch {
    return null
  }

  if (parsed === null || typeof parsed !== 'object') return null

  return parsed
}

module.exports = {
  encodeCursor,
  decodeCursor,
}
