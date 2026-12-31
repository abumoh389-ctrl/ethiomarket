/**
 * engagement.test.js
 *
 * Property-based tests for like idempotence/uniqueness (Property 7) and
 * view deduplication idempotence (Property 8).
 *
 * Property 7 — Validates: Requirements 13.1, 13.2, 13.4
 * Property 8 — Validates: Requirements 13.5, 13.6, 14.2
 */

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import {
  isDuplicateView,
  dedupeAndCountViews,
} from "../dedupe.js";
import { analyticsSafePayload } from "../privacyPayload.js";

// ---------------------------------------------------------------------------
// Pure like model (no database, no I/O)
// ---------------------------------------------------------------------------

/**
 * Returns a new Set that includes the engagement key for the given
 * (userId, itemType, itemId) — unless userId is null/undefined (guest).
 *
 * @param {Set<string>} likeSet
 * @param {string|null|undefined} userId
 * @param {string} itemType
 * @param {string} itemId
 * @returns {Set<string>}
 */
function applyLike(likeSet, userId, itemType, itemId) {
  if (userId == null) {
    // Guest — no row stored (Requirement 13.4)
    return new Set(likeSet);
  }
  const key = `${userId}:${itemType}:${itemId}`;
  const next = new Set(likeSet);
  next.add(key);
  return next;
}

/**
 * Returns a new Set with the engagement key removed.
 *
 * @param {Set<string>} likeSet
 * @param {string} userId
 * @param {string} itemType
 * @param {string} itemId
 * @returns {Set<string>}
 */
function removeLike(likeSet, userId, itemType, itemId) {
  const key = `${userId}:${itemType}:${itemId}`;
  const next = new Set(likeSet);
  next.delete(key);
  return next;
}

/**
 * Counts matching engagement keys for a given (itemType, itemId).
 *
 * @param {Set<string>} likeSet
 * @param {string} itemType
 * @param {string} itemId
 * @returns {number}
 */
function countLikes(likeSet, itemType, itemId) {
  let count = 0;
  for (const key of likeSet) {
    // key format: "${userId}:${itemType}:${itemId}"
    // Split from the right on the last two colons to handle UUIDs in userId
    const suffix = `:${itemType}:${itemId}`;
    if (key.endsWith(suffix)) {
      count++;
    }
  }
  return count;
}

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

/** Non-empty UUID-like string to avoid accidental matches. */
const arbUserId = fc.uuid();
const arbItemType = fc
  .constantFrom(
    "product",
    "worker_service",
    "daily_job",
    "organization_job",
    "portfolio_project",
    "portfolio_update"
  )
  .chain((t) => fc.constant(t));
const arbItemId = fc.uuid();
const arbN = fc.integer({ min: 1, max: 20 });
const arbNAtLeast2 = fc.integer({ min: 2, max: 10 });

// ---------------------------------------------------------------------------
// Property 7 — Like idempotence and uniqueness
// Validates: Requirements 13.1, 13.2, 13.4
// ---------------------------------------------------------------------------

describe("Property 7 — Like idempotence and uniqueness (Requirements 13.1, 13.2, 13.4)", () => {
  it("applying applyLike N times yields exactly 1 entry and countLikes returns 1", () => {
    fc.assert(
      fc.property(arbUserId, arbItemType, arbItemId, arbN, (userId, itemType, itemId, n) => {
        let likeSet = new Set();
        for (let i = 0; i < n; i++) {
          likeSet = applyLike(likeSet, userId, itemType, itemId);
        }

        // Exactly one entry for this (userId, itemType, itemId)
        const key = `${userId}:${itemType}:${itemId}`;
        expect(likeSet.has(key)).toBe(true);

        // Count is exactly 1 regardless of N
        expect(countLikes(likeSet, itemType, itemId)).toBe(1);
      }),
      { numRuns: 100 }
    );
  });

  it("applyLike → removeLike → applyLike cycle yields count 1 (stable cycle)", () => {
    fc.assert(
      fc.property(arbUserId, arbItemType, arbItemId, (userId, itemType, itemId) => {
        let likeSet = new Set();

        // First like
        likeSet = applyLike(likeSet, userId, itemType, itemId);
        // Unlike
        likeSet = removeLike(likeSet, userId, itemType, itemId);
        expect(countLikes(likeSet, itemType, itemId)).toBe(0);

        // Like again
        likeSet = applyLike(likeSet, userId, itemType, itemId);
        expect(countLikes(likeSet, itemType, itemId)).toBe(1);
      }),
      { numRuns: 100 }
    );
  });

  it("guest (userId null) — applyLike adds no entry", () => {
    fc.assert(
      fc.property(arbItemType, arbItemId, (itemType, itemId) => {
        const likeSet = new Set();

        const afterNull = applyLike(likeSet, null, itemType, itemId);
        expect(afterNull.size).toBe(0);

        const afterUndefined = applyLike(likeSet, undefined, itemType, itemId);
        expect(afterUndefined.size).toBe(0);
      }),
      { numRuns: 100 }
    );
  });
});

// ---------------------------------------------------------------------------
// Property 8 — View deduplication idempotence
// Validates: Requirements 13.5, 13.6, 14.2
// ---------------------------------------------------------------------------

describe("Property 8 — View deduplication idempotence (Requirements 13.5, 13.6, 14.2)", () => {
  it("N repeated views within the daily window count as exactly 1 unique view", () => {
    fc.assert(
      fc.property(
        fc.option(fc.uuid(), { nil: null }),
        fc.string({ minLength: 1, maxLength: 40 }),
        fc.constantFrom("product", "worker_service", "daily_job", "portfolio_project"),
        fc.uuid(),
        fc.constant("2024-01-01"),
        arbNAtLeast2,
        (viewerId, viewerKey, itemType, itemId, viewedDate, n) => {
          // Build existingRecords by accumulating records as they would be stored,
          // simulating the unique-constraint check on each repeated view attempt.
          const existingRecords = [];

          for (let i = 0; i < n; i++) {
            const dup = isDuplicateView({
              existingRecords,
              viewerId,
              viewerKey,
              itemType,
              itemId,
              viewedDate,
            });

            if (i === 0) {
              // First attempt is always new
              expect(dup).toBe(false);
              // Persist the record (simulating DB insert)
              existingRecords.push({
                viewer_id: viewerId,
                viewer_key: viewerKey,
                item_type: itemType,
                item_id: itemId,
                viewed_date: viewedDate,
              });
            } else {
              // Subsequent attempts within the same window are duplicates
              expect(dup).toBe(true);
              // No record inserted — constraint suppresses it
            }
          }

          // The raw records array has exactly 1 entry
          expect(existingRecords.length).toBe(1);

          // dedupeAndCountViews over those records gives totalViews = 1
          const stats = dedupeAndCountViews(existingRecords);
          const itemKey = `${itemType}:${itemId}`;
          expect(stats.has(itemKey)).toBe(true);
          expect(stats.get(itemKey).totalViews).toBe(1);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("viewer identities are absent from analyticsSafePayload output", () => {
    fc.assert(
      fc.property(
        fc.uuid(),
        fc.string({ minLength: 1, maxLength: 40 }),
        fc.record({
          some_stat: fc.integer({ min: 0, max: 1_000_000 }),
          total_views: fc.integer({ min: 0, max: 1_000_000 }),
        }),
        (viewerId, viewerKey, extraStats) => {
          const rawPayload = {
            viewer_id: viewerId,
            viewerKey: viewerKey,
            viewer_key: viewerKey,
            ...extraStats,
          };

          const safe = analyticsSafePayload(rawPayload);

          // Viewer identity keys must be absent
          expect(Object.prototype.hasOwnProperty.call(safe, "viewer_id")).toBe(false);
          expect(Object.prototype.hasOwnProperty.call(safe, "viewerKey")).toBe(false);
          expect(Object.prototype.hasOwnProperty.call(safe, "viewer_key")).toBe(false);

          // Non-viewer stats are retained
          expect(safe.some_stat).toBe(extraStats.some_stat);
          expect(safe.total_views).toBe(extraStats.total_views);
        }
      ),
      { numRuns: 100 }
    );
  });

  it("analyticsSafePayload: specific example { viewer_id, viewerKey, some_stat }", () => {
    const safe = analyticsSafePayload({
      viewer_id: "abc",
      viewerKey: "xyz",
      some_stat: 42,
    });

    expect(Object.prototype.hasOwnProperty.call(safe, "viewer_id")).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(safe, "viewerKey")).toBe(false);
    expect(safe.some_stat).toBe(42);
  });
});
