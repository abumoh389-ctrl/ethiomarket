/**
 * usernameController.js
 *
 * MIGRATION-GATED: handlers depend on migration 006_usernames.sql
 * (profiles.username / profiles.username_set_at columns and the
 * reserved_usernames table). Reads degrade gracefully (200 with
 * migrationPending); writes return 503 MIGRATION_PENDING until the migration
 * has been approved and executed.
 */

const {
  validateUsername,
  normaliseUsername,
  RESERVED_NAMES,
} = require("../lib/usernameValidator");
const { publicSupabase } = require("../config/supabase");
const {
    isMissingTable,
    escapeLikePattern,
} = require("../lib/apiUtils");

// ────────────────────────────────────────────────────────────────────────────
// GET /username/:username/check  (anonymous-safe)
// Returns availability of the normalised username.
// ────────────────────────────────────────────────────────────────────────────
exports.checkAvailability = async (req, res, next) => {
    try {
        const raw = req.params.username;

        const { valid, error } = validateUsername(raw);

        if (!valid) {
            return res.json({
                success: true,
                data: {
                    available: false,
                    normalized: typeof raw === "string" ? normaliseUsername(raw) : "",
                    reason: error,
                },
            });
        }

        const normalized = normaliseUsername(raw);

        // Application-side reserved list applies even when the
        // reserved_usernames table has not been created yet.
        if (RESERVED_NAMES.has(normalized)) {
            return res.json({
                success: true,
                data: { available: false, normalized, reason: "reserved" },
            });
        }

        // Database-side reserved list (42P01-safe read).
        {
            const { data: reservedRow, error: reservedError } =
                await publicSupabase
                    .from("reserved_usernames")
                    .select("name")
                    .ilike("name", escapeLikePattern(normalized))
                    .limit(1)
                    .maybeSingle();

            if (reservedError && !isMissingTable(reservedError)) {
                throw reservedError;
            }

            if (!reservedError && reservedRow) {
                return res.json({
                    success: true,
                    data: { available: false, normalized, reason: "reserved" },
                });
            }
        }

        // Claimed check: case-insensitive equality against stored usernames.
        {
            const { data: existing, error } = await publicSupabase
                .from("profiles")
                .select("id, username")
                .ilike("username", escapeLikePattern(normalized))
                .limit(1)
                .maybeSingle();

            if (error && isMissingTable(error)) {
                return res.json({
                    success: true,
                    data: { available: true, normalized, migrationPending: true },
                });
            }

            if (error) throw error;

            if (existing) {
                return res.json({
                    success: true,
                    data: { available: false, normalized, reason: "taken" },
                });
            }
        }

        res.json({
            success: true,
            data: { available: true, normalized },
        });
    } catch (error) {
        next(error);
    }
};

// ────────────────────────────────────────────────────────────────────────────
// PATCH /username/claim  (authenticated)
// Claims or re-claims the normalised username for the caller.
// ────────────────────────────────────────────────────────────────────────────
exports.claimUsername = async (req, res, next) => {
    try {
        const raw = req.body?.username;

        const { valid, error } = validateUsername(raw);

        if (!valid) {
            return res.status(400).json({
                success: false,
                message: error || "Invalid username.",
            });
        }

        const normalized = normaliseUsername(raw);

        // Database-side reserved list (missing table ⇒ rely on the
        // application-side reserved set already enforced by validateUsername).
        {
            const { data: reservedRow, error: reservedError } =
                await req.supabase
                    .from("reserved_usernames")
                    .select("name")
                    .ilike("name", escapeLikePattern(normalized))
                    .limit(1)
                    .maybeSingle();

            if (reservedError && !isMissingTable(reservedError)) {
                throw reservedError;
            }

            if (!reservedError && reservedRow) {
                return res.status(409).json({
                    success: false,
                    message: "That username is reserved and cannot be claimed.",
                });
            }
        }

        // Taken check (case-insensitive).
        {
            const { data: existing, error } = await req.supabase
                .from("profiles")
                .select("id, username")
                .ilike("username", escapeLikePattern(normalized))
                .limit(1)
                .maybeSingle();

            if (error && isMissingTable(error)) {
                return res.status(503).json({
                    success: false,
                    code: "MIGRATION_PENDING",
                    message: "Username support is awaiting database migration approval.",
                });
            }

            if (error) throw error;

            if (existing && existing.id !== req.user.id) {
                return res.status(409).json({
                    success: false,
                    message: "That username is already taken.",
                });
            }

            // Idempotent re-claim of the caller's own handle.
            if (existing && existing.id === req.user.id) {
                const { data: current, error: currentError } = await req.supabase
                    .from("profiles")
                    .select("id, username, username_set_at")
                    .eq("id", req.user.id)
                    .maybeSingle();

                if (currentError && isMissingTable(currentError)) {
                    return res.status(503).json({
                        success: false,
                        code: "MIGRATION_PENDING",
                        message: "Username support is awaiting database migration approval.",
                    });
                }

                if (currentError) throw currentError;

                return res.json({
                    success: true,
                    message: "Username already claimed.",
                    data: current,
                });
            }
        }

        const { data: updated, error: updateError } = await req.supabase
            .from("profiles")
            .update({
                username: normalized,
                username_set_at: new Date().toISOString(),
            })
            .eq("id", req.user.id)
            .select("id, username, username_set_at")
            .maybeSingle();

        if (updateError) {
            if (isMissingTable(updateError)) {
                return res.status(503).json({
                    success: false,
                    code: "MIGRATION_PENDING",
                    message: "Username support is awaiting database migration approval.",
                });
            }

            if (updateError.code === "23505") {
                return res.status(409).json({
                    success: false,
                    message: "That username is already taken.",
                });
            }

            throw updateError;
        }

        if (!updated) {
            return res.status(404).json({
                success: false,
                message: "Profile not found.",
            });
        }

        res.json({
            success: true,
            message: "Username claimed.",
            data: updated,
        });
    } catch (error) {
        next(error);
    }
};
