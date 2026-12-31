/**
 * Property-based tests for feed assembly logic.
 *
 * Property 3: Following Feed Membership and Ordering
 *   Validates: Requirements 10.1, 10.3
 *
 * Property 4: Content Type Identity Round Trip
 *   Validates: Requirements 2.1, 2.2, 2.3
 */

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import {
  CONTENT_TYPES,
  assembleFollowingFeed,
  referenceFeedModel,
  mapFeedItem,
  normalizeFeedRow,
} from "../feedAssembly.js";

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

/** A visibility value that the feed understands. */
const arbVisibility = fc.constantFrom("public", "followers", "private");

/**
 * A safe ISO-string date arbitrary.
 * fc.date() can produce invalid Date instances during shrinking; we guard
 * against that by checking isNaN before calling toISOString().
 */
const arbIsoDate = fc
  .date({ min: new Date(1), max: new Date(Date.now() + 1e9) })
  .filter((d) => !isNaN(d.getTime()))
  .map((d) => d.toISOString());

/**
 * A single content item record.
 */
const arbItem = fc.record({
  id: fc.uuid(),
  type: fc.constantFrom(...CONTENT_TYPES),
  authorId: fc.uuid(),
  visibility: arbVisibility,
  createdAt: arbIsoDate,
});

// ---------------------------------------------------------------------------
// Property 3: Following Feed Membership and Ordering
// **Validates: Requirements 10.1, 10.3**
// ---------------------------------------------------------------------------

describe("Property 3: Following Feed Membership and Ordering", () => {
  it(
    "assembleFollowingFeed and referenceFeedModel return identical item arrays for any input",
    () => {
      fc.assert(
        fc.property(
          fc.array(fc.uuid(), { minLength: 1, maxLength: 5 }),
          fc.array(arbItem, { minLength: 0, maxLength: 20 }),
          (followedIds, items) => {
            // Use the same fixed 'now' so both models agree on the recency window.
            const now = Date.now();
            const actual = assembleFollowingFeed({ followedIds, items, now });
            const expected = referenceFeedModel({ followedIds, items, now });

            // Same length.
            expect(actual.length).toBe(expected.length);

            // Same items in same order (by identity: id + type).
            for (let i = 0; i < actual.length; i++) {
              expect(actual[i].id).toBe(expected[i].id);
              expect(actual[i].type).toBe(expected[i].type);
            }
          }
        ),
        { numRuns: 100 }
      );
    }
  );

  it(
    "all returned items have authorId in followedIds and are not private",
    () => {
      fc.assert(
        fc.property(
          fc.array(fc.uuid(), { minLength: 1, maxLength: 5 }),
          fc.array(arbItem, { minLength: 0, maxLength: 20 }),
          (followedIds, items) => {
            const now = Date.now();
            const result = assembleFollowingFeed({ followedIds, items, now });
            const followedSet = new Set(followedIds);

            for (const item of result) {
              expect(followedSet.has(item.authorId)).toBe(true);
              expect(item.visibility).not.toBe("private");
            }
          }
        ),
        { numRuns: 100 }
      );
    }
  );

  it(
    "consecutive items in the feed have non-increasing timestamps",
    () => {
      fc.assert(
        fc.property(
          fc.array(fc.uuid(), { minLength: 1, maxLength: 5 }),
          fc.array(arbItem, { minLength: 0, maxLength: 20 }),
          (followedIds, items) => {
            const now = Date.now();
            const result = assembleFollowingFeed({ followedIds, items, now });

            for (let i = 1; i < result.length; i++) {
              const tPrev = Date.parse(
                result[i - 1].publishedAt ?? result[i - 1].createdAt
              );
              const tCurr = Date.parse(
                result[i].publishedAt ?? result[i].createdAt
              );
              // Descending: each item's timestamp must be <= previous.
              expect(tPrev).toBeGreaterThanOrEqual(tCurr);
            }
          }
        ),
        { numRuns: 100 }
      );
    }
  );

  it(
    "no items from non-followed accounts appear in the feed",
    () => {
      fc.assert(
        fc.property(
          // Generate a small set of followed accounts.
          fc.array(fc.uuid(), { minLength: 1, maxLength: 3 }),
          fc.array(arbItem, { minLength: 1, maxLength: 20 }),
          (followedIds, items) => {
            // Force all item authorIds to a fixed UUID that is guaranteed not
            // to be in followedIds (we filter followedIds to exclude it).
            const alienId = "00000000-0000-0000-0000-000000000000";
            const safeFollowedIds = followedIds.filter((id) => id !== alienId);

            const alienItems = items.map((item) => ({
              ...item,
              authorId: alienId,
              visibility: "public",
            }));

            const result = assembleFollowingFeed({
              followedIds: safeFollowedIds,
              items: alienItems,
              now: Date.now(),
            });

            // alienId is not followed, so the feed must be empty.
            expect(result.length).toBe(0);
          }
        ),
        { numRuns: 100 }
      );
    }
  );
});

// ---------------------------------------------------------------------------
// Property 4: Content Type Identity Round Trip
// **Validates: Requirements 2.1, 2.2, 2.3**
// ---------------------------------------------------------------------------

describe("Property 4: Content Type Identity Round Trip", () => {
  it(
    "mapFeedItem preserves id, type, and authorId exactly as given",
    () => {
      fc.assert(
        fc.property(arbItem, (item) => {
          const mapped = mapFeedItem(item);

          expect(mapped).not.toBeNull();
          expect(mapped.id).toBe(item.id);
          expect(mapped.type).toBe(item.type);
          expect(mapped.authorId).toBe(item.authorId);
        }),
        { numRuns: 100 }
      );
    }
  );

  it(
    "mapFeedItem always produces a type that is one of the CONTENT_TYPES constants",
    () => {
      fc.assert(
        fc.property(arbItem, (item) => {
          const mapped = mapFeedItem(item);
          expect(CONTENT_TYPES).toContain(mapped.type);
        }),
        { numRuns: 100 }
      );
    }
  );

  it(
    "mapFeedItem returns null for non-object input",
    () => {
      for (const bad of [null, undefined, 42, "string", true]) {
        expect(mapFeedItem(bad)).toBeNull();
      }
    }
  );

  it(
    "type survives assembleFollowingFeed: items recovered from the feed keep their original type",
    () => {
      fc.assert(
        fc.property(
          fc.array(fc.uuid(), { minLength: 1, maxLength: 5 }),
          fc.array(arbItem, { minLength: 0, maxLength: 20 }),
          (followedIds, items) => {
            const now = Date.now();
            const feedItems = assembleFollowingFeed({
              followedIds,
              items,
              now,
            });

            // Build a lookup from id -> original item.
            const originalById = new Map(items.map((it) => [it.id, it]));

            for (const feedItem of feedItems) {
              const original = originalById.get(feedItem.id);
              expect(original).toBeDefined();
              expect(feedItem.type).toBe(original.type);
            }
          }
        ),
        { numRuns: 100 }
      );
    }
  );

  it(
    "id survives assembleFollowingFeed: every item id in the feed matches an original input id",
    () => {
      fc.assert(
        fc.property(
          fc.array(fc.uuid(), { minLength: 1, maxLength: 5 }),
          fc.array(arbItem, { minLength: 0, maxLength: 20 }),
          (followedIds, items) => {
            const now = Date.now();
            const feedItems = assembleFollowingFeed({
              followedIds,
              items,
              now,
            });

            const inputIds = new Set(items.map((it) => it.id));

            for (const feedItem of feedItems) {
              expect(inputIds.has(feedItem.id)).toBe(true);
            }
          }
        ),
        { numRuns: 100 }
      );
    }
  );

  it(
    "mapFeedItem(item).id === item.id for any item with an id",
    () => {
      fc.assert(
        fc.property(arbItem, (item) => {
          const mapped = mapFeedItem(item);
          expect(mapped.id).toBe(item.id);
        }),
        { numRuns: 100 }
      );
    }
  );
});

// ---------------------------------------------------------------------------
// Unit coverage: raw backend feed row normalization (Requirements 2.2, 10.1)
// ---------------------------------------------------------------------------

describe("normalizeFeedRow unit coverage", () => {
  it("normalizes the get_following_feed RPC row shape", () => {
    const row = normalizeFeedRow({
      item_type: "worker_service",
      item_id: "11111111-1111-1111-1111-111111111111",
      poster_id: "22222222-2222-2222-2222-222222222222",
      title: "Interior painting",
      cover_path: "worker-portfolio/222/cover.jpg",
      published_at: "2026-01-02T03:04:05.000Z",
    });

    expect(row.type).toBe("worker_service");
    expect(row.id).toBe("11111111-1111-1111-1111-111111111111");
    expect(row.authorId).toBe("22222222-2222-2222-2222-222222222222");
    expect(row.title).toBe("Interior painting");
    expect(row.coverImagePath).toBe("worker-portfolio/222/cover.jpg");
    expect(row.publishedAt).toBe("2026-01-02T03:04:05.000Z");
  });

  it("maps backend fallback type aliases onto canonical content types", () => {
    const aliases = {
      product: "product",
      service: "worker_service",
      daily_job: "daily_job",
      organization_job: "organization_job",
      portfolio: "portfolio_project",
    };

    for (const [raw, canonical] of Object.entries(aliases)) {
      const row = normalizeFeedRow({
        type: raw,
        id: `id-${raw}`,
        created_at: "2026-01-02T03:04:05.000Z",
      });

      expect(row.type).toBe(canonical);
      expect(CONTENT_TYPES).toContain(canonical);
    }
  });

  it("reads fallback owner columns, title columns, and city/region location", () => {
    const row = normalizeFeedRow({
      type: "product",
      id: "prod-1",
      seller_id: "seller-1",
      name: "Walnut dining table",
      price_etb: 12000,
      created_at: "2026-01-03T00:00:00.000Z",
      city: "Bahir Dar",
      region: "Amhara",
    });

    expect(row.authorId).toBe("seller-1");
    expect(row.title).toBe("Walnut dining table");
    expect(row.location).toBe("Bahir Dar, Amhara");
    expect(row.publishedAt).toBe("2026-01-03T00:00:00.000Z");
    expect(row.description).toBeNull();
  });

  it("treats portfolio updates as their own content type", () => {
    const row = normalizeFeedRow({
      item_type: "portfolio_update",
      item_id: "pu-1",
      poster_id: "worker-9",
      body: "Second coat applied.",
      published_at: "2026-01-04T00:00:00.000Z",
    });

    expect(row.type).toBe("portfolio_update");
    expect(row.description).toBe("Second coat applied.");
  });

  it("returns null for non-object input and null type for unknown kinds", () => {
    expect(normalizeFeedRow(null)).toBeNull();
    expect(normalizeFeedRow("nope")).toBeNull();

    const unknown = normalizeFeedRow({ item_type: "mystery", item_id: "x" });
    expect(unknown.type).toBeNull();
  });

  it("preserves database identity through normalize + mapFeedItem", () => {
    const mapped = mapFeedItem(
      normalizeFeedRow({
        item_type: "portfolio_project",
        item_id: "pp-1",
        poster_id: "poster-1",
        published_at: "2026-01-05T00:00:00.000Z",
      })
    );

    expect(mapped.id).toBe("pp-1");
    expect(mapped.type).toBe("portfolio_project");
    expect(mapped.authorId).toBe("poster-1");
    expect(mapped.publishedAt).toBe("2026-01-05T00:00:00.000Z");
  });
});
