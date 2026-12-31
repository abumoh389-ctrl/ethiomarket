/**
 * engagementRate.test.js
 *
 * Property-based tests for engagement rate computation and tier classification.
 *
 * Validates: Requirements 9.1, 9.6
 * Property 21 (engagement rate formula bounds)
 */

import { describe, it, expect } from 'vitest'
import * as fc from 'fast-check'
import {
  computeEngagementRate,
  computeEngagement,
  computeEngagementTier,
  WEIGHT,
  referenceEngagementRate,
} from '../../../../../backend/src/lib/engagementRate.js'

describe('engagementRate', () => {
  it('computeEngagementRate is always >= 0 for valid impressions', () => {
    fc.assert(
      fc.property(
        fc.record({
          likes: fc.nat(1000),
          comments: fc.nat(1000),
          saves: fc.nat(1000),
          shares: fc.nat(1000),
          reposts: fc.nat(1000),
          impressions: fc.integer({ min: 1, max: 100000 }),
        }),
        (metrics) => {
          const rate = computeEngagementRate(metrics)
          return rate >= 0
        },
      ),
      { numRuns: 100 },
    )
  })

  it('computeEngagementRate returns 0 when impressions <= 0', () => {
    fc.assert(
      fc.property(
        fc.record({
          likes: fc.nat(1000),
          comments: fc.nat(1000),
          saves: fc.nat(1000),
          shares: fc.nat(1000),
          reposts: fc.nat(1000),
        }),
        fc.oneof(
          fc.constant(0),
          fc.integer({ min: -10000, max: -1 }),
        ),
        (interactions, impressions) => {
          return computeEngagementRate({ ...interactions, impressions }) === 0
        },
      ),
      { numRuns: 100 },
    )
  })

  it('computeEngagement is >= 0 for all non-negative inputs', () => {
    fc.assert(
      fc.property(
        fc.record({
          likes: fc.nat(1000),
          comments: fc.nat(1000),
          saves: fc.nat(1000),
          shares: fc.nat(1000),
          reposts: fc.nat(1000),
        }),
        (metrics) => {
          return computeEngagement(metrics) >= 0
        },
      ),
      { numRuns: 100 },
    )
  })

  it('tier ordering is monotone at threshold boundaries', () => {
    // Thresholds: low < 0.01, medium 0.01–0.05, high 0.05–0.15, viral >= 0.15
    const tierOrder = { low: 0, medium: 1, high: 2, viral: 3 }

    const low = computeEngagementTier(0.005)
    const medium = computeEngagementTier(0.01)
    const high = computeEngagementTier(0.05)
    const viral = computeEngagementTier(0.15)

    expect(tierOrder[low]).toBeLessThan(tierOrder[medium])
    expect(tierOrder[medium]).toBeLessThan(tierOrder[high])
    expect(tierOrder[high]).toBeLessThan(tierOrder[viral])

    expect(low).toBe('low')
    expect(medium).toBe('medium')
    expect(high).toBe('high')
    expect(viral).toBe('viral')
  })
})
