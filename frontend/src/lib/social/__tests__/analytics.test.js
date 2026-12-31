/**
 * analytics.test.js
 *
 * Property 13 — Analytics Reference-Model Equivalence
 *
 * Reference model: for each (itemType, itemId) group, deduplication mirrors
 * the unique constraint on (viewer_identity, item_type, item_id, viewed_date),
 * where viewer_identity = viewerId ?? viewerKey.
 *
 *   uniqueViewers = count of distinct viewer identities across deduplicated rows
 *   totalViews    = count of deduplicated rows
 *
 * Property: dedupeAndCountViews output equals the reference computation for
 * any generated raw view records.
 *
 * Validates: Requirements 14.1, 14.2, 13.3
 */

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { dedupeAndCountViews, viewIdentity } from "../dedupe.js";

// ---------------------------------------------------------------------------
// Reference implementation (independent, straightforward computation)
// ---------------------------------------------------------------------------

/**
 * Straightforward reference model for view aggregation.
 *
 * Steps:
 *   1. Deduplicate by (identity, itemType, itemId, viewedDate).
 *   2. For each (itemType, itemId) group, count deduplicated rows (totalViews)
 *      and count distinct identities within that group (uniqueViewers).
 *
 * @param {Array<{ viewer_id?: string|null, viewer_key: string, item_type: string, item_id: string, viewed_date: string }>} records
 * @returns {Map<string, { totalViews: number, uniqueViewers: number }>}
 */
function referenceDedupeAndCount(records) {
  // Step 1: deduplicate
  const dedupeKeys = new Set();
  const deduped = [];
  for (const r of records) {
    const identity = viewIdentity({ viewerKey: r.viewer_key, viewerId: r.viewer_id });
    const key = `${identity}::${r.item_type}::${r.item_id}::${r.viewed_date}`;
    if (!dedupeKeys.has(key)) {
      dedupeKeys.add(key);
      deduped.push({ ...r, _identity: identity });
    }
  }

  // Step 2: aggregate per (itemType, itemId)
  const groups = new Map();
  for (const r of deduped) {
    const itemKey = `${r.item_type}:${r.item_id}`;
    if (!groups.has(itemKey)) {
      groups.set(itemKey, { totalViews: 0, viewerSet: new Set() });
    }
    const g = groups.get(itemKey);
    g.totalViews += 1;
    g.viewerSet.add(r._identity);
  }

  const result = new Map();
  for (const [key, { totalViews, viewerSet }] of groups) {
    result.set(key, { totalViews, uniqueViewers: viewerSet.size });
  }
  return result;
}

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

const ITEM_TYPES = ["product", "worker_service", "daily_job", "organization_job", "portfolio_project"];
const ITEM_IDS = [
  "11111111-1111-1111-1111-111111111111",
  "22222222-2222-2222-2222-222222222222",
  "33333333-3333-3333-3333-333333333333",
];
const VIEWER_KEYS = ["vk-a", "vk-b", "vk-c", "vk-d"];
const VIEWER_IDS = [null, "user-1", "user-2", "user-3"];
const DATES = ["2024-01-01", "2024-01-02", "2024-01-03"];

/** Generates a single raw view record using constrained pools to produce
 *  interesting duplicates within the generated batch. */
const arbViewRecord = fc.record({
  viewer_id: fc.constantFrom(...VIEWER_IDS),
  viewer_key: fc.constantFrom(...VIEWER_KEYS),
  item_type: fc.constantFrom(...ITEM_TYPES),
  item_id: fc.constantFrom(...ITEM_IDS),
  viewed_date: fc.constantFrom(...DATES),
});

/** Generates a batch of 0–50 raw view records with intentional overlaps. */
const arbViewRecords = fc.array(arbViewRecord, { minLength: 0, maxLength: 50 });

/** A wider arbitrary using full UUIDs (less overlap, checks sparse cases). */
const arbViewRecordWide = fc.record({
  viewer_id: fc.option(fc.uuid(), { nil: null }),
  viewer_key: fc.string({ minLength: 1, maxLength: 32 }),
  item_type: fc.constantFrom(...ITEM_TYPES),
  item_id: fc.uuid(),
  viewed_date: fc.constantFrom(...DATES),
});
const arbViewRecordsWide = fc.array(arbViewRecordWide, { minLength: 0, maxLength: 30 });

// ---------------------------------------------------------------------------
// Property 13 — dedupeAndCountViews equals reference model
// Validates: Requirements 14.1, 14.2, 13.3
// ---------------------------------------------------------------------------

describe("Property 13 — Analytics Reference-Model Equivalence (Requirements 14.1, 14.2, 13.3)", () => {
  it("dedupeAndCountViews matches reference for records with constrained (overlapping) pool", () => {
    fc.assert(
      fc.property(arbViewRecords, (records) => {
        const actual = dedupeAndCountViews(records);
        const expected = referenceDedupeAndCount(records);

        // Both maps must have the same keys
        expect(actual.size).toBe(expected.size);

        for (const [key, exp] of expected) {
          expect(actual.has(key)).toBe(true);
          const act = actual.get(key);
          expect(act.totalViews).toBe(exp.totalViews);
          expect(act.uniqueViewers).toBe(exp.uniqueViewers);
        }
      }),
      { numRuns: 300 }
    );
  });

  it("dedupeAndCountViews matches reference for sparse records (wide UUIDs)", () => {
    fc.assert(
      fc.property(arbViewRecordsWide, (records) => {
        const actual = dedupeAndCountViews(records);
        const expected = referenceDedupeAndCount(records);

        expect(actual.size).toBe(expected.size);

        for (const [key, exp] of expected) {
          expect(actual.has(key)).toBe(true);
          const act = actual.get(key);
          expect(act.totalViews).toBe(exp.totalViews);
          expect(act.uniqueViewers).toBe(exp.uniqueViewers);
        }
      }),
      { numRuns: 200 }
    );
  });

  it("dedupeAndCountViews returns empty map for empty input", () => {
    const result = dedupeAndCountViews([]);
    expect(result.size).toBe(0);
  });

  it("totalViews >= uniqueViewers for every item key", () => {
    fc.assert(
      fc.property(arbViewRecords, (records) => {
        const stats = dedupeAndCountViews(records);
        for (const [, { totalViews, uniqueViewers }] of stats) {
          expect(totalViews).toBeGreaterThanOrEqual(uniqueViewers);
        }
      }),
      { numRuns: 200 }
    );
  });

  it("duplicate records produce same result as single record for the same view", () => {
    fc.assert(
      fc.property(arbViewRecord, fc.integer({ min: 2, max: 10 }), (record, n) => {
        const records = Array.from({ length: n }, () => ({ ...record }));
        const stats = dedupeAndCountViews(records);
        const itemKey = `${record.item_type}:${record.item_id}`;
        expect(stats.has(itemKey)).toBe(true);
        const { totalViews, uniqueViewers } = stats.get(itemKey);
        // All are the same view — deduped to exactly 1
        expect(totalViews).toBe(1);
        expect(uniqueViewers).toBe(1);
      }),
      { numRuns: 200 }
    );
  });

  it("two distinct viewer identities on the same item on the same date produce uniqueViewers = 2", () => {
    const base = {
      item_type: "product",
      item_id: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      viewed_date: "2024-01-01",
    };
    const records = [
      { ...base, viewer_id: null, viewer_key: "vk-x" },
      { ...base, viewer_id: null, viewer_key: "vk-y" },
    ];
    const stats = dedupeAndCountViews(records);
    const itemKey = `${base.item_type}:${base.item_id}`;
    expect(stats.get(itemKey).totalViews).toBe(2);
    expect(stats.get(itemKey).uniqueViewers).toBe(2);
  });

  it("same viewer on different dates on the same item counts as multiple totalViews but 1 uniqueViewer", () => {
    const base = {
      item_type: "product",
      item_id: "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
      viewer_id: null,
      viewer_key: "vk-z",
    };
    const records = [
      { ...base, viewed_date: "2024-01-01" },
      { ...base, viewed_date: "2024-01-02" },
      { ...base, viewed_date: "2024-01-03" },
    ];
    const stats = dedupeAndCountViews(records);
    const itemKey = `${base.item_type}:${base.item_id}`;
    expect(stats.get(itemKey).totalViews).toBe(3);
    expect(stats.get(itemKey).uniqueViewers).toBe(1);
  });
});
