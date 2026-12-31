import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useRef,
    useState,
} from "react";

import { supabase } from "../services/supabase";
import useAuth from "../hooks/useAuth";

const RELATION_MISSING_CODE = "42P01";
const POLL_INTERVAL_MS = 60_000;
const NOTIFICATIONS_LIMIT = 50;

export const NotificationsContext = createContext(null);

export function NotificationsProvider({ children }) {
    const { user } = useAuth();
    const userId = user?.id ?? null;

    const [notifications, setNotifications] = useState([]);
    const [unread, setUnread] = useState(0);
    const [loading, setLoading] = useState(false);

    const realtimeOkRef = useRef(false);
    const pollTimerRef = useRef(null);
    const mountedRef = useRef(true);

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
            setUnread(rows.filter((n) => n.is_read === false).length);
        } catch (err) {
            console.error("NotificationsProvider fetch error:", err.message);
        }
    }, [userId]);

    const refresh = useCallback(async () => {
        setLoading(true);
        try {
            await fetchNotifications();
        } finally {
            if (mountedRef.current) setLoading(false);
        }
    }, [fetchNotifications]);

    const startPolling = useCallback(() => {
        if (pollTimerRef.current) return;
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

    useEffect(() => {
        mountedRef.current = true;

        if (!userId) {
            setNotifications([]);
            setUnread(0);
            return () => {
                mountedRef.current = false;
            };
        }

        refresh();

        const channel = supabase
            .channel(`notifications-${userId}`)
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
                    setNotifications((prev) => {
                        if (prev.some((n) => n.id === newRow.id)) return prev;
                        return [newRow, ...prev].slice(0, NOTIFICATIONS_LIMIT);
                    });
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
                    setNotifications((prev) => {
                        const next = prev.map((n) =>
                            n.id === updated.id ? { ...n, ...updated } : n
                        );
                        setUnread(next.filter((n) => n.is_read === false).length);
                        return next;
                    });
                }
            )
            .on(
                "postgres_changes",
                {
                    event: "DELETE",
                    schema: "public",
                    table: "notifications",
                    filter: `user_id=eq.${userId}`,
                },
                (payload) => {
                    if (!mountedRef.current) return;
                    const deletedId = payload.old?.id;
                    if (!deletedId) return;
                    setNotifications((prev) => {
                        const next = prev.filter((n) => n.id !== deletedId);
                        setUnread(next.filter((n) => n.is_read === false).length);
                        return next;
                    });
                }
            )
            .subscribe((status, err) => {
                if (!mountedRef.current) return;
                if (status === "SUBSCRIBED") {
                    realtimeOkRef.current = true;
                    stopPolling();
                } else if (
                    status === "CHANNEL_ERROR" ||
                    status === "TIMED_OUT" ||
                    err
                ) {
                    realtimeOkRef.current = false;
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
    }, [userId, refresh, startPolling, stopPolling]);

    const markRead = useCallback(
        async (id) => {
            if (!userId || !id) return;

            setNotifications((prev) => {
                const next = prev.map((n) =>
                    n.id === id
                        ? { ...n, is_read: true, read_at: n.read_at ?? new Date().toISOString() }
                        : n
                );
                setUnread(next.filter((n) => n.is_read === false).length);
                return next;
            });

            try {
                const { error } = await supabase
                    .from("notifications")
                    .update({ is_read: true })
                    .eq("id", id)
                    .eq("user_id", userId);

                if (error && error.code !== RELATION_MISSING_CODE) throw error;
            } catch (err) {
                console.error("markRead error:", err.message);
                fetchNotifications();
            }
        },
        [userId, fetchNotifications]
    );

    const markAllRead = useCallback(async () => {
        if (!userId) return;

        setNotifications((prev) =>
            prev.map((n) => ({
                ...n,
                is_read: true,
                read_at: n.read_at ?? new Date().toISOString(),
            }))
        );
        setUnread(0);

        try {
            const { error } = await supabase
                .from("notifications")
                .update({ is_read: true })
                .eq("user_id", userId)
                .eq("is_read", false);

            if (error && error.code !== RELATION_MISSING_CODE) throw error;
        } catch (err) {
            console.error("markAllRead error:", err.message);
            fetchNotifications();
        }
    }, [userId, fetchNotifications]);

    return (
        <NotificationsContext.Provider
            value={{ unread, notifications, markRead, markAllRead, refresh, loading }}
        >
            {children}
        </NotificationsContext.Provider>
    );
}

export function useNotificationsContext() {
    return useContext(NotificationsContext);
}
