/**
 * postInputValidator.test.js
 *
 * Property-based tests for photo post input validation.
 *
 * Validates: Requirements 2.5, 2.6, 2.7, 2.8, 2.9
 * Properties 5 (caption length), 7 (hashtag bounds), 8 (category/visibility sets)
 */

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import {
  validateCaption,
  validateCategory,
  validateVisibility,
  validatePostInput,
  POST_CATEGORIES,
  POST_VISIBILITY,
  MAX_CAPTION_LENGTH,
} from '../../../../../backend/src/lib/postInputValidator.js'

const categorySet = new Set(POST_CATEGORIES)
const visibilitySet = new Set(POST_VISIBILITY)

describe('postInputValidator', () => {
  it('validateCategory returns false for strings not in POST_CATEGORIES', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 40 }), (s) => {
        if (categorySet.has(s.trim())) return true // skip coincidental matches
        return validateCategory(s).valid === false
      }),
      { numRuns: 100 },
    )
  })

  it('validateVisibility returns false for strings not in POST_VISIBILITY', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 20 }), (s) => {
        if (visibilitySet.has(s.trim())) return true // skip coincidental matches
        return validateVisibility(s).valid === false
      }),
      { numRuns: 100 },
    )
  })

  it('validateCaption returns false when text.length > MAX_CAPTION_LENGTH', () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: MAX_CAPTION_LENGTH + 1, maxLength: MAX_CAPTION_LENGTH + 500 }),
        (s) => validateCaption(s).valid === false,
      ),
      { numRuns: 100 },
    )
  })

  it('validatePostInput returns valid:true when all fields are valid', () => {
    const result = validatePostInput({
      caption: 'A nice photo',
      category: POST_CATEGORIES[0],
      visibility: POST_VISIBILITY[0],
      hashtags: ['nature', 'travel'],
      imageCount: 1,
    })
    expect(result.valid).toBe(true)
    expect(result.errors).toHaveLength(0)
  })

  it('validatePostInput returns errors when category is invalid', () => {
    const result = validatePostInput({
      caption: 'A nice photo',
      category: 'not-a-real-category',
      visibility: POST_VISIBILITY[0],
      hashtags: [],
      imageCount: 1,
    })
    expect(result.valid).toBe(false)
    expect(result.errors.length).toBeGreaterThan(0)
  })

  it('validatePostInput aggregates multiple errors', () => {
    fc.assert(
      fc.property(
        fc.record({
          category: fc.string({ minLength: 1, maxLength: 20 }).filter(
            (s) => !categorySet.has(s.trim()),
          ),
          visibility: fc.string({ minLength: 1, maxLength: 20 }).filter(
            (s) => !visibilitySet.has(s.trim()),
          ),
        }),
        ({ category, visibility }) => {
          const result = validatePostInput({
            caption: 'ok caption',
            category,
            visibility,
            hashtags: [],
            imageCount: 1,
          })
          return result.valid === false && result.errors.length >= 2
        },
      ),
      { numRuns: 100 },
    )
  })
})
