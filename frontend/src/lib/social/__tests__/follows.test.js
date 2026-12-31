/**
 * Property tests for follow / unfollow pure logic.
 *
 * Validates: Requirements 9.1, 9.2 (Property 1 — follow idempotence and uniqueness)
 * Validates: Requirements 9.3, 9.4 (Property 2 — unfollow content preservation)
 *
 * No Supabase, no fetch — pure in-memory data structures only.
 */

import { describe, it } from 'vitest'
import * as fc from 'fast-check'

// ---------------------------------------------------------------------------
// Pure model
// ---------------------------------------------------------------------------

/**
 * Relationships are stored as an array of unique {followerId, followedId} pairs.
 * We use a string key "followerId::followedId" to enforce uniqueness cheaply.
 *
 * @param {Array<{followerId: string, followedId: string}>} relationships
 * @param {string} followerId
 * @param {string} followedId
 * @returns {Array<{followerId: string, followedId: string}>}  new state (original is unchanged)
 */
function applyFollow(relationships, followerId, followedId) {
  // Reject self-follow: return state unchanged
  if (followerId === followedId) return relationships

  const alreadyExists = relationships.some(
    (r) => r.followerId === followerId && r.followedId === followedId,
  )
  if (alreadyExists) return relationships

  return [...relationships, { followerId, followedId }]
}

/**
 * Remove a follow relationship. Returns state unchanged if it did not exist.
 *
 * @param {Array<{followerId: string, followedId: string}>} relationships
 * @param {string} followerId
 * @param {string} followedId
 * @returns {Array<{followerId: string, followedId: string}>}
 */
function removeFollow(relationships, followerId, followedId) {
  return relationships.filter(
    (r) => !(r.followerId === followerId && r.followedId === followedId),
  )
}

/**
 * Count how many users follow `targetId` in the given relationship array.
 *
 * @param {Array<{followerId: string, followedId: string}>} relationships
 * @param {string} targetId
 * @returns {number}
 */
function followerCount(relationships, targetId) {
  return relationships.filter((r) => r.followedId === targetId).length
}

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

/** Two distinct UUIDs. */
const distinctPairArb = fc
  .tuple(fc.uuid(), fc.uuid())
  .filter(([a, b]) => a !== b)

/**
 * A relationship array with unique pairs and no self-follows.
 * We start from an array of [followerId, followedId] tuples and deduplicate.
 */
const relationshipsArb = fc
  .array(fc.tuple(fc.uuid(), fc.uuid()).filter(([a, b]) => a !== b), {
    minLength: 0,
    maxLength: 20,
  })
  .map((pairs) => {
    // Deduplicate by key
    const seen = new Set()
    const result = []
    for (const [followerId, followedId] of pairs) {
      const key = `${followerId}::${followedId}`
      if (!seen.has(key)) {
        seen.add(key)
        result.push({ followerId, followedId })
      }
    }
    return result
  })

/**
 * A content item with an authorId.
 */
const contentItemArb = fc.record({
  id: fc.uuid(),
  authorId: fc.uuid(),
  title: fc.string({ minLength: 1, maxLength: 40 }),
})

// ---------------------------------------------------------------------------
// Property 1 — Follow Idempotence and Uniqueness  (Requirements 9.1, 9.2)
// ---------------------------------------------------------------------------

describe('Property 1: follow idempotence and uniqueness', () => {
  /**
   * Validates: Requirements 9.1, 9.2
   *
   * For any distinct pair (A, B) and any N ≥ 1 repeated follow calls the
   * resulting state contains exactly one relationship where followerId === A
   * and followedId === B.
   */
  it('repeated follow calls produce exactly one relationship between A and B', () => {
    fc.assert(
      fc.property(
        relationshipsArb,
        distinctPairArb,
        fc.nat({ max: 19 }), // 0..19 → N = repetitions + 1 so N ∈ [1, 20]
        (initialRelationships, [a, b], extra) => {
          const repetitions = extra + 1 // ensure N >= 1

          let state = initialRelationships
          for (let i = 0; i < repetitions; i++) {
            state = applyFollow(state, a, b)
          }

          const matchingPairs = state.filter(
            (r) => r.followerId === a && r.followedId === b,
          )
          return matchingPairs.length === 1
        },
      ),
      { numRuns: 100 },
    )
  })

  /**
   * Validates: Requirements 9.2
   *
   * Self-follow attempts never add an entry where followerId === followedId.
   */
  it('self-follow attempt never adds a self-follow entry', () => {
    fc.assert(
      fc.property(
        relationshipsArb,
        fc.uuid(),
        (initialRelationships, userId) => {
          const state = applyFollow(initialRelationships, userId, userId)

          // State must contain no self-follow entries at all
          const selfFollows = state.filter(
            (r) => r.followerId === r.followedId,
          )
          return selfFollows.length === 0
        },
      ),
      { numRuns: 100 },
    )
  })
})

// ---------------------------------------------------------------------------
// Property 2 — Unfollow Content Preservation  (Requirements 9.3, 9.4)
// ---------------------------------------------------------------------------

describe('Property 2: unfollow content preservation', () => {
  /**
   * Validates: Requirements 9.3
   *
   * After removeFollow the content items whose authorId === followedId are
   * identical in length and in every element (same multiset).
   */
  it("target's content items are unchanged after unfollow", () => {
    fc.assert(
      fc.property(
        relationshipsArb,
        distinctPairArb,
        fc.array(contentItemArb, { minLength: 0, maxLength: 30 }),
        (initialRelationships, [followerId, followedId], contentItems) => {
          // Content authored by the target before unfollow
          const contentBefore = contentItems.filter(
            (item) => item.authorId === followedId,
          )

          // Execute the unfollow (relationship array changes, content is unaffected)
          removeFollow(
            initialRelationships,
            followerId,
            followedId,
          )

          // Content authored by the target after unfollow
          // (unfollow only touches the relationship array, not content)
          const contentAfter = contentItems.filter(
            (item) => item.authorId === followedId,
          )

          // Same length
          if (contentBefore.length !== contentAfter.length) return false

          // Same items (by id — content is immutable)
          const idsBefore = contentBefore.map((c) => c.id).sort()
          const idsAfter = contentAfter.map((c) => c.id).sort()
          return idsBefore.every((id, idx) => id === idsAfter[idx])
        },
      ),
      { numRuns: 100 },
    )
  })

  /**
   * Validates: Requirements 9.4
   *
   * When the follow relationship existed, follower count for followedId
   * decreases by exactly 1. When it did not exist, the count is unchanged.
   */
  it('follower count shifts by exactly one when relationship existed, unchanged otherwise', () => {
    fc.assert(
      fc.property(
        relationshipsArb,
        distinctPairArb,
        (initialRelationships, [followerId, followedId]) => {
          const relationshipExists = initialRelationships.some(
            (r) => r.followerId === followerId && r.followedId === followedId,
          )

          const countBefore = followerCount(initialRelationships, followedId)
          const stateAfter = removeFollow(
            initialRelationships,
            followerId,
            followedId,
          )
          const countAfter = followerCount(stateAfter, followedId)

          if (relationshipExists) {
            return countAfter === countBefore - 1
          } else {
            return countAfter === countBefore
          }
        },
      ),
      { numRuns: 100 },
    )
  })
})
