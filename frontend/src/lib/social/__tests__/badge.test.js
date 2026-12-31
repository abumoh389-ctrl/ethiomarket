/**
 * badge.test.js
 *
 * Property 12 — Entrance Animation Play-Once
 *
 * Properties verified:
 *   - For itemId and createdAt within the 48 h window, evaluateEntrance called
 *     N >= 2 times returns shouldAnimate = true only on the first call.
 *   - For createdAt outside the 48 h window, shouldAnimate is always false.
 *   - A fresh createSessionMemo treats each itemId independently.
 *
 * Validates: Requirements 20.1, 20.2, 20.5
 */

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import {
  evaluateEntrance,
  NEW_ITEM_WINDOW_MS,
  createSessionMemo,
} from "../badgeWindow.js";

// ---------------------------------------------------------------------------
// In-memory storage factory (injected per test to get fresh state)
// ---------------------------------------------------------------------------

function inMemoryStorage() {
  const map = Object.create(null);
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
    },
    setItem(key, value) {
      map[key] = String(value);
    },
    removeItem(key) {
      delete map[key];
    },
  };
}

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

const NOW = 1_700_000_000_000; // fixed reference epoch ms

/** createdAt within [now - 47h, now] — strictly inside the 48 h window. */
const arbCreatedAtInWindow = fc.integer({
  min: NOW - NEW_ITEM_WINDOW_MS + 1,
  max: NOW,
});

/** createdAt strictly outside the 48 h window (more than 48 h ago). */
const arbCreatedAtOutside = fc.integer({
  min: NOW - NEW_ITEM_WINDOW_MS * 10,
  max: NOW - NEW_ITEM_WINDOW_MS - 1,
});

/** Future createdAt — also outside (not yet "new"). */
const arbCreatedAtFuture = fc.integer({ min: NOW + 1, max: NOW + 1_000_000 });

const arbItemId = fc.uuid();
const arbN = fc.integer({ min: 2, max: 10 });

// ---------------------------------------------------------------------------
// Property 12a — shouldAnimate is true exactly once per session per item
// Validates: Requirements 20.1, 20.2
// ---------------------------------------------------------------------------

describe("Property 12 — Entrance Animation Play-Once (Requirements 20.1, 20.2, 20.5)", () => {
  it("shouldAnimate is true only on the first call for items within the window (N >= 2 calls)", () => {
    fc.assert(
      fc.property(arbItemId, arbCreatedAtInWindow, arbN, (itemId, createdAt, n) => {
        const memo = createSessionMemo({ storage: inMemoryStorage() });

        const results = [];
        for (let i = 0; i < n; i++) {
          results.push(evaluateEntrance({ itemId, createdAt, now: NOW, memo }));
        }

        // All calls must return isNew = true (item is within window)
        expect(results.every((r) => r.isNew === true)).toBe(true);

        // shouldAnimate is true exactly on the first call
        expect(results[0].shouldAnimate).toBe(true);
        for (let i = 1; i < n; i++) {
          expect(results[i].shouldAnimate).toBe(false);
        }
      }),
      { numRuns: 200 }
    );
  });

  // ---------------------------------------------------------------------------
  // Property 12b — shouldAnimate is never true for items outside the window
  // Validates: Requirements 20.5
  // ---------------------------------------------------------------------------

  it("shouldAnimate is always false for createdAt outside the 48 h window", () => {
    fc.assert(
      fc.property(arbItemId, arbCreatedAtOutside, arbN, (itemId, createdAt, n) => {
        const memo = createSessionMemo({ storage: inMemoryStorage() });

        for (let i = 0; i < n; i++) {
          const result = evaluateEntrance({ itemId, createdAt, now: NOW, memo });
          expect(result.isNew).toBe(false);
          expect(result.shouldAnimate).toBe(false);
        }
      }),
      { numRuns: 200 }
    );
  });

  it("shouldAnimate is always false for future createdAt", () => {
    fc.assert(
      fc.property(arbItemId, arbCreatedAtFuture, (itemId, createdAt) => {
        const memo = createSessionMemo({ storage: inMemoryStorage() });
        const result = evaluateEntrance({ itemId, createdAt, now: NOW, memo });
        expect(result.shouldAnimate).toBe(false);
      }),
      { numRuns: 100 }
    );
  });

  // ---------------------------------------------------------------------------
  // Property 12c — fresh memo treats each itemId independently
  // Validates: Requirements 20.2
  // ---------------------------------------------------------------------------

  it("fresh createSessionMemo treats each itemId independently", () => {
    fc.assert(
      fc.property(
        fc.array(fc.uuid(), { minLength: 2, maxLength: 8 }),
        arbCreatedAtInWindow,
        (itemIds, createdAt) => {
          // Single fresh memo shared across distinct ids
          const memo = createSessionMemo({ storage: inMemoryStorage() });

          for (const itemId of itemIds) {
            // First call for each distinct id must animate
            const first = evaluateEntrance({ itemId, createdAt, now: NOW, memo });
            expect(first.shouldAnimate).toBe(true);

            // Second call for the same id must not animate
            const second = evaluateEntrance({ itemId, createdAt, now: NOW, memo });
            expect(second.shouldAnimate).toBe(false);
          }
        }
      ),
      { numRuns: 200 }
    );
  });

  it("two separate fresh memos for the same itemId each animate once", () => {
    fc.assert(
      fc.property(arbItemId, arbCreatedAtInWindow, (itemId, createdAt) => {
        const memo1 = createSessionMemo({ storage: inMemoryStorage() });
        const memo2 = createSessionMemo({ storage: inMemoryStorage() });

        // First memo: first call animates
        expect(evaluateEntrance({ itemId, createdAt, now: NOW, memo: memo1 }).shouldAnimate).toBe(true);
        // First memo: second call does not animate
        expect(evaluateEntrance({ itemId, createdAt, now: NOW, memo: memo1 }).shouldAnimate).toBe(false);

        // Second (independent) memo: first call also animates
        expect(evaluateEntrance({ itemId, createdAt, now: NOW, memo: memo2 }).shouldAnimate).toBe(true);
      }),
      { numRuns: 200 }
    );
  });
});
