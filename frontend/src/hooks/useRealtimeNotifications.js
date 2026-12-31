import { useCallback, useContext, useEffect, useRef, useState } from "react";

import { supabase } from "../services/supabase";
import { NotificationsContext } from "../context/NotificationsContext";
import useAuth from "./useAuth";

const RELATION_MISSING_CODE = "42P01";
const POLL_INTERVAL_MS = 60_000;
const NOTIFICATIONS_LIMIT = 50;

/**
 * useRealtimeNotifications()
 *
 * Returns the shared NotificationsContext state when mounted inside
 * <NotificationsProvider>, preventing duplicate Realtime channels between
 * Navbar and Notifications. Falls back to a standalone subscription only if
 * called outside the provider.
 */
export default function useRealtimeNotifications() {
  const shared = useContext(NotificationsContext);
  if (shared) return shared;
  return useStandaloneRealtimeNotifications();
}

function useStandaloneRealtimeNotifications() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);

  // Flag: realtime is healthy so polling is not needed.
  const realtimeOkRef = useRef(false);
  const pollTimerRef = useRef(null);
  const mountedRef = useRef(true);

  // -----------------------------------------------------------------------
  // Fetch helpers
  // -----------------------------------------------------------------------

  const fetchNotifications = useCallback(async () => {
    if (!userId) return;

    try {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(NOTIFICATIONS_LIMIT);

      if (error) {
        if (error.code === RELATION_MISSING_CODE) return;
        throw error;
      }

      if (!mountedRef.current) return;

      const rows = data ?? [];
      setNotifications(rows);

      // Determine unread count — handle tables that only have is_read.
      const unreadRows = rows.filter((n) => {
        if (typeof n.is_read === "boolean") return !n.is_read;
        return false;
      });
      setUnread(unreadRows.length);
    } catch (err) {
      console.error("useRealtimeNotifications fetch error:", err.message);
    }
  }, [userId]);
  // -----------------------------------------------------------------------

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      await fetchNotifications();
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [fetchNotifications]);

  // -----------------------------------------------------------------------
  // Polling fallback
  // -----------------------------------------------------------------------

  const startPolling = useCallback(() => {
    if (pollTimerRef.current) return; // already polling
    pollTimerRef.current = setInterval(() => {
      if (!realtimeOkRef.current && mountedRef.current) {
        fetchNotifications();
      }
    }, POLL_INTERVAL_MS);
  }, [fetchNotifications]);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  // -----------------------------------------------------------------------
  // Realtime subscription + initial load
  // -----------------------------------------------------------------------

  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    mountedRef.current = true;

    if (!userId) {
      return;
    }

    // Initial load.
    refresh();

    const channelName = `notifications-${userId}`;

    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (!mountedRef.current) return;
          const newRow = payload.new;
          setNotifications((prev) => [newRow, ...prev].slice(0, NOTIFICATIONS_LIMIT));
          if (!newRow.is_read) {
            setUnread((prev) => prev + 1);
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (!mountedRef.current) return;
          const updated = payload.new;
          setNotifications((prev) =>
            prev.map((n) => (n.id === updated.id ? { ...n, ...updated } : n))
          );
          // Recount unread from the updated list.
          setNotifications((prev) => {
            const unreadCount = prev.filter((n) => !n.is_read).length;
            setUnread(unreadCount);
            return prev;
          });
        }
      )
      .subscribe((status, err) => {
        if (!mountedRef.current) return;

        if (status === "SUBSCRIBED") {
          realtimeOkRef.current = true;
          stopPolling();
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || err) {
          realtimeOkRef.current = false;
          console.warn("useRealtimeNotifications: realtime error, falling back to polling.", err?.message);
          startPolling();
        } else if (status === "CLOSED") {
          realtimeOkRef.current = false;
        }
      });

    return () => {
      mountedRef.current = false;
      realtimeOkRef.current = false;
      stopPolling();
      channel.unsubscribe();
    };
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps
  /* eslint-enable react-hooks/set-state-in-effect */

  // -----------------------------------------------------------------------
  // markRead
  // -----------------------------------------------------------------------

  const markRead = useCallback(
    async (id) => {
      if (!userId || !id) return;

      // Optimistic update.
      setNotifications((prev) =>
        prev.map((n) =>
          n.id === id ? { ...n, is_read: true, read_at: new Date().toISOString() } : n
        )
      );
      setUnread((prev) => Math.max(0, prev - 1));

      try {
        const update = { is_read: true };

        // Try to include read_at; fall back gracefully if column is absent.
        try {
          update.read_at = new Date().toISOString();
        } catch {
          // noop
        }

        const { error } = await supabase
          .from("notifications")
          .update(update)
          .eq("id", id)
          .eq("user_id", userId);

        if (error) {
          if (error.code === RELATION_MISSING_CODE) return;
          throw error;
        }
      } catch (err) {
        console.error("markRead error:", err.message);
        // Re-fetch to restore accurate state.
        fetchNotifications();
      }
    },
    [userId, fetchNotifications]
  );

  // -----------------------------------------------------------------------
  // markAllRead
  // -----------------------------------------------------------------------

  const markAllRead = useCallback(async () => {
    if (!userId) return;

    // Optimistic update.
    setNotifications((prev) =>
      prev.map((n) => ({ ...n, is_read: true, read_at: n.read_at ?? new Date().toISOString() }))
    );
    setUnread(0);

    try {
      const update = { is_read: true };

      try {
        update.read_at = new Date().toISOString();
      } catch {
        // noop
      }

      const { error } = await supabase
        .from("notifications")
        .update(update)
        .eq("user_id", userId)
        .eq("is_read", false);

      if (error) {
        if (error.code === RELATION_MISSING_CODE) return;
        throw error;
      }
    } catch (err) {
      console.error("markAllRead error:", err.message);
      // Re-fetch to restore accurate state.
      fetchNotifications();
    }
  }, [userId, fetchNotifications]);

  return { unread, notifications, markRead, markAllRead, refresh, loading };
}
