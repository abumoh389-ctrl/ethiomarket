/**
 * privacy.test.js
 *
 * Property-based tests for public payload privacy (Property 9).
 *
 * **Validates: Requirements 3.2, 16.2, 15.4, 5.1**
 *
 * All properties use fast-check with 100 iterations minimum and never
 * mutate the input, verifying the behaviour of the pure functions in
 * privacyPayload.js across randomly generated payloads.
 */

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import {
  filterPublicProfilePayload,
  filterPortfolioAccess,
  analyticsSafePayload,
  PHONE_VISIBILITY,
  PORTFOLIO_VISIBILITY,
} from "../privacyPayload.js";

// ---------------------------------------------------------------------------
// Shared arbitraries
// ---------------------------------------------------------------------------

/** Phone field names defined in privacyPayload.js */
const PHONE_KEYS = ["phone", "seller_phone", "contact_phone", "phone_number"];

/** Non-public phone_visibility values to test with. */
const arbNonPublicVisibility = fc.constantFrom(
  undefined,
  null,
  "private",
  "PRIVATE",
  "unknown"
);

/** Arbitrary phone string — a non-empty string simulating a real phone number. */
const arbPhoneValue = fc.stringMatching(/^\+?[0-9]{7,15}$/);

/**
 * Arbitrary profile payload with optional phone fields and a given
 * phone_visibility value.
 */
function arbProfileWith(visibilityArb) {
  return fc.record(
    {
      id: fc.uuid(),
      name: fc.string({ minLength: 1, maxLength: 40 }),
      phone: fc.option(arbPhoneValue, { nil: null }),
      seller_phone: fc.option(arbPhoneValue, { nil: null }),
      contact_phone: fc.option(arbPhoneValue, { nil: null }),
      phone_number: fc.option(arbPhoneValue, { nil: null }),
      phone_visibility: visibilityArb,
      bio: fc.option(fc.string({ maxLength: 100 }), { nil: undefined }),
    },
    { withDeletedKeys: false }
  );
}

/**
 * Arbitrary profile-like object with extra keys, some of which start with
 * "notify_" or "password".
 */
const arbProfileWithPrivateKeys = fc.record({
  id: fc.uuid(),
  name: fc.string({ minLength: 1, maxLength: 30 }),
  phone_visibility: fc.constant("public"),
  notify_likes: fc.boolean(),
  notify_messages: fc.boolean(),
  notify_followers: fc.boolean(),
  password: fc.string({ minLength: 8, maxLength: 20 }),
  password_hash: fc.string({ minLength: 8, maxLength: 20 }),
  safe_field: fc.string({ minLength: 1, maxLength: 10 }),
});

/** Arbitrary portfolio access options. */
const arbPortfolioVisibility = fc.constantFrom(
  PORTFOLIO_VISIBILITY.PUBLIC,
  PORTFOLIO_VISIBILITY.FOLLOWERS,
  PORTFOLIO_VISIBILITY.PRIVATE
);

// ---------------------------------------------------------------------------
// Property 9.1 — Non-public phone_visibility → phone fields nulled
// Validates: Requirements 3.2, 16.2
// ---------------------------------------------------------------------------

describe(
  "Property 9.1 — Non-public phone visibility nulls all phone fields (Req 3.2, 16.2)",
  () => {
    it("phone/seller_phone/contact_phone/phone_number are null when visibility is not public", () => {
      fc.assert(
        fc.property(
          arbProfileWith(arbNonPublicVisibility),
          (profile) => {
            const result = filterPublicProfilePayload(profile);

            for (const key of PHONE_KEYS) {
              if (Object.prototype.hasOwnProperty.call(profile, key)) {
                expect(result[key]).toBeNull();
              }
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  }
);

// ---------------------------------------------------------------------------
// Property 9.2 — Public phone_visibility → phone value preserved
// Validates: Requirements 16.2
// ---------------------------------------------------------------------------

describe(
  "Property 9.2 — Public phone visibility preserves phone value (Req 16.2)",
  () => {
    it("phone/seller_phone/contact_phone/phone_number retain original values when visibility is public", () => {
      fc.assert(
        fc.property(
          arbProfileWith(fc.constant(PHONE_VISIBILITY.PUBLIC)),
          (profile) => {
            const result = filterPublicProfilePayload(profile);

            for (const key of PHONE_KEYS) {
              if (Object.prototype.hasOwnProperty.call(profile, key)) {
                expect(result[key]).toBe(profile[key]);
              }
            }
          }
        ),
        { numRuns: 100 }
      );
    });
  }
);

// ---------------------------------------------------------------------------
// Property 9.3 — notify_* and password* keys are always absent
// Validates: Requirements 15.4
// ---------------------------------------------------------------------------

describe(
  "Property 9.3 — Private settings keys (notify_*, password*) never appear in public payload (Req 15.4)",
  () => {
    it("no key starting with notify_ or password appears in filtered output", () => {
      fc.assert(
        fc.property(arbProfileWithPrivateKeys, (profile) => {
          const result = filterPublicProfilePayload(profile);

          for (const key of Object.keys(result)) {
            expect(key.startsWith("notify_")).toBe(false);
            expect(key.startsWith("password")).toBe(false);
          }

          // Safe fields must not be dropped
          expect(Object.prototype.hasOwnProperty.call(result, "safe_field")).toBe(
            true
          );
        }),
        { numRuns: 100 }
      );
    });

    it("notify_* and password* are dropped regardless of phone_visibility", () => {
      fc.assert(
        fc.property(
          fc.record({
            notify_likes: fc.boolean(),
            notify_new_follower: fc.boolean(),
            password: fc.string({ minLength: 8, maxLength: 20 }),
            password_hash: fc.string({ minLength: 60, maxLength: 60 }),
            phone_visibility: fc.constantFrom("public", "private", undefined),
            user_id: fc.uuid(),
          }),
          (payload) => {
            const result = filterPublicProfilePayload(payload);
            expect(
              Object.keys(result).some(
                (k) => k.startsWith("notify_") || k.startsWith("password")
              )
            ).toBe(false);
          }
        ),
        { numRuns: 100 }
      );
    });
  }
);

// ---------------------------------------------------------------------------
// Property 9.4 — filterPublicProfilePayload never mutates input
// Validates: Requirements 3.2, 16.2
// ---------------------------------------------------------------------------

describe(
  "Property 9.4 — filterPublicProfilePayload never mutates the input object (Req 3.2, 16.2)",
  () => {
    it("original object is deeply equal before and after the call", () => {
      fc.assert(
        fc.property(
          fc.record({
            id: fc.uuid(),
            phone: fc.option(arbPhoneValue, { nil: null }),
            seller_phone: fc.option(arbPhoneValue, { nil: null }),
            phone_visibility: fc.constantFrom(
              "public",
              "private",
              "unknown",
              undefined
            ),
            notify_likes: fc.boolean(),
            password: fc.string({ minLength: 8, maxLength: 20 }),
            some_field: fc.string({ maxLength: 20 }),
          }),
          (payload) => {
            // Deep-clone snapshot before the call
            const snapshot = JSON.parse(JSON.stringify(payload));

            filterPublicProfilePayload(payload);

            // The original object must be unchanged
            expect(payload).toEqual(snapshot);
          }
        ),
        { numRuns: 100 }
      );
    });
  }
);

// ---------------------------------------------------------------------------
// Property 9.5 — filterPortfolioAccess: private + non-owner → no access
// Validates: Requirements 5.1, 15.4
// ---------------------------------------------------------------------------

describe(
  "Property 9.5 — Private portfolio is inaccessible to non-owners (Req 5.1, 15.4)",
  () => {
    it("canViewProfile and canViewProject are false when visibility is private and isOwner is false", () => {
      fc.assert(
        fc.property(
          fc.boolean(), // viewerFollowsAuthor — irrelevant for private
          (viewerFollowsAuthor) => {
            const result = filterPortfolioAccess({
              portfolioVisibility: PORTFOLIO_VISIBILITY.PRIVATE,
              projectVisibility: PORTFOLIO_VISIBILITY.PRIVATE,
              viewerFollowsAuthor,
              isOwner: false,
            });

            expect(result.canViewProfile).toBe(false);
            expect(result.canViewProject).toBe(false);
          }
        ),
        { numRuns: 100 }
      );
    });
  }
);

// ---------------------------------------------------------------------------
// Property 9.6 — filterPortfolioAccess: public visibility → canViewProfile true
// Validates: Requirements 5.1
// ---------------------------------------------------------------------------

describe(
  "Property 9.6 — Public portfolio is always visible (Req 5.1)",
  () => {
    it("canViewProfile is true for any viewer when portfolioVisibility is public", () => {
      fc.assert(
        fc.property(
          fc.boolean(), // isOwner
          fc.boolean(), // viewerFollowsAuthor
          arbPortfolioVisibility, // projectVisibility (independent)
          (isOwner, viewerFollowsAuthor, projectVisibility) => {
            const result = filterPortfolioAccess({
              portfolioVisibility: PORTFOLIO_VISIBILITY.PUBLIC,
              projectVisibility,
              viewerFollowsAuthor,
              isOwner,
            });

            expect(result.canViewProfile).toBe(true);
          }
        ),
        { numRuns: 100 }
      );
    });
  }
);

// ---------------------------------------------------------------------------
// Property 9.7 — filterPortfolioAccess: followers visibility + follower → access
// Validates: Requirements 5.1, 16.2
// ---------------------------------------------------------------------------

describe(
  "Property 9.7 — Followers-only portfolio is visible to followers (Req 5.1, 16.2)",
  () => {
    it("canViewProfile is true when portfolioVisibility is followers and viewerFollowsAuthor is true", () => {
      fc.assert(
        fc.property(
          fc.boolean(), // isOwner — also grants access, but we test follower path
          (isOwner) => {
            const result = filterPortfolioAccess({
              portfolioVisibility: PORTFOLIO_VISIBILITY.FOLLOWERS,
              projectVisibility: PORTFOLIO_VISIBILITY.PUBLIC,
              viewerFollowsAuthor: true,
              isOwner,
            });

            expect(result.canViewProfile).toBe(true);
          }
        ),
        { numRuns: 100 }
      );
    });

    it("canViewProfile is true specifically for a non-owner follower", () => {
      fc.assert(
        fc.property(
          fc.constant(false), // isOwner = false
          (isOwner) => {
            const result = filterPortfolioAccess({
              portfolioVisibility: PORTFOLIO_VISIBILITY.FOLLOWERS,
              projectVisibility: PORTFOLIO_VISIBILITY.PUBLIC,
              viewerFollowsAuthor: true,
              isOwner,
            });

            expect(result.canViewProfile).toBe(true);
          }
        ),
        { numRuns: 100 }
      );
    });
  }
);

// ---------------------------------------------------------------------------
// Property 9.8 — analyticsSafePayload strips viewer identity keys
// Validates: Requirements 13.6, 15.4
// ---------------------------------------------------------------------------

describe(
  "Property 9.8 — analyticsSafePayload strips viewer_id, viewerKey, viewer_key but retains others (Req 13.6, 15.4)",
  () => {
    it("viewer identity keys are absent and all other keys are retained", () => {
      fc.assert(
        fc.property(
          fc.uuid(), // viewer_id
          fc.string({ minLength: 1, maxLength: 40 }), // viewerKey / viewer_key
          fc.record({
            total_views: fc.integer({ min: 0, max: 1_000_000 }),
            unique_viewers: fc.integer({ min: 0, max: 1_000_000 }),
            item_id: fc.uuid(),
            arbitrary_stat: fc.string({ maxLength: 20 }),
          }),
          (viewerId, viewerKey, otherFields) => {
            const rawPayload = {
              viewer_id: viewerId,
              viewerKey: viewerKey,
              viewer_key: viewerKey,
              ...otherFields,
            };

            const safe = analyticsSafePayload(rawPayload);

            // Viewer identity keys must be absent
            expect(
              Object.prototype.hasOwnProperty.call(safe, "viewer_id")
            ).toBe(false);
            expect(
              Object.prototype.hasOwnProperty.call(safe, "viewerKey")
            ).toBe(false);
            expect(
              Object.prototype.hasOwnProperty.call(safe, "viewer_key")
            ).toBe(false);

            // All other keys must be retained with their original values
            for (const [key, value] of Object.entries(otherFields)) {
              expect(
                Object.prototype.hasOwnProperty.call(safe, key)
              ).toBe(true);
              expect(safe[key]).toBe(value);
            }
          }
        ),
        { numRuns: 100 }
      );
    });

    it("analyticsSafePayload does not mutate the input", () => {
      fc.assert(
        fc.property(
          fc.record({
            viewer_id: fc.uuid(),
            viewerKey: fc.string({ minLength: 1, maxLength: 20 }),
            viewer_key: fc.string({ minLength: 1, maxLength: 20 }),
            some_stat: fc.integer({ min: 0, max: 100 }),
          }),
          (payload) => {
            const snapshot = JSON.parse(JSON.stringify(payload));
            analyticsSafePayload(payload);
            expect(payload).toEqual(snapshot);
          }
        ),
        { numRuns: 100 }
      );
    });
  }
);
