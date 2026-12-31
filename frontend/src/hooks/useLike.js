// Requires migration 001_social_engagement.sql

import { useCallback, useEffect, useRef, useState } from "react";

import { supabase } from "../services/supabase";
import useAuth from "./useAuth";

const RELATION_MISSING_CODE = "42P01";

/**
 * useLike(itemType, itemId)
 *
 * Tracks whether the authenticated user has liked an item and exposes the
 * total like count.  Optimistic updates are applied immediately and rolled
 * back on failure.
 *
 * For unauthenticated users, toggle() returns `false` so the caller can
 * surface an auth-gate dialog.
 *
 * @param {string} itemType - e.g. "product", "job", "worker"
 * @param {string|undefined} itemId - UUID of the item
 * @returns {{ liked: boolean, likes: number, toggle: Function, loading: boolean }}
 */
export default function useLike(itemType, itemId) {
  const { user } = useAuth();

  const [liked, setLiked] = useState(false);
  const [likes, setLikes] = useState(0);
  const [loading, setLoading] = useState(false);

  const likedRef = useRef(liked);
  const likesRef = useRef(likes);

  useEffect(() => {
    likedRef.current = liked;
  }, [liked]);

  useEffect(() => {
    likesRef.current = likes;
  }, [likes]);

  // -----------------------------------------------------------------------
  // Load initial state
  // -----------------------------------------------------------------------

  useEffect(() => {
    if (!itemType || !itemId) return;

    let cancelled = false;

    async function load() {
      setLoading(true);

      try {
        // Total like count (public).
        const { count: total, error: countError } = await supabase
          .from("likes")
          .select("id", { count: "exact", head: true })
          .eq("item_type", itemType)
          .eq("item_id", itemId);

        if (countError) {
          if (countError.code === RELATION_MISSING_CODE) {
            return; // Table not yet created — stay at defaults.
          }
          throw countError;
        }

        if (!cancelled) {
          setLikes(total ?? 0);
        }

        // Current-user like (only when logged in).
        if (user?.id) {
          const { data: row, error: rowError } = await supabase
            .from("likes")
            .select("id")
            .eq("user_id", user.id)
            .eq("item_type", itemType)
            .eq("item_id", itemId)
            .maybeSingle();

          if (rowError && rowError.code !== RELATION_MISSING_CODE) {
            throw rowError;
          }

          if (!cancelled) {
            setLiked(!!row);
          }
        }
      } catch (err) {
        console.error("useLike load error:", err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [itemType, itemId, user?.id]);

  // -----------------------------------------------------------------------
  // Toggle like / unlike
  // -----------------------------------------------------------------------

  /**
   * Toggles the like state.
   *
   * Returns `false` when the user is not authenticated so the caller can
   * show an auth-gate dialog.  Returns `true` when the action succeeded.
   */
  const toggle = useCallback(async () => {
    if (!user) {
      // Signal to caller: show auth gate.
      return false;
    }

    if (!itemType || !itemId) return false;

    const wasLiked = likedRef.current;
    const prevLikes = likesRef.current;

    // Optimistic update.
    setLiked(!wasLiked);
    setLikes(wasLiked ? prevLikes - 1 : prevLikes + 1);

    try {
      if (wasLiked) {
        const { error } = await supabase
          .from("likes")
          .delete()
          .eq("user_id", user.id)
          .eq("item_type", itemType)
          .eq("item_id", itemId);

        if (error) throw error;
      } else {
        const { error } = await supabase.from("likes").upsert(
          { user_id: user.id, item_type: itemType, item_id: itemId },
          { onConflict: "user_id,item_type,item_id", ignoreDuplicates: true }
        );

        if (error) throw error;
      }

      return true;
    } catch (err) {
      // Rollback optimistic update.
      setLiked(wasLiked);
      setLikes(prevLikes);

      if (err.code !== RELATION_MISSING_CODE) {
        console.error("useLike toggle error:", err.message);
      }

      return false;
    }
  }, [user, itemType, itemId]);

  return { liked, likes, toggle, loading };
}
