import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    Bell,
    BellRing,
    CheckCheck,
    Trash2,
    BriefcaseBusiness,
    Heart,
    MessageCircle,
    UserPlus,
    FolderKanban,
    FileText,
    RefreshCw,
    AlertCircle,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";

import useRealtimeNotifications from "../hooks/useRealtimeNotifications";
import useAuth from "../hooks/useAuth";
import { supabase } from "../services/supabase";
import "./Notifications.css";

// Map notification category/type to an icon
const CATEGORY_ICONS = {
    follow: UserPlus,
    like: Heart,
    job: BriefcaseBusiness,
    message: MessageCircle,
    portfolio: FolderKanban,
    post: FileText,
    default: Bell,
};

const CATEGORY_LABELS = {
    follow: "Follow",
    like: "Like",
    job: "Job",
    message: "Message",
    portfolio: "Portfolio",
    post: "Post",
};

// Resolve a target route from notification data so we can navigate on click
function resolveTargetUrl(notification) {
    const { target_type, target_id, action_url } = notification;
    if (action_url) return action_url;
    if (!target_type || !target_id) return null;
    const routes = {
        product: `/products/${target_id}`,
        worker_service: `/workers/${target_id}`,
        daily_job: `/daily-jobs/${target_id}`,
        organization_job: `/jobs/${target_id}`,
        portfolio: `/portfolio/${target_id}`,
        profile: `/profile/${target_id}`,
        post: `/feed`,
    };
    return routes[target_type] ?? null;
}

// Return initials from a name string for the avatar fallback
function getInitials(name) {
    if (!name) return "?";
    return name
        .split(" ")
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() ?? "")
        .join("");
}

// Format created_at relative to now, with a short fallback
function formatTime(ts) {
    if (!ts) return "";
    try {
        return formatDistanceToNow(new Date(ts), { addSuffix: true });
    } catch {
        return ts;
    }
}

// Determine the category of a notification (handles both old and new schemas)
function getCategory(n) {
    return n.category ?? n.type ?? null;
}

// Delete a single notification by id directly via Supabase (no backend route yet)
async function deleteNotification(id) {
    const { error } = await supabase.from("notifications").delete().eq("id", id);
    if (error) throw error;
}

const CATEGORY_FILTERS = ["follow", "like", "post", "portfolio", "job", "message"];

export default function Notifications() {
    const navigate = useNavigate();
    const { user } = useAuth();

    const { notifications, unread, loading, refresh, markRead, markAllRead } =
        useRealtimeNotifications();

    const [tab, setTab] = useState("unread"); // "unread" | "all"
    const [categoryFilter, setCategoryFilter] = useState(null);
    const [refreshing, setRefreshing] = useState(false);
    const [deletingIds, setDeletingIds] = useState(new Set());
    const [deletedIds, setDeletedIds] = useState(new Set());
    const [error, setError] = useState(null);

    // Filtered list
    const displayed = useMemo(() => {
        let list = notifications.filter((n) => !deletedIds.has(n.id));
        if (tab === "unread") list = list.filter((n) => !n.is_read);
        if (categoryFilter) {
            list = list.filter((n) => getCategory(n) === categoryFilter);
        }
        return list;
    }, [notifications, tab, categoryFilter, deletedIds]);

    async function handleRefresh() {
        setRefreshing(true);
        setError(null);
        try {
            await refresh();
        } catch (err) {
            setError(err.message ?? "Could not refresh notifications.");
        } finally {
            setRefreshing(false);
        }
    }

    async function handleOpen(notification) {
        // Mark as read if unread
        if (!notification.is_read) {
            await markRead(notification.id);
        }
        const url = resolveTargetUrl(notification);
        if (url) navigate(url);
    }

    async function handleDelete(id) {
        setDeletingIds((prev) => new Set(prev).add(id));
        try {
            await deleteNotification(id);
            setDeletedIds((prev) => new Set(prev).add(id));
        } catch (err) {
            console.error("Delete notification error:", err.message);
        } finally {
            setDeletingIds((prev) => {
                const next = new Set(prev);
                next.delete(id);
                return next;
            });
        }
    }

    // --- Not logged in ---
    if (!user) {
        return (
            <main className="notifications-page">
                <div className="notifications-empty">
                    <div className="empty-notification-icon"><Bell size={36} /></div>
                    <h2>Sign in to view notifications</h2>
                    <p>Your notifications will appear here once you are logged in.</p>
                    <button
                        type="button"
                        className="notification-login-button"
                        onClick={() => navigate("/login")}
                    >
                        Sign in
                    </button>
                </div>
            </main>
        );
    }

    return (
        <main className="notifications-page">
            {/* PAGE HEADER */}
            <header className="notifications-header">
                <div className="notifications-heading">
                    <div className="notifications-heading-icon">
                        <BellRing size={23} />
                    </div>
                    <div>
                        <h1>Notifications</h1>
                        <p>Stay updated about your marketplace activity.</p>
                    </div>
                </div>
                <button
                    type="button"
                    className="mark-all-button"
                    disabled={unread === 0 || loading}
                    onClick={markAllRead}
                >
                    <CheckCheck size={17} /> Mark all as read
                </button>
            </header>

            {/* UNREAD SUMMARY */}
            <div className="notification-summary">
                <div className="notification-summary-card">
                    <div>
                        <span>Unread notifications</span>
                        <strong>{unread}</strong>
                    </div>
                    <div className="summary-icon summary-unread">
                        <Bell size={21} />
                    </div>
                </div>
            </div>

            {/* MAIN PANEL */}
            <section className="notification-content">
                {/* TOOLBAR */}
                <div className="notification-toolbar">
                    <nav className="notification-tabs">
                        <button
                            type="button"
                            className={tab === "unread" ? "active" : ""}
                            onClick={() => setTab("unread")}
                        >
                            Unread <span>{unread}</span>
                        </button>
                        <button
                            type="button"
                            className={tab === "all" ? "active" : ""}
                            onClick={() => setTab("all")}
                        >
                            All
                        </button>
                    </nav>

                    <button
                        type="button"
                        className="notification-refresh"
                        disabled={refreshing || loading}
                        onClick={handleRefresh}
                        title="Refresh notifications"
                    >
                        <RefreshCw size={14} className={refreshing ? "refreshing" : ""} />
                        <span>Refresh</span>
                    </button>
                </div>

                {/* CATEGORY FILTER CHIPS */}
                <div
                    style={{
                        display: "flex",
                        gap: 6,
                        flexWrap: "wrap",
                        padding: "10px 19px 0",
                    }}
                >
                    <button
                        type="button"
                        onClick={() => setCategoryFilter(null)}
                        style={{
                            padding: "4px 10px",
                            borderRadius: 999,
                            border: "1px solid",
                            fontSize: 11,
                            fontWeight: 700,
                            cursor: "pointer",
                            background: categoryFilter === null ? "#087f5b" : "#f4faf6",
                            color: categoryFilter === null ? "#fff" : "#087f5b",
                            borderColor: categoryFilter === null ? "#087f5b" : "#b9dfc8",
                        }}
                    >
                        All
                    </button>
                    {CATEGORY_FILTERS.map((cat) => (
                        <button
                            key={cat}
                            type="button"
                            onClick={() =>
                                setCategoryFilter((prev) => (prev === cat ? null : cat))
                            }
                            style={{
                                padding: "4px 10px",
                                borderRadius: 999,
                                border: "1px solid",
                                fontSize: 11,
                                fontWeight: 700,
                                cursor: "pointer",
                                background: categoryFilter === cat ? "#087f5b" : "#f4faf6",
                                color: categoryFilter === cat ? "#fff" : "#087f5b",
                                borderColor: categoryFilter === cat ? "#087f5b" : "#b9dfc8",
                                textTransform: "capitalize",
                            }}
                        >
                            {CATEGORY_LABELS[cat] ?? cat}
                        </button>
                    ))}
                </div>

                {/* ERROR */}
                {error && (
                    <div className="notification-error">
                        <AlertCircle size={15} style={{ marginRight: 6, verticalAlign: "middle" }} />
                        {error}{" "}
                        <button
                            type="button"
                            style={{
                                background: "none",
                                border: "none",
                                color: "#bd3030",
                                fontWeight: 700,
                                cursor: "pointer",
                                textDecoration: "underline",
                            }}
                            onClick={handleRefresh}
                        >
                            Retry
                        </button>
                    </div>
                )}

                {/* LOADING SKELETON */}
                {loading && notifications.length === 0 && (
                    <div className="notification-loading">
                        <div className="notification-spinner" />
                        <p>Loading notifications…</p>
                    </div>
                )}

                {/* LIST */}
                {!loading || notifications.length > 0 ? (
                    displayed.length > 0 ? (
                        <div className="notification-list">
                            {displayed.map((n) => {
                                const category = getCategory(n);
                                const Icon = CATEGORY_ICONS[category] ?? CATEGORY_ICONS.default;
                                const isUnread = !n.is_read;
                                const isDeleting = deletingIds.has(n.id);
                                const actorName = n.actor_name ?? n.sender_name ?? null;
                                const avatarUrl = n.actor_avatar_url ?? n.sender_avatar_url ?? null;

                                return (
                                    <article
                                        key={n.id}
                                        className={`notification-card ${isUnread ? "is-unread" : "is-read"}`}
                                    >
                                        <button
                                            type="button"
                                            className="notification-main"
                                            onClick={() => handleOpen(n)}
                                            disabled={isDeleting}
                                        >
                                            {/* Avatar */}
                                            {avatarUrl ? (
                                                <div className="notification-sender-avatar">
                                                    <img src={avatarUrl} alt={actorName ?? "User"} />
                                                </div>
                                            ) : actorName ? (
                                                <div className="notification-sender-avatar">
                                                    <span style={{ fontSize: 14, fontWeight: 800 }}>
                                                        {getInitials(actorName)}
                                                    </span>
                                                </div>
                                            ) : (
                                                <div className="notification-icon notification-green">
                                                    <Icon size={20} />
                                                </div>
                                            )}

                                            {/* Details */}
                                            <div className="notification-details">
                                                {actorName && (
                                                    <div className="notification-sender-name">
                                                        <strong>{actorName}</strong>
                                                    </div>
                                                )}
                                                <div className="notification-title-row">
                                                    <h3>{n.title ?? n.body ?? "Notification"}</h3>
                                                    {isUnread && (
                                                        <span className="notification-unread-dot" />
                                                    )}
                                                </div>
                                                {n.body && n.title && (
                                                    <p>{n.body}</p>
                                                )}
                                                {/* Category chip */}
                                                {category && (
                                                    <span
                                                        style={{
                                                            display: "inline-block",
                                                            marginTop: 4,
                                                            padding: "1px 7px",
                                                            borderRadius: 999,
                                                            fontSize: 10,
                                                            fontWeight: 700,
                                                            background: "#e8f5ed",
                                                            color: "#087f5b",
                                                            textTransform: "capitalize",
                                                        }}
                                                    >
                                                        {CATEGORY_LABELS[category] ?? category}
                                                    </span>
                                                )}
                                                <span className="notification-date">
                                                    {formatTime(n.created_at)}
                                                </span>
                                            </div>
                                        </button>

                                        {/* Action buttons */}
                                        <div className="notification-actions">
                                            {isUnread && (
                                                <button
                                                    type="button"
                                                    className="notification-action"
                                                    title="Mark as read"
                                                    disabled={isDeleting}
                                                    onClick={() => markRead(n.id)}
                                                >
                                                    <CheckCheck size={15} />
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                className="notification-action delete-action"
                                                title="Delete"
                                                disabled={isDeleting}
                                                onClick={() => handleDelete(n.id)}
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </div>
                                    </article>
                                );
                            })}
                        </div>
                    ) : (
                        /* EMPTY STATE */
                        <div className="notifications-empty">
                            <div className="empty-notification-icon">
                                <CheckCheck size={36} />
                            </div>
                            {tab === "unread" ? (
                                <>
                                    <h2>All caught up!</h2>
                                    <p>
                                        You have no unread notifications
                                        {categoryFilter ? ` in the "${CATEGORY_LABELS[categoryFilter] ?? categoryFilter}" category` : ""}.
                                        Switch to <strong>All</strong> to see your history.
                                    </p>
                                </>
                            ) : (
                                <>
                                    <h2>No notifications yet</h2>
                                    <p>
                                        When someone follows you, likes your post, or sends you a message, it will appear here.
                                    </p>
                                </>
                            )}
                        </div>
                    )
                ) : null}
            </section>
        </main>
    );
}
