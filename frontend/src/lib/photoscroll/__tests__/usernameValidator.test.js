/**
 * usernameValidator.test.js
 *
 * Property-based tests for username normalisation and validation.
 *
 * Validates: Requirements 1.1, 1.3, 1.5, 1.7
 * Properties 1 (idempotence) and 2 (validation pattern)
 */

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import {
  validateUsername,
  normaliseUsername,
  RESERVED_NAMES,
  USERNAME_REGEX,
} from '../../../../../backend/src/lib/usernameValidator.js'

describe('usernameValidator', () => {
  it('normaliseUsername is idempotent for any string input', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 40 }), (s) => {
        const once = normaliseUsername(s)
        const twice = normaliseUsername(once)
        return once === twice
      }),
      { numRuns: 100 },
    )
  })

  it('every reserved name is always invalid', () => {
    for (const name of RESERVED_NAMES) {
      expect(validateUsername(name).valid).toBe(false)
    }
  })

  it('valid pattern strings pass validation', () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[a-z][a-z0-9_]{1,28}[a-z0-9]$/),
        (s) => {
          // Strings matching this pattern are 3–30 chars, lowercase alnum+underscore,
          // no leading/trailing underscore — should pass validateUsername.
          const result = validateUsername(s)
          return result.valid === true
        },
      ),
      { numRuns: 100 },
    )
  })

  it('strings shorter than 3 chars are always invalid', () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 2 }), (s) => {
        return validateUsername(s).valid === false
      }),
      { numRuns: 100 },
    )
  })

  it('strings longer than 30 chars are always invalid', () => {
    fc.assert(
      fc.property(fc.string({ minLength: 31 }), (s) => {
        return validateUsername(s).valid === false
      }),
      { numRuns: 100 },
    )
  })
})
