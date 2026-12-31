/**
 * feedCursor.test.js
 *
 * Property-based tests for the backend feedCursor encode/decode round-trip.
 *
 * Validates: Keyset pagination correctness (round-trip, null-on-invalid)
 */

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import {
  encodeCursor,
  decodeCursor,
} from '../../../../../backend/src/lib/feedCursor.js'

describe('feedCursor (backend)', () => {
  it('round-trip: decodeCursor(encodeCursor(obj)) deep-equals the original obj', () => {
    fc.assert(
      fc.property(
        fc.record({
          // Restrict to finite doubles so JSON round-trip is lossless
          score: fc.double({ noNaN: true, noDefaultInfinity: true, min: -1e15, max: 1e15 }),
          publishedAt: fc.string(),
          id: fc.string(),
        }),
        (obj) => {
          const encoded = encodeCursor(obj)
          const decoded = decodeCursor(encoded)
          // Deep equality check
          return (
            decoded !== null &&
            decoded.score === obj.score &&
            decoded.publishedAt === obj.publishedAt &&
            decoded.id === obj.id
          )
        },
      ),
      { numRuns: 100 },
    )
  })

  it('decodeCursor returns null for a random string that is not a valid cursor', () => {
    fc.assert(
      fc.property(
        // Generate strings that, when base64-decoded, will not be valid JSON objects.
        // We use printable ASCII strings that are unlikely to be valid base64-JSON objects.
        fc.string({ minLength: 1, maxLength: 50 }).filter((s) => {
          // Exclude strings that happen to be valid encoded cursors
          try {
            const parsed = JSON.parse(Buffer.from(s, 'base64').toString('utf8'))
            return parsed === null || typeof parsed !== 'object'
          } catch {
            return true
          }
        }),
        (s) => {
          return decodeCursor(s) === null
        },
      ),
      { numRuns: 100 },
    )
  })

  it('decodeCursor returns null for an empty string', () => {
    expect(decodeCursor('')).toBeNull()
  })
})
