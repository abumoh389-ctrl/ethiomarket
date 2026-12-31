import { describe, expect, it } from "vitest";

import {
    isMigrationPendingError,
    isNotFoundError,
} from "./migrationGate";

describe("migration gate predicate", () => {
    it("detects PostgreSQL relation-missing error codes", () => {
        expect(isMigrationPendingError({ code: "42P01", message: "anything" })).toBe(true);
        expect(isMigrationPendingError({ code: "PGRST205", message: "schema" })).toBe(true);
    });

    it("detects relation-missing messages forwarded by the backend", () => {
        expect(
            isMigrationPendingError(
                new Error('relation "portfolio_profiles" does not exist')
            )
        ).toBe(true);

        expect(
            isMigrationPendingError(
                new Error("Could not find the table specified for 'portfolio_discovery' in the schema cache")
            )
        ).toBe(true);

        expect(
            isMigrationPendingError(new Error("Awaiting database migration approval"))
        ).toBe(true);
    });

    it("does not flag ordinary row-level outcomes", () => {
        expect(isMigrationPendingError(null)).toBe(false);
        expect(isMigrationPendingError(new Error("Portfolio profile not found."))).toBe(false);
        expect(isMigrationPendingError(new Error("title is required."))).toBe(false);
        expect(isMigrationPendingError(new Error("Request failed with status 401"))).toBe(false);
    });

    it("recognizes plain not-found outcomes separately", () => {
        expect(isNotFoundError({ status: 404, message: "no row" })).toBe(true);
        expect(isNotFoundError(new Error("Project not found or not yours."))).toBe(true);
        expect(isNotFoundError(new Error("title is required."))).toBe(false);
    });
});
