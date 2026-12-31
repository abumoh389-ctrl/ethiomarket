/**
 * imageValidator.test.js
 *
 * Property-based tests for image MIME, size, count, and storage path validation.
 *
 * Validates: Requirements 2.1, 2.2, 2.3, 2.4, 2.14
 * Properties 3 (image count boundary) and 4 (MIME/size validation)
 */

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import {
  validateMime,
  validateFileSize,
  validateImageCount,
  buildStoragePath,
  MAX_FILE_SIZE_BYTES,
  MAX_IMAGES_PER_POST,
  ALLOWED_MIME_TYPES,
} from '../../../../../backend/src/lib/imageValidator.js'

const allowedMimeSet = new Set(ALLOWED_MIME_TYPES)

describe('imageValidator', () => {
  it('validateMime returns true iff mime is in ALLOWED_MIME_TYPES', () => {
    // Allowed types always pass
    for (const mime of ALLOWED_MIME_TYPES) {
      expect(validateMime(mime)).toBe(true)
    }

    // Arbitrary strings that are not in the allowed set should fail
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 50 }), (s) => {
        if (allowedMimeSet.has(s)) return true // skip coincidental matches
        return validateMime(s) === false
      }),
      { numRuns: 100 },
    )
  })

  it('validateFileSize returns false when size exceeds MAX_FILE_SIZE_BYTES', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: MAX_FILE_SIZE_BYTES + 1, max: MAX_FILE_SIZE_BYTES + 10_000_000 }),
        (size) => validateFileSize(size) === false,
      ),
      { numRuns: 100 },
    )
  })

  it('validateImageCount returns true iff count is in [1, MAX_IMAGES_PER_POST]', () => {
    for (let count = 1; count <= MAX_IMAGES_PER_POST; count++) {
      expect(validateImageCount(count)).toBe(true)
    }
    expect(validateImageCount(0)).toBe(false)
    expect(validateImageCount(MAX_IMAGES_PER_POST + 1)).toBe(false)

    fc.assert(
      fc.property(
        fc.oneof(
          fc.integer({ min: -100, max: 0 }),
          fc.integer({ min: MAX_IMAGES_PER_POST + 1, max: MAX_IMAGES_PER_POST + 100 }),
        ),
        (count) => validateImageCount(count) === false,
      ),
      { numRuns: 100 },
    )
  })

  it('buildStoragePath never contains "../"', () => {
    fc.assert(
      fc.property(
        fc.uuid(),
        fc.uuid(),
        fc.string({ minLength: 1, maxLength: 80 }),
        (userId, postId, filename) => {
          const p = buildStoragePath(userId, postId, filename)
          return !p.includes('../')
        },
      ),
      { numRuns: 100 },
    )
  })

  it('buildStoragePath result never starts with "/"', () => {
    fc.assert(
      fc.property(
        fc.uuid(),
        fc.uuid(),
        fc.string({ minLength: 1, maxLength: 80 }),
        (userId, postId, filename) => {
          const p = buildStoragePath(userId, postId, filename)
          return !p.startsWith('/')
        },
      ),
      { numRuns: 100 },
    )
  })

  it('buildStoragePath result always starts with "photoscroll/"', () => {
    fc.assert(
      fc.property(
        fc.uuid(),
        fc.uuid(),
        fc.string({ minLength: 1, maxLength: 80 }),
        (userId, postId, filename) => {
          const p = buildStoragePath(userId, postId, filename)
          return p.startsWith('photoscroll/')
        },
      ),
      { numRuns: 100 },
    )
  })
})
