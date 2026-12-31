/**
 * alerts.test.js
 *
 * Property 11 — Job Alert Matching and Expiry Suppression
 *
 * Properties verified:
 *   - isAlertableJob returns false for all suppressed statuses, true for alertable ones.
 *   - matchesAlert returns false when any defined alert dimension does not match the job.
 *   - alertRecipients returns empty for non-alertable jobs regardless of alert configuration.
 *   - Changing alert.follows (fake property) has no effect on alertRecipients output.
 *
 * Validates: Requirements 12.2, 12.3, 12.4
 */

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import {
  isAlertableJob,
  matchesAlert,
  alertRecipients,
  SUPPRESSED_STATUSES,
  ALERTABLE_STATUSES,
} from "../alertMatcher.js";

// ---------------------------------------------------------------------------
// Arbitraries
// ---------------------------------------------------------------------------

const arbSuppressedStatus = fc.constantFrom(...[...SUPPRESSED_STATUSES]);
const arbAlertableStatus = fc.constantFrom(...[...ALERTABLE_STATUSES]);

// A minimal alertable job with a matching profession/location/etc.
function makeAlertableJob(overrides = {}) {
  return {
    profession: "carpenter",
    category: "construction",
    region: "Addis Ababa",
    city: "Addis Ababa",
    job_type: "full_time",
    status: "open",
    ...overrides,
  };
}

// An alert that matches the base alertable job above.
function makeMatchingAlert(overrides = {}) {
  return {
    user_id: "user-001",
    enabled: true,
    profession: "carpenter",
    location: "Addis Ababa",
    ...overrides,
  };
}

const arbUserId = fc.uuid();

// A complete alert generator: each defined dimension value is drawn from fc.string
// (Used by helpers below; retained for future property tests)
// eslint-disable-next-line no-unused-vars
const arbAlert = fc.record({
  user_id: arbUserId,
  enabled: fc.boolean(),
  profession: fc.option(fc.string({ minLength: 1, maxLength: 20 }), { nil: undefined }),
  location: fc.option(fc.string({ minLength: 1, maxLength: 20 }), { nil: undefined }),
  job_type: fc.option(fc.string({ minLength: 1, maxLength: 20 }), { nil: undefined }),
});

// ---------------------------------------------------------------------------
// Property 11a — isAlertableJob suppresses all suppressed statuses
// Validates: Requirement 12.4
// ---------------------------------------------------------------------------

describe("Property 11 — Job Alert Matching and Expiry Suppression (Requirements 12.2, 12.3, 12.4)", () => {
  it("isAlertableJob returns false for every suppressed status", () => {
    fc.assert(
      fc.property(arbSuppressedStatus, (status) => {
        expect(isAlertableJob({ status })).toBe(false);
        expect(isAlertableJob({ job_status: status })).toBe(false);
        expect(isAlertableJob({ moderation_status: status })).toBe(false);
      }),
      { numRuns: 200 }
    );
  });

  it("isAlertableJob returns true for every alertable status", () => {
    fc.assert(
      fc.property(arbAlertableStatus, (status) => {
        expect(isAlertableJob({ status })).toBe(true);
        expect(isAlertableJob({ job_status: status })).toBe(true);
        expect(isAlertableJob({ moderation_status: status })).toBe(true);
      }),
      { numRuns: 200 }
    );
  });

  it("isAlertableJob returns false when job is null/undefined", () => {
    expect(isAlertableJob(null)).toBe(false);
    expect(isAlertableJob(undefined)).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // Property 11b — matchesAlert requires all defined dimensions to match
  // Validates: Requirement 12.2
  // ---------------------------------------------------------------------------

  it("matchesAlert returns false when profession dimension is defined but does not match job", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 15 }),
        fc.string({ minLength: 1, maxLength: 15 }),
        (alertProfession, jobProfession) => {
          // Ensure they cannot match via substring containment or equality
          fc.pre(
            alertProfession !== jobProfession &&
            !alertProfession.includes(jobProfession) &&
            !jobProfession.includes(alertProfession)
          );

          const alert = makeMatchingAlert({ profession: alertProfession, location: undefined });
          const job = makeAlertableJob({ profession: jobProfession, category: jobProfession });

          expect(matchesAlert(alert, job)).toBe(false);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("matchesAlert returns false when location dimension is defined but does not match job", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 15 }),
        fc.string({ minLength: 1, maxLength: 15 }),
        (alertLocation, jobRegion) => {
          // Location uses substring match (jobValue.includes(criterion)), so
          // ensure the alert location is not a substring of the job region.
          fc.pre(!jobRegion.includes(alertLocation));

          const alert = makeMatchingAlert({ location: alertLocation, profession: undefined });
          const job = makeAlertableJob({ region: jobRegion, city: jobRegion, location: jobRegion });

          expect(matchesAlert(alert, job)).toBe(false);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("matchesAlert returns true when all defined dimensions match", () => {
    // Specific deterministic example: exact field values match
    const alert = makeMatchingAlert();
    const job = makeAlertableJob();
    expect(matchesAlert(alert, job)).toBe(true);
  });

  it("matchesAlert returns false for non-alertable job regardless of dimensions", () => {
    fc.assert(
      fc.property(arbSuppressedStatus, (status) => {
        const alert = makeMatchingAlert();
        const job = makeAlertableJob({ status });
        expect(matchesAlert(alert, job)).toBe(false);
      }),
      { numRuns: 200 }
    );
  });

  // ---------------------------------------------------------------------------
  // Property 11c — alertRecipients returns empty for non-alertable jobs
  // Validates: Requirements 12.2, 12.4
  // ---------------------------------------------------------------------------

  it("alertRecipients returns empty array for non-alertable jobs regardless of alert count", () => {
    fc.assert(
      fc.property(
        arbSuppressedStatus,
        fc.array(
          fc.record({
            user_id: arbUserId,
            enabled: fc.constant(true),
            profession: fc.constant("carpenter"),
            location: fc.constant("Addis Ababa"),
          }),
          { minLength: 0, maxLength: 10 }
        ),
        (status, alerts) => {
          const job = makeAlertableJob({ status });
          const recipients = alertRecipients({ alerts, job });
          expect(recipients).toEqual([]);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("alertRecipients deduplicates user ids across matching alerts", () => {
    const userId = "user-dup";
    const alerts = [
      makeMatchingAlert({ user_id: userId }),
      makeMatchingAlert({ user_id: userId }),
    ];
    const job = makeAlertableJob();
    const recipients = alertRecipients({ alerts, job });
    // userId appears at most once
    expect(recipients.filter((id) => id === userId).length).toBe(1);
  });

  it("alertRecipients excludes disabled alerts", () => {
    const alert = makeMatchingAlert({ enabled: false });
    const job = makeAlertableJob();
    const recipients = alertRecipients({ alerts: [alert], job });
    expect(recipients).toEqual([]);
  });

  // ---------------------------------------------------------------------------
  // Property 11d — follow-independence: alert.follows has no effect
  // Validates: Requirement 12.3
  // ---------------------------------------------------------------------------

  it("alertRecipients is invariant under changes to alert.follows", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            user_id: arbUserId,
            enabled: fc.constant(true),
            profession: fc.constant("carpenter"),
            location: fc.constant("Addis Ababa"),
          }),
          { minLength: 1, maxLength: 5 }
        ),
        fc.anything(),
        fc.anything(),
        (alerts, followsA, followsB) => {
          const job = makeAlertableJob();

          const alertsWithA = alerts.map((a) => ({ ...a, follows: followsA }));
          const alertsWithB = alerts.map((a) => ({ ...a, follows: followsB }));

          const recipientsA = alertRecipients({ alerts: alertsWithA, job });
          const recipientsB = alertRecipients({ alerts: alertsWithB, job });

          expect(recipientsA).toEqual(recipientsB);
        }
      ),
      { numRuns: 200 }
    );
  });
});
