import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'

describe('toolchain smoke test', () => {
  it('vitest is working', () => {
    expect(true).toBe(true)
  })

  it('fast-check property: any integer equals itself', () => {
    fc.assert(
      fc.property(fc.integer(), (n) => {
        return n === n
      })
    )
  })
})
