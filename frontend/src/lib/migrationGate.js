// Shared migration gating for every surface that depends on the prepared
// migrations under backend/migrations/ (001 social engagement, 002 portfolio,
// 003 alerts/settings, 004 notifications, 005 views and triggers).
//
// None of those migrations has been executed against the production database
// yet. Until they are approved and applied, Supabase returns relation-missing
// errors (PostgreSQL 42P01, PostgREST PGRST205 / schema-cache misses) and the
// Express backend forwards the underlying message. Callers use
// `isMigrationPendingError` to render an explicit "awaiting database migration
// approval" state instead of fabricating data.
//
// Validating: Requirements 21.2, 21.3, 23.3 (fail closed, never fake data).

const RELATION_MISSING_CODES = new Set([
    "42P01", // undefined_table
    "42703", // undefined_column (view/table shape not applied yet)
    "42883", // undefined_function (migration 005 functions missing)
    "PGRST205", // PostgREST: schema cache miss for relation
    "PGRST202", // PostgREST: could not find the schema cache
]);

const MIGRATION_PENDING_PATTERN =
    /does not exist|relation "|schema cache|failed to parse|42P01|PGRST20[25]|awaiting (database )?migration|migration approval|not yet been (created|applied)/i;

export const MIGRATION_PENDING_MESSAGE =
    "This section is awaiting database migration approval. The portfolio tables, engagement tables, and discovery views are prepared as SQL migrations and become available once they are approved and applied.";

function messageOf(error) {
    if (!error) return "";

    if (typeof error === "string") return error;

    const parts = [error.message, error.error?.message, error.details, error.hint];

    return parts.filter(Boolean).join(" ");
}

/**
 * True when the error indicates a missing relation, column, function, or
 * PostgREST schema-cache miss caused by an unapplied migration.
 *
 * @param {Error|{code?: string, message?: string}|string|null} error
 * @returns {boolean}
 */
export function isMigrationPendingError(error) {
    if (!error) return false;

    const code = String(error.code || error.error?.code || "");

    if (RELATION_MISSING_CODES.has(code)) return true;

    return MIGRATION_PENDING_PATTERN.test(messageOf(error));
}

/**
 * True when the error is a plain not-found outcome (a missing row) rather than
 * a missing schema object. Used to distinguish "create mode" from migration
 * gating on owner reads.
 */
export function isNotFoundError(error) {
    if (!error) return false;

    if (error.status === 404 || error.statusCode === 404) return true;

    return /not found/i.test(messageOf(error));
}
