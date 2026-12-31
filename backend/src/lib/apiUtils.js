/**
 * apiUtils.js
 * Small shared helpers for the photo-feed controllers: missing-table
 * detection (migration gating), LIKE-pattern escaping, optional-viewer
 * resolution for anonymous-safe endpoints, and phone-field stripping.
 */

'use strict';

const { createUserClient, publicSupabase } = require('../config/supabase')

/**
 * True when a Supabase/PostgREST error signals a relation (or its columns)
 * that only exists after a pending migration has been executed.
 *
 * 42P01    — undefined_table (Postgres)
 * PGRST200 — schema cache miss / relation not found (PostgREST)
 * PGRST204 — column not found in schema cache (e.g. profiles.username absent)
 * PGRST205 — "Could not find the table ... in the schema cache" (PostgREST)
 * 42703    — undefined column (Postgres)
 */
function isMissingTable(error) {
  return Boolean(
    error &&
      (error.code === '42P01' ||
        error.code === 'PGRST200' ||
        error.code === 'PGRST204' ||
        error.code === 'PGRST205' ||
        error.code === '42703' ||
        (error.message &&
          (error.message.includes('does not exist') ||
            error.message.includes('schema cache') ||
            error.message.includes('Could not find the table'))))
  )
}

/**
 * Escape a literal so that an `ilike` filter behaves as case-insensitive
 * equality: `%`, `_`, and `\` lose their pattern semantics.
 */
function escapeLikePattern(literal) {
  return String(literal).replace(/[\\%_]/g, (ch) => `\\${ch}`)
}

/**
 * Field names that must never leave the API because they carry phone contact
 * information the owner has not made public.
 */
const PHONE_BEARING_KEY = /phone|whatsapp|telegram|msisdn/i

/**
 * Recursively remove phone-bearing fields from a response payload.
 * Returns a new structure; the input is not mutated.
 */
function stripPhoneFields(value) {
  if (Array.isArray(value)) {
    return value.map(stripPhoneFields)
  }

  if (value && typeof value === 'object') {
    const out = {}
    for (const [key, val] of Object.entries(value)) {
      if (PHONE_BEARING_KEY.test(key)) continue
      out[key] = stripPhoneFields(val)
    }
    return out
  }

  return value
}

/**
 * Resolve the calling client for anonymous-safe endpoints.
 *
 * When a valid Bearer token is supplied, returns the user-scoped Supabase
 * client plus the authenticated user (so owners can see their own rows via
 * RLS). Otherwise returns the shared public client with user = null.
 */
async function resolveViewer(req) {
  const header = req.headers.authorization || ''

  if (header.startsWith('Bearer ')) {
    const token = header.slice(7).trim()

    if (token) {
      try {
        const client = createUserClient(token)
        const {
          data: { user },
          error,
        } = await client.auth.getUser(token)

        if (!error && user) {
          return { client, user }
        }
      } catch {
        // Fall through to the anonymous client.
      }
    }
  }

  return { client: publicSupabase, user: null }
}

module.exports = {
  isMissingTable,
  escapeLikePattern,
  stripPhoneFields,
  resolveViewer,
}
