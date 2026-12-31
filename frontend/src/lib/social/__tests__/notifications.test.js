/**
 * Property tests for notification recipient computation and preference
 * suppression (Properties 5 and 6).
 *
 * Validates: Requirements 11.1, 11.2, 7.3, 11.5, 11.6
 */

import { describe, it } from "vitest";
import * as fc from "fast-check";
import {
  computeNotificationRecipients,
  eventKeyFor,
  dedupeNotifications,
  preferencesEnabled,
  NOTIFICATION_CATEGORIES,
} from "../dedupe.js";

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

/** A non-empty string that looks like a UUID segment (simple alphanumeric). */
const userId = fc.stringMatching(/^[a-z0-9]{4,12}$/).filter((s) => s.length > 0);

/** An arbitrary notification category from the known list. */
const category = fc.constantFrom(...NOTIFICATION_CATEGORIES);

/**
 * A distinct array of user-id strings (no duplicates in the array itself).
 */
const followerList = fc.uniqueArray(userId, { minLength: 0, maxLength: 20 });

/**
 * Builds a preferencesByUser object for a given set of ids.
 * Each user gets a preferences object where every key is a boolean or the key
 * is absent (representing the "default enabled" case).
 */
// eslint-disable-next-line no-unused-vars
function preferencesByUserArb(ids) {
  if (ids.length === 0) return fc.constant({});
  return fc.record(
    Object.fromEntries(
      ids.map((id) => [
        id,
        // For each user: either no prefs object (undefined), an empty prefs
        // object, or a prefs object with random boolean values per category.
        fc.oneof(
          fc.constant(undefined),
          fc.constant({}),
          fc.record(
            Object.fromEntries(NOTIFICATION_CATEGORIES.map((cat) => [cat, fc.boolean()])),
            { requiredKeys: [] }
          )
        ),
      ])
    ),
    { requiredKeys: [] }
  );
}

// ---------------------------------------------------------------------------
// Property 5: Notification recipient exactness and deduplication
// Validates: Requirements 11.1, 11.2, 7.3
// ---------------------------------------------------------------------------

describe("Property 5 — notification recipient exactness and deduplication", () => {
  /**
   * The result of computeNotificationRecipients must be a subset of the
   * follower list: non-followers never appear in the output.
   *
   * Validates: Requirements 11.1, 7.3
   */
  it("result is a subset of the follower list", () => {
    fc.assert(
      fc.property(
        followerList,
        category,
        (followers, cat) => {
          const preferencesByUser = {};
          const recipients = computeNotificationRecipients({
            followers,
            preferencesByUser,
            category: cat,
          });
          const followerSet = new Set(followers);
          return recipients.every((r) => followerSet.has(r));
        }
      ),
      { numRuns: 200 }
    );
  });

  /**
   * The result must contain no duplicate user-ids.
   *
   * Validates: Requirements 11.2
   */
  it("result contains no duplicates", () => {
    fc.assert(
      fc.property(
        // Allow duplicate entries in the input list to verify dedup behaviour.
        fc.array(userId, { minLength: 0, maxLength: 20 }),
        category,
        (followers, cat) => {
          const recipients = computeNotificationRecipients({
            followers,
            preferencesByUser: {},
            category: cat,
          });
          return recipients.length === new Set(recipients).size;
        }
      ),
      { numRuns: 200 }
    );
  });

  /**
   * A follower whose preferences explicitly set the category to false must
   * not appear in the recipients.
   *
   * Validates: Requirements 11.1, 11.5
   */
  it("users with the category explicitly disabled are excluded", () => {
    fc.assert(
      fc.property(
        followerList.filter((arr) => arr.length > 0),
        category,
        (followers, cat) => {
          // Build preferences that disable the category for every follower.
          const preferencesByUser = Object.fromEntries(
            followers.map((id) => [id, { [cat]: false }])
          );
          const recipients = computeNotificationRecipients({
            followers,
            preferencesByUser,
            category: cat,
          });
          return recipients.length === 0;
        }
      ),
      { numRuns: 200 }
    );
  });

  /**
   * A follower whose preferences object is absent (undefined / missing key)
   * must still appear in the recipients (default-enabled).
   *
   * Validates: Requirements 11.1, 11.5
   */
  it("users with missing preferences are included (default-enabled)", () => {
    fc.assert(
      fc.property(
        followerList.filter((arr) => arr.length > 0),
        category,
        (followers, cat) => {
          // No preferences at all — everyone should be included.
          const recipients = computeNotificationRecipients({
            followers,
            preferencesByUser: {},
            category: cat,
          });
          // Every unique follower should appear.
          const uniqueFollowers = [...new Set(followers)];
          return (
            recipients.length === uniqueFollowers.length &&
            uniqueFollowers.every((id) => recipients.includes(id))
          );
        }
      ),
      { numRuns: 200 }
    );
  });

  /**
   * Submitting the same candidate notification row twice must produce only
   * one row in the output (within-candidates deduplication).
   *
   * Validates: Requirements 11.2
   */
  it("dedupeNotifications: same candidate submitted twice yields one row", () => {
    fc.assert(
      fc.property(
        userId,
        fc.string({ minLength: 1 }),
        fc.string({ minLength: 1 }),
        (uid, type, targetId) => {
          const eventKey = eventKeyFor({ type, targetId, actorId: undefined });
          const candidate = { userId: uid, eventKey };
          const result = dedupeNotifications([], [candidate, candidate]);
          return result.length === 1 && result[0] === candidate;
        }
      ),
      { numRuns: 200 }
    );
  });

  /**
   * When an existing row already shares the (userId, eventKey) pair of a
   * candidate, dedupeNotifications must exclude that candidate entirely.
   *
   * Validates: Requirements 11.2
   */
  it("dedupeNotifications: candidate matching existing row is suppressed", () => {
    fc.assert(
      fc.property(
        userId,
        fc.string({ minLength: 1 }),
        fc.string({ minLength: 1 }),
        (uid, type, targetId) => {
          const eventKey = eventKeyFor({ type, targetId, actorId: undefined });
          const existing = { userId: uid, eventKey };
          const candidate = { userId: uid, eventKey };
          const result = dedupeNotifications([existing], [candidate]);
          return result.length === 0;
        }
      ),
      { numRuns: 200 }
    );
  });

  /**
   * eventKeyFor must produce identical output for identical inputs
   * (determinism / no randomness).
   *
   * Validates: Requirements 11.2
   */
  it("eventKeyFor is deterministic for the same inputs", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1 }),
        fc.string({ minLength: 1 }),
        fc.option(fc.string({ minLength: 1 }), { nil: undefined }),
        (type, targetId, actorId) => {
          return (
            eventKeyFor({ type, targetId, actorId }) ===
            eventKeyFor({ type, targetId, actorId })
          );
        }
      ),
      { numRuns: 200 }
    );
  });
});

// ---------------------------------------------------------------------------
// Property 6: Preference suppression
// Validates: Requirements 11.5, 11.6
// ---------------------------------------------------------------------------

describe("Property 6 — preference suppression", () => {
  /**
   * preferencesEnabled returns false when the category is explicitly false,
   * and true for all other categories that are explicitly true.
   *
   * Validates: Requirements 11.5, 11.6
   */
  it("disabled category returns false; all-true prefs return true for every category", () => {
    fc.assert(
      fc.property(
        // Pick the index of the category to disable.
        fc.integer({ min: 0, max: NOTIFICATION_CATEGORIES.length - 1 }),
        (disabledIdx) => {
          const disabledCategory = NOTIFICATION_CATEGORIES[disabledIdx];
          // Build a prefs object: all true except the chosen category is false.
          const prefs = Object.fromEntries(
            NOTIFICATION_CATEGORIES.map((cat) => [cat, cat !== disabledCategory])
          );

          if (preferencesEnabled(prefs, disabledCategory) !== false) return false;

          // All other categories must still be enabled.
          return NOTIFICATION_CATEGORIES.filter((cat) => cat !== disabledCategory).every(
            (cat) => preferencesEnabled(prefs, cat) === true
          );
        }
      ),
      { numRuns: 200 }
    );
  });

  /**
   * computeNotificationRecipients excludes a user when their preferences
   * disable the requested category, but includes them when the category is
   * enabled — regardless of which category is chosen.
   *
   * Validates: Requirements 11.5, 11.6
   */
  it("disabled category excludes the user; enabled category includes them", () => {
    fc.assert(
      fc.property(
        // A single follower id.
        userId,
        // Index of the category to disable.
        fc.integer({ min: 0, max: NOTIFICATION_CATEGORIES.length - 1 }),
        (uid, disabledIdx) => {
          const disabledCategory = NOTIFICATION_CATEGORIES[disabledIdx];
          const prefs = Object.fromEntries(
            NOTIFICATION_CATEGORIES.map((cat) => [cat, cat !== disabledCategory])
          );
          const preferencesByUser = { [uid]: prefs };
          const followers = [uid];

          // Disabled category → user excluded.
          const disabledRecipients = computeNotificationRecipients({
            followers,
            preferencesByUser,
            category: disabledCategory,
          });
          if (disabledRecipients.includes(uid)) return false;

          // All enabled categories → user included.
          const enabledCategories = NOTIFICATION_CATEGORIES.filter(
            (cat) => cat !== disabledCategory
          );
          return enabledCategories.every((cat) => {
            const recipients = computeNotificationRecipients({
              followers,
              preferencesByUser,
              category: cat,
            });
            return recipients.includes(uid);
          });
        }
      ),
      { numRuns: 200 }
    );
  });

  /**
   * null/undefined preferences treat all categories as enabled.
   *
   * Validates: Requirements 11.5
   */
  it("null preferences enable every category", () => {
    fc.assert(
      fc.property(
        fc.oneof(fc.constant(null), fc.constant(undefined)),
        category,
        (prefs, cat) => preferencesEnabled(prefs, cat) === true
      ),
      { numRuns: 200 }
    );
  });

  /**
   * An explicit true value is always enabled; an explicit false is always
   * disabled, for every category.
   *
   * Validates: Requirements 11.5
   */
  it("explicit boolean values are honoured exactly", () => {
    fc.assert(
      fc.property(category, fc.boolean(), (cat, value) => {
        const prefs = { [cat]: value };
        return preferencesEnabled(prefs, cat) === value;
      }),
      { numRuns: 200 }
    );
  });

  /**
   * Missing key in a non-null preferences object defaults to enabled.
   *
   * Validates: Requirements 11.5
   */
  it("missing key in a preferences object defaults to enabled", () => {
    fc.assert(
      fc.property(category, (cat) => {
        return preferencesEnabled({}, cat) === true;
      }),
      { numRuns: 200 }
    );
  });
});
