import { useState, useEffect, useCallback } from "react";
import { apiGet } from "../services/api.js";
import useAuth from "./useAuth.js";

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * Fetches analytics data from the backend.
 *
 * @param {"summary" | { itemType: string, itemId: string | number }} scope
 *   - "summary" → GET /analytics/summary
 *   - { itemType, itemId } → GET /analytics/items/:itemType/:itemId
 *
 * Only fetches when the current user is authenticated. Unauthenticated callers
 * always receive { data: null, loading: false, error: null }.
 *
 * A 404 response is treated as a migration-gated endpoint not yet available,
 * and resolves to { data: null, migrationPending: true }.
 *
 * @returns {{ data: object|null, loading: boolean, error: string|null, migrationPending: boolean, refresh: () => void }}
 *
 * Validates: Requirements 14.1, 14.4
 */
export function useAnalytics(scope) {
  const { user } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [migrationPending, setMigrationPending] = useState(false);

  // Derive the endpoint from scope.
  const endpoint =
    scope === "summary"
      ? "/analytics/summary"
      : scope && scope.itemType != null && scope.itemId != null
        ? `/analytics/items/${scope.itemType}/${scope.itemId}`
        : null;

  const fetch = useCallback(async () => {
    if (!user || !endpoint) return;

    setLoading(true);
    setError(null);
    setMigrationPending(false);

    try {
      const result = await apiGet(endpoint);
      setData(result);
    } catch (err) {
      // 404 → migration-gated endpoint not yet available.
      if (
        err?.message?.includes("404") ||
        err?.status === 404 ||
        err?.statusCode === 404
      ) {
        setData(null);
        setMigrationPending(true);
      } else {
        setError(err?.message || "Failed to load analytics.");
      }
    } finally {
      setLoading(false);
    }
  }, [user, endpoint]);

  useEffect(() => {
    if (!user || !endpoint) return;
    let cancelled = false;

    async function run() {
      setLoading(true);
      setError(null);
      setMigrationPending(false);
      try {
        const result = await apiGet(endpoint);
        if (!cancelled) setData(result);
      } catch (err) {
        if (!cancelled) {
          if (
            err?.message?.includes("404") ||
            err?.status === 404 ||
            err?.statusCode === 404
          ) {
            setData(null);
            setMigrationPending(true);
          } else {
            setError(err?.message || "Failed to load analytics.");
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    run();
    return () => { cancelled = true; };
  }, [user, endpoint]);

  if (!user) {
    return {
      data: null,
      loading: false,
      error: null,
      migrationPending: false,
      refresh: () => {},
    };
  }

  return { data, loading, error, migrationPending, refresh: fetch };
}
