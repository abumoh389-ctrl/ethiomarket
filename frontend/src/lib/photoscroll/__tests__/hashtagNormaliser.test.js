/**
 * hashtagNormaliser.test.js
 *
 * Property-based tests for hashtag normalisation, deduplication, and validation.
 *
 * Validates: Requirements 2.6, 2.7, 6.2, 6.3
 * Properties 6 (idempotence) and 7 (list bounds and deduplication)
 */

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import {
  normaliseTag,
  normaliseTags,
  extractHashtags,
  validateTag,
  MAX_TAGS_PER_POST,
  MAX_TAG_LENGTH,
} from '../../../../../backend/src/lib/hashtagNormaliser.js'

describe('hashtagNormaliser', () => {
  it('normaliseTag is idempotent for any string input', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 0, maxLength: 60 }), (s) => {
        const once = normaliseTag(s)
        const twice = normaliseTag(once)
        return once === twice
      }),
      { numRuns: 100 },
    )
  })

  it('normaliseTags output length never exceeds MAX_TAGS_PER_POST', () => {
    fc.assert(
      fc.property(
        fc.array(fc.string({ minLength: 0, maxLength: 60 }), { maxLength: 50 }),
        (arr) => {
          return normaliseTags(arr).length <= MAX_TAGS_PER_POST
        },
      ),
      { numRuns: 100 },
    )
  })

  it('normaliseTags output contains no duplicate values', () => {
    fc.assert(
      fc.property(
        fc.array(fc.string({ minLength: 0, maxLength: 60 }), { maxLength: 50 }),
        (arr) => {
          const result = normaliseTags(arr)
          return result.length === new Set(result).size
        },
      ),
      { numRuns: 100 },
    )
  })

  it('validateTag rejects any tag longer than MAX_TAG_LENGTH after normalisation', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: MAX_TAG_LENGTH + 1, maxLength: MAX_TAG_LENGTH + 50 }),
        (s) => {
          // Strip '#' prefix manually so the length check is the only rejection reason
          const stripped = s.replace(/^#+/, '')
          if (stripped.length > MAX_TAG_LENGTH) {
            return validateTag(stripped).valid === false
          }
          return true
        },
      ),
      { numRuns: 100 },
    )
  })

  it('extractHashtags result count never exceeds MAX_TAGS_PER_POST', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 0, maxLength: 2000 }), (text) => {
        return extractHashtags(text).length <= MAX_TAGS_PER_POST
      }),
      { numRuns: 100 },
    )
  })
})
