// Requires migration 007_photo_posts.sql. The owner-scoped endpoint returns
// { migrationPending: true } (or 503) until the migration is approved.

import { useCallback, useEffect, useRef, useState } from "react";

import { apiGet } from "../services/api";
import useAuth from "./useAuth";

function isValidDateString(value) {
  if (!value) return false;

  const parsed = new Date(String(value));

  return !Number.isNaN(parsed.getTime());
}

/**
 * useCreatorAnalytics({ from, to })
 *
 * Owner-scoped PhotoScroll analytics loader for
 * GET /analytics/photo-creator?from=&to=.
 *
 * Only fetches for authenticated users; the endpoint is private and RLS
 * scoped to the caller. Migration-gated responses surface as
 * `migrationPending: true` with `data: null` so dashboards can render a
 * degraded notice instead of an error.
 *
 * @param {{ from?: string, to?: string }} [range]
 * @returns {{
 *   data: object|null,
 *   loading: boolean,
 *   error: string|null,
 *   migrationPending: boolean,
 *   refresh: () => void
 * }}
 */
export default function useCreatorAnalytics({ from, to } = {}) {
  const { user } = useAuth();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [migrationPending, setMigrationPending] = useState(false);

  const requestSeqRef = useRef(0);

  const endpoint = (() => {
    const query = new URLSearchParams();

    if (isValidDateString(from)) query.set("from", String(from));
    if (isValidDateString(to)) query.set("to", String(to));

    const suffix = query.toString();

    return `/analytics/photo-creator${suffix ? `?${suffix}` : ""}`;
  })();

  const load = useCallback(async () => {
    const requestSeq = ++requestSeqRef.current;

    setLoading(true);
    setError(null);
    setMigrationPending(false);

    try {
      const result = await apiGet(endpoint);

      if (requestSeq !== requestSeqRef.current) return;

      if (result?.data?.migrationPending) {
        setData(null);
        setMigrationPending(true);
        return;
      }

      setData(result?.data ?? null);
    } catch (err) {
      if (requestSeq !== requestSeqRef.current) return;

      const message = err?.message || "Failed to load creator analytics.";

      if (/migration/i.test(message)) {
        setData(null);
        setMigrationPending(true);
      } else {
        setData(null);
        setError(message);
      }
    } finally {
      if (requestSeq === requestSeqRef.current) {
        setLoading(false);
      }
    }
  }, [endpoint]);

  useEffect(() => {
    if (!user) {
      requestSeqRef.current += 1;
      setData(null);
      setLoading(false);
      setError(null);
      setMigrationPending(false);
      return undefined;
    }

    load();

    return undefined;
  }, [user, load]);

  const refresh = useCallback(() => {
    if (!user) return;

    load();
  }, [user, load]);

  return { data, loading, error, migrationPending, refresh };
}
