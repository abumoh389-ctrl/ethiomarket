/**
 * ownership.test.js
 *
 * Property 10 — Owner-Only Access Enforcement
 *
 * Models canWrite(resource, requesterId) = resource.ownerId === requesterId.
 *
 * Property: for any pair of distinct ownerIds and any requesterId, canWrite
 * returns true only when the requesterId equals the resource owner.
 *
 * Validates: Requirements 5.3, 6.2, 14.3, 16.5, 21.4, 21.5
 */

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";

// ---------------------------------------------------------------------------
// Pure ownership model
// ---------------------------------------------------------------------------

/**
 * Checks whether `requesterId` may perform a write or detailed-read on
 * `resource`.  Ownership is determined by strict equality between
 * `resource.ownerId` and `requesterId`.
 *
 * @param {{ ownerId: string }} resource
 * @param {string} requesterId
 * @returns {boolean}
 */
function canWrite(resource, requesterId) {
  return resource.ownerId === requesterId;
}

/**
 * canRead mirrors canWrite for detailed/private reads that require ownership.
 * Public reads are not modelled here because they do not require ownership.
 *
 * @param {{ ownerId: string }} resource
 * @param {string} requesterId
 * @returns {boolean}
 */
const canDetailedRead = canWrite;

// ---------------------------------------------------------------------------
// Resource types (all governed by the same ownership predicate)
// ---------------------------------------------------------------------------

const RESOURCE_TYPES = [
  "portfolio_profile",
  "portfolio_project",
  "portfolio_project_image",
  "portfolio_progress_update",
  "follow",
  "like",
  "notification",
  "settings",
  "analytics",
];

const arbOwnerId = fc.uuid();
const arbRequesterId = fc.uuid();
const arbResourceType = fc.constantFrom(...RESOURCE_TYPES);

// ---------------------------------------------------------------------------
// Property 10 — Owner-only access enforcement
// Validates: Requirements 5.3, 6.2, 14.3, 16.5, 21.4, 21.5
// ---------------------------------------------------------------------------

describe("Property 10 — Owner-only access enforcement (Requirements 5.3, 6.2, 14.3, 16.5, 21.4, 21.5)", () => {
  it("canWrite returns true only when requester is the owner", () => {
    fc.assert(
      fc.property(arbOwnerId, arbRequesterId, arbResourceType, (ownerId, requesterId, resourceType) => {
        const resource = { ownerId, type: resourceType };

        const result = canWrite(resource, requesterId);

        // The result must be exactly (ownerId === requesterId)
        expect(result).toBe(ownerId === requesterId);
      }),
      { numRuns: 200 }
    );
  });

  it("owner always passes canWrite", () => {
    fc.assert(
      fc.property(arbOwnerId, arbResourceType, (ownerId, resourceType) => {
        const resource = { ownerId, type: resourceType };
        expect(canWrite(resource, ownerId)).toBe(true);
      }),
      { numRuns: 200 }
    );
  });

  it("non-owner never passes canWrite for distinct ids", () => {
    // Filter to pairs where ownerId !== requesterId (uuid collisions are ~0)
    fc.assert(
      fc.property(
        arbOwnerId,
        arbRequesterId.filter((id) => id !== fc.__lastResult),
        arbResourceType,
        (ownerId, requesterId, resourceType) => {
          fc.pre(ownerId !== requesterId);
          const resource = { ownerId, type: resourceType };
          expect(canWrite(resource, requesterId)).toBe(false);
        }
      ),
      { numRuns: 200 }
    );
  });

  it("canDetailedRead mirrors canWrite outcome for all resource types", () => {
    fc.assert(
      fc.property(arbOwnerId, arbRequesterId, arbResourceType, (ownerId, requesterId, resourceType) => {
        const resource = { ownerId, type: resourceType };
        expect(canDetailedRead(resource, requesterId)).toBe(canWrite(resource, requesterId));
      }),
      { numRuns: 200 }
    );
  });

  it("symmetry break: different owner ids produce different access outcomes", () => {
    fc.assert(
      fc.property(
        fc.uuid(),
        fc.uuid(),
        fc.uuid(),
        arbResourceType,
        (ownerId1, ownerId2, requesterId, resourceType) => {
          fc.pre(ownerId1 !== ownerId2);
          const r1 = { ownerId: ownerId1, type: resourceType };
          const r2 = { ownerId: ownerId2, type: resourceType };
          // If requester equals exactly one owner, access differs between resources
          if (requesterId === ownerId1) {
            expect(canWrite(r1, requesterId)).toBe(true);
            expect(canWrite(r2, requesterId)).toBe(false);
          } else if (requesterId === ownerId2) {
            expect(canWrite(r1, requesterId)).toBe(false);
            expect(canWrite(r2, requesterId)).toBe(true);
          } else {
            // Neither owner — both deny
            expect(canWrite(r1, requesterId)).toBe(false);
            expect(canWrite(r2, requesterId)).toBe(false);
          }
        }
      ),
      { numRuns: 200 }
    );
  });
});
