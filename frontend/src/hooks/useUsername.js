// Requires migration 006_usernames.sql (profiles.username columns and the
// reserved_usernames table). Availability reads degrade gracefully; the claim
// write returns 503 MIGRATION_PENDING until the migration is approved.

import { useCallback, useEffect, useRef, useState } from "react";

import { apiGetPublic, apiPatch } from "../services/api";

const CHECK_DEBOUNCE_MS = 300;

/**
 * useUsername()
 *
 * Debounced username availability and claim flow over:
 *   GET   /username/:username/check — { available, normalized, reason? }
 *   PATCH /username/claim           — { id, username, username_set_at }
 *
 * `checkAvailability(raw)` schedules a debounced check 300 ms after the last
 * keystroke; the latest call wins when typing continues. `claimUsername`
 * performs the authenticated claim and refreshes `lastResult` on success.
 *
 * @returns {{
 *   checkAvailability: (raw: string) => void,
 *   claimUsername: (raw: string) => Promise<object|null>,
 *   checking: boolean,
 *   claiming: boolean,
 *   lastResult: { available: boolean, normalized: string, reason?: string|null, migrationPending?: boolean }|null,
 *   error: string|null
 * }}
 */
export default function useUsername() {
  const [checking, setChecking] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [lastResult, setLastResult] = useState(null);
  const [error, setError] = useState(null);

  const timerRef = useRef(null);
  const checkSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const checkAvailability = useCallback((raw) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    const value = String(raw ?? "").trim();

    if (!value) {
      checkSeqRef.current += 1;
      setChecking(false);
      setLastResult(null);
      return;
    }

    setChecking(true);

    timerRef.current = setTimeout(async () => {
      const checkSeq = ++checkSeqRef.current;

      try {
        const result = await apiGetPublic(
          `/username/${encodeURIComponent(value)}/check`
        );

        if (checkSeq !== checkSeqRef.current) return;

        setLastResult(result?.data ?? null);
        setError(null);
      } catch (err) {
        if (checkSeq !== checkSeqRef.current) return;

        setLastResult(null);
        setError(err?.message || "Failed to check the username.");
      } finally {
        if (checkSeq === checkSeqRef.current) {
          setChecking(false);
        }
      }
    }, CHECK_DEBOUNCE_MS);
  }, []);

  const claimUsername = useCallback(async (raw) => {
    const value = String(raw ?? "").trim();

    if (!value) {
      setError("A username is required.");
      return null;
    }

    setClaiming(true);
    setError(null);

    try {
      const result = await apiPatch("/username/claim", { username: value });
      const data = result?.data ?? null;

      if (data?.username) {
        setLastResult({ available: true, normalized: data.username });
      }

      return data;
    } catch (err) {
      setError(err?.message || "Failed to claim the username.");
      return null;
    } finally {
      setClaiming(false);
    }
  }, []);

  return {
    checkAvailability,
    claimUsername,
    checking,
    claiming,
    lastResult,
    error,
  };
}
