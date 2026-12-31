// Requires migration 001_social_engagement.sql

import { useCallback, useEffect, useRef, useState } from "react";

import { supabase } from "../services/supabase";
import useAuth from "./useAuth";

const RELATION_MISSING_CODE = "42P01";

function noop() {}

/**
 * useFollow(followedId)
 *
 * Tracks the authenticated user's follow relationship with `followedId` and
 * exposes the total follower count for that user.  Optimistic updates keep the
 * UI snappy; failures are rolled back.
 *
 * Returns null-safe defaults when followedId is undefined/null.
 *
 * toggle() returns `false` when the caller is unauthenticated or the write is
 * rejected so components can surface the auth-gate dialog instead of a silent
 * failure; it returns `true` after a successful follow/unfollow.
 *
 * @param {string|undefined} followedId - UUID of the profile being followed.
 * @returns {{ following: boolean, followersCount: number, toggle: Function, loading: boolean }}
 */
export default function useFollow(followedId) {
  const { user } = useAuth();

  const [following, setFollowing] = useState(false);
  const [followersCount, setFollowersCount] = useState(0);
  const [loading, setLoading] = useState(false);

  // Ref lets toggle() read the latest state without stale closures.
  const followingRef = useRef(following);
  const followersCountRef = useRef(followersCount);

  useEffect(() => {
    followingRef.current = following;
  }, [following]);

  useEffect(() => {
    followersCountRef.current = followersCount;
  }, [followersCount]);

  // -----------------------------------------------------------------------
  // Load initial state
  // -----------------------------------------------------------------------

  useEffect(() => {
    if (!followedId) return;

    let cancelled = false;

    async function load() {
      setLoading(true);

      try {
        // Follower count (no auth required).
        const { count: total, error: countError } = await supabase
          .from("follows")
          .select("id", { count: "exact", head: true })
          .eq("followed_id", followedId);

        if (countError) {
          if (countError.code === RELATION_MISSING_CODE) {
            return; // Table not yet created — stay at defaults.
          }
          throw countError;
        }

        if (!cancelled) {
          setFollowersCount(total ?? 0);
        }

        // Current-user relationship (only when logged in).
        if (user?.id) {
          const { data: row, error: rowError } = await supabase
            .from("follows")
            .select("id")
            .eq("follower_id", user.id)
            .eq("followed_id", followedId)
            .maybeSingle();

          if (rowError && rowError.code !== RELATION_MISSING_CODE) {
            throw rowError;
          }

          if (!cancelled) {
            setFollowing(!!row);
          }
        }
      } catch (err) {
        console.error("useFollow load error:", err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [followedId, user?.id]);

  // -----------------------------------------------------------------------
  // Toggle follow / unfollow
  // -----------------------------------------------------------------------

  const toggle = useCallback(async () => {
    // Signal to the caller: show the auth gate.
    if (!user) {
      return false;
    }

    if (!followedId || user.id === followedId) return false;

    const wasFollowing = followingRef.current;
    const prevCount = followersCountRef.current;

    // Optimistic update.
    setFollowing(!wasFollowing);
    setFollowersCount(wasFollowing ? prevCount - 1 : prevCount + 1);

    try {
      if (wasFollowing) {
        const { error } = await supabase
          .from("follows")
          .delete()
          .eq("follower_id", user.id)
          .eq("followed_id", followedId);

        if (error) throw error;
      } else {
        const { error } = await supabase.from("follows").upsert(
          { follower_id: user.id, followed_id: followedId },
          { onConflict: "follower_id,followed_id", ignoreDuplicates: true }
        );

        if (error) throw error;
      }

      return true;
    } catch (err) {
      // Rollback optimistic update.
      setFollowing(wasFollowing);
      setFollowersCount(prevCount);

      if (err.code !== RELATION_MISSING_CODE) {
        console.error("useFollow toggle error:", err.message);
      }

      // Rejected or anonymous write: let the caller route to the auth gate.
      return false;
    }
  }, [user, followedId]);

  // Return null-safe defaults when no followedId supplied.
  if (!followedId) {
    return { following: false, followersCount: 0, toggle: noop, loading: false };
  }

  return { following, followersCount, toggle, loading };
}
