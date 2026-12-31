import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    Eye,
    Heart,
    Users,
    UserRound,
    Package,
    BriefcaseBusiness,
    Briefcase,
    Building2,
    DatabaseZap,
    Loader2,
    AlertCircle,
    BarChart2,
    MessageCircle,
    Bookmark,
} from "lucide-react";
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    Tooltip,
    ResponsiveContainer,
    Cell,
} from "recharts";

import { useAnalytics } from "../hooks/useAnalytics";
import useCreatorAnalytics from "../hooks/useCreatorAnalytics";
import useAuth from "../hooks/useAuth";
import { supabase } from "../services/supabase";
import "./AnalyticsDashboard.css";

// ---------------------------------------------------------------------------
// Colour palette for bars
// ---------------------------------------------------------------------------
const BAR_COLOURS = ["#087f5b", "#0ca678", "#20c997", "#66d9b7", "#c3fae8"];

// ---------------------------------------------------------------------------
// PhotoScroll creator analytics date helpers (YYYY-MM-DD strings)
// ---------------------------------------------------------------------------
function isoDateDaysAgo(days) {
    const date = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    return date.toISOString().slice(0, 10);
}


// ---------------------------------------------------------------------------
// Summary card
// ---------------------------------------------------------------------------
function SummaryCard({ icon, label, value, loading }) {
    return (
        <div className="analytics-summary-card">
            <span className="analytics-summary-icon">{icon}</span>
            <div>
                <p className="analytics-summary-label">{label}</p>
                {loading ? (
                    <Loader2 size={18} className="spin" />
                ) : (
                    <strong className="analytics-summary-value">
                        {value !== null && value !== undefined
                            ? Number(value).toLocaleString()
                            : "—"}
                    </strong>
                )}
            </div>
        </div>
    );
}

// ---------------------------------------------------------------------------
// Per-item row
// ---------------------------------------------------------------------------
function ItemRow({ label, type, views, likes, migrationPending }) {
    return (
        <div className="analytics-item-row">
            <span className="analytics-item-label">{label}</span>
            <span className="analytics-item-type">{type}</span>
            <span className="analytics-item-stat">
                <Eye size={14} />
                {migrationPending ? (
                    <small className="migration-note">pending migration</small>
                ) : (
                    Number(views || 0).toLocaleString()
                )}
            </span>
            <span className="analytics-item-stat">
                <Heart size={14} />
                {migrationPending ? (
                    <small className="migration-note">pending migration</small>
                ) : (
                    Number(likes || 0).toLocaleString()
                )}
            </span>
        </div>
    );
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export default function AnalyticsDashboard() {
    const navigate = useNavigate();
    const { user } = useAuth();

    // Redirect unauthenticated visitors to login
    useEffect(() => {
        if (user === null) {
            navigate("/login", {
                replace: true,
                state: { from: "/account/analytics" },
            });
        }
    }, [user, navigate]);

    // Analytics summary from the backend hook
    const { data, loading, error, migrationPending } = useAnalytics("summary");

    // -----------------------------------------------------------------------
    // PhotoScroll creator analytics (owner-scoped, date-range filtered)
    // -----------------------------------------------------------------------
    const [photoFrom, setPhotoFrom] = useState(isoDateDaysAgo(29));
    const [photoTo, setPhotoTo] = useState(isoDateDaysAgo(0));

    const creatorAnalytics = useCreatorAnalytics({
        from: photoFrom,
        to: photoTo,
    });


    // -----------------------------------------------------------------------
    // Per-item data loaded directly from supabase
    // -----------------------------------------------------------------------
    const [items, setItems] = useState([]);
    const [itemsLoading, setItemsLoading] = useState(true);
    const [itemsMigrationPending, setItemsMigrationPending] = useState(false);

    useEffect(() => {
        if (!user?.id) return;
        let active = true;

        async function loadItems() {
            setItemsLoading(true);

            try {
                const rows = [];

                // Products
                const prodResult = await supabase
                    .from("products_feed")
                    .select("id,title,view_count,like_count")
                    .eq("seller_id", user.id);

                if (!prodResult.error) {
                    for (const p of prodResult.data || []) {
                        rows.push({
                            id: p.id,
                            label: p.title || "Product",
                            type: "Product",
                            views: p.view_count ?? 0,
                            likes: p.like_count ?? 0,
                        });
                    }
                }

                // Worker services
                const svcResult = await supabase
                    .from("worker_services_feed")
                    .select("id,title,view_count,like_count")
                    .eq("user_id", user.id);

                if (!svcResult.error) {
                    for (const s of svcResult.data || []) {
                        rows.push({
                            id: s.id,
                            label: s.title || "Service",
                            type: "Service",
                            views: s.view_count ?? 0,
                            likes: s.like_count ?? 0,
                        });
                    }
                }

                // Daily jobs
                const jobResult = await supabase
                    .from("jobs")
                    .select("id,title,view_count,like_count")
                    .eq("poster_id", user.id)
                    .eq("moderation_status", "approved");

                if (!jobResult.error) {
                    for (const j of jobResult.data || []) {
                        rows.push({
                            id: j.id,
                            label: j.title || "Daily Job",
                            type: "Daily Job",
                            views: j.view_count ?? 0,
                            likes: j.like_count ?? 0,
                        });
                    }
                }

                // Org job posts
                const orgResult = await supabase
                    .from("job_posts")
                    .select("id,title,view_count,like_count")
                    .eq("publisher_id", user.id)
                    .eq("status", "approved");

                // 42P01 means table not yet created
                if (orgResult.error?.code === "42P01") {
                    setItemsMigrationPending(true);
                } else if (!orgResult.error) {
                    for (const o of orgResult.data || []) {
                        rows.push({
                            id: o.id,
                            label: o.title || "Org Job",
                            type: "Org Job",
                            views: o.view_count ?? 0,
                            likes: o.like_count ?? 0,
                        });
                    }
                }

                if (active) setItems(rows);
            } catch (err) {
                console.error("Analytics items load error:", err.message);
            } finally {
                if (active) setItemsLoading(false);
            }
        }

        loadItems();
        return () => {
            active = false;
        };
    }, [user?.id]);

    // -----------------------------------------------------------------------
    // Build content breakdown chart data
    // -----------------------------------------------------------------------
    const breakdownData = (() => {
        // Prefer backend-supplied contentBreakdown
        if (data?.contentBreakdown?.length) {
            return data.contentBreakdown;
        }
        // Derive from per-item rows grouped by type
        const groups = {};
        for (const item of items) {
            groups[item.type] = (groups[item.type] || 0) + Number(item.views || 0);
        }
        return Object.entries(groups).map(([name, views]) => ({ name, views }));
    })();

    // -----------------------------------------------------------------------
    // PhotoScroll creator analytics derived values
    // -----------------------------------------------------------------------
    const creatorTotals = creatorAnalytics.data?.totals ?? null;
    const creatorTopPosts = Array.isArray(creatorAnalytics.data?.topPosts)
        ? creatorAnalytics.data.topPosts
        : [];
    const creatorRate = creatorAnalytics.data?.engagementRate ?? null;

    // -----------------------------------------------------------------------
    // Guard: not yet logged in (renders null briefly while redirect fires)
    // -----------------------------------------------------------------------
    if (!user) return null;

    // -----------------------------------------------------------------------
    // Migration pending
    // -----------------------------------------------------------------------
    if (migrationPending) {
        return (
            <main className="analytics-page">
                <h1 className="analytics-heading">
                    <BarChart2 size={22} /> Analytics
                </h1>
                <div className="analytics-migration-state">
                    <DatabaseZap size={36} />
                    <h2>Analytics will be available after database migration</h2>
                    <p>
                        The analytics backend tables and views are prepared as SQL
                        migrations and have not been applied to the database yet.
                    </p>
                </div>
            </main>
        );
    }

    // -----------------------------------------------------------------------
    // Error state
    // -----------------------------------------------------------------------
    if (error && !data) {
        return (
            <main className="analytics-page">
                <h1 className="analytics-heading">
                    <BarChart2 size={22} /> Analytics
                </h1>
                <div className="analytics-migration-state">
                    <AlertCircle size={36} />
                    <h2>Could not load analytics</h2>
                    <p>{error}</p>
                </div>
            </main>
        );
    }

    // -----------------------------------------------------------------------
    // Summary values (fall back to 0 if no data yet)
    // -----------------------------------------------------------------------
    const totalViews = data?.total_views ?? data?.totalViews ?? null;
    const totalLikes = data?.total_likes ?? data?.totalLikes ?? null;
    const totalFollowers = data?.total_followers ?? data?.totalFollowers ?? null;
    const profileVisits = data?.profile_visits ?? data?.profileVisits ?? null;

    return (
        <main className="analytics-page">
            <h1 className="analytics-heading">
                <BarChart2 size={22} /> Analytics
            </h1>

            {/* Summary cards */}
            <section
                className="analytics-summary-grid"
                aria-label="Analytics summary"
            >
                <SummaryCard
                    icon={<Eye size={20} />}
                    label="Total views"
                    value={totalViews}
                    loading={loading}
                />
                <SummaryCard
                    icon={<Heart size={20} />}
                    label="Total likes"
                    value={totalLikes}
                    loading={loading}
                />
                <SummaryCard
                    icon={<Users size={20} />}
                    label="Total followers"
                    value={totalFollowers}
                    loading={loading}
                />
                <SummaryCard
                    icon={<UserRound size={20} />}
                    label="Profile visits"
                    value={profileVisits}
                    loading={loading}
                />
            </section>

            {/* Content breakdown chart */}
            <section className="analytics-chart-section" aria-label="Content breakdown">
                <h2>Content breakdown (views)</h2>

                {breakdownData.length === 0 ? (
                    <p className="analytics-empty">No content view data yet.</p>
                ) : (
                    <ResponsiveContainer width="100%" height={260}>
                        <BarChart
                            data={breakdownData}
                            margin={{ top: 8, right: 16, left: 0, bottom: 4 }}
                        >
                            <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                            <YAxis tick={{ fontSize: 12 }} allowDecimals={false} />
                            <Tooltip
                                formatter={(value) =>
                                    [Number(value).toLocaleString(), "Views"]
                                }
                            />
                            <Bar dataKey="views" radius={[6, 6, 0, 0]}>
                                {breakdownData.map((_, index) => (
                                    <Cell
                                        key={index}
                                        fill={BAR_COLOURS[index % BAR_COLOURS.length]}
                                    />
                                ))}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                )}
            </section>

            {/* Per-item statistics */}
            <section className="analytics-items-section" aria-label="Per-item statistics">
                <h2>Your content</h2>

                {itemsMigrationPending && (
                    <p className="analytics-migration-note">
                        <DatabaseZap size={15} />
                        Some item statistics require a database migration.
                    </p>
                )}

                {itemsLoading ? (
                    <div className="analytics-loading">
                        <Loader2 size={22} className="spin" />
                        <span>Loading item statistics…</span>
                    </div>
                ) : items.length === 0 ? (
                    <p className="analytics-empty">
                        No content found. Post products, services, or jobs to see
                        statistics here.
                    </p>
                ) : (
                    <div className="analytics-items-list">
                        <div className="analytics-item-header">
                            <span>Item</span>
                            <span>Type</span>
                            <span>
                                <Eye size={13} /> Views
                            </span>
                            <span>
                                <Heart size={13} /> Likes
                            </span>
                        </div>
                        {items.map((item) => (
                            <ItemRow
                                key={`${item.type}-${item.id}`}
                                label={item.label}
                                type={item.type}
                                views={item.views}
                                likes={item.likes}
                                migrationPending={false}
                            />
                        ))}
                    </div>
                )}
            </section>

            {/* PhotoScroll creator analytics */}
            <section
                className="analytics-chart-section analytics-photo-creator"
                aria-label="Photo creator analytics"
            >
                <div className="analytics-photo-heading">
                    <h2>Photo creator analytics</h2>

                    <div className="analytics-photo-filters">
                        <label>
                            <span>From</span>
                            <input
                                type="date"
                                value={photoFrom}
                                max={photoTo}
                                aria-label="Photo analytics range start date"
                                onChange={(event) =>
                                    setPhotoFrom(event.target.value)
                                }
                            />
                        </label>
                        <label>
                            <span>To</span>
                            <input
                                type="date"
                                value={photoTo}
                                min={photoFrom}
                                aria-label="Photo analytics range end date"
                                onChange={(event) =>
                                    setPhotoTo(event.target.value)
                                }
                            />
                        </label>
                    </div>
                </div>

                {creatorAnalytics.migrationPending && (
                    <p className="analytics-migration-note">
                        <DatabaseZap size={15} />
                        Photo creator analytics require the photo posts
                        database migration to be approved and applied.
                    </p>
                )}

                {!creatorAnalytics.migrationPending &&
                    creatorAnalytics.error && (
                        <p className="analytics-empty" role="alert">
                            {creatorAnalytics.error}
                        </p>
                    )}

                {!creatorAnalytics.migrationPending &&
                    !creatorAnalytics.error && (
                        <>
                            <div
                                className="analytics-summary-grid"
                                aria-label="Photo creator analytics summary"
                            >
                                <SummaryCard
                                    icon={<Eye size={20} />}
                                    label="Photo views"
                                    value={creatorTotals?.views ?? 0}
                                    loading={creatorAnalytics.loading}
                                />
                                <SummaryCard
                                    icon={<Heart size={20} />}
                                    label="Photo likes"
                                    value={creatorTotals?.likes ?? 0}
                                    loading={creatorAnalytics.loading}
                                />
                                <SummaryCard
                                    icon={<MessageCircle size={20} />}
                                    label="Photo comments"
                                    value={creatorTotals?.comments ?? 0}
                                    loading={creatorAnalytics.loading}
                                />
                                <SummaryCard
                                    icon={<Bookmark size={20} />}
                                    label="Photo saves"
                                    value={creatorTotals?.saves ?? 0}
                                    loading={creatorAnalytics.loading}
                                />
                                <SummaryCard
                                    icon={<BarChart2 size={20} />}
                                    label="Engagement rate"
                                    value={
                                        creatorRate === null
                                            ? null
                                            : `${(Number(creatorRate) * 100).toFixed(2)}%`
                                    }
                                    loading={creatorAnalytics.loading}
                                />
                            </div>

                            <h3>Top photo posts (engagement)</h3>

                            {creatorTopPosts.length === 0 ? (
                                <p className="analytics-empty">
                                    No photo posts in this date range yet.
                                </p>
                            ) : (
                                <ResponsiveContainer width="100%" height={240}>
                                    <BarChart
                                        data={creatorTopPosts.map((post) => ({
                                            name:
                                                (post.caption || post.id || "")
                                                    .slice(0, 18) || "Post",
                                            engagement: post.engagement ?? 0,
                                        }))}
                                        margin={{
                                            top: 8,
                                            right: 16,
                                            left: 0,
                                            bottom: 4,
                                        }}
                                    >
                                        <XAxis
                                            dataKey="name"
                                            tick={{ fontSize: 11 }}
                                        />
                                        <YAxis
                                            tick={{ fontSize: 12 }}
                                            allowDecimals={false}
                                        />
                                        <Tooltip
                                            formatter={(value) => [
                                                Number(value).toLocaleString(),
                                                "Engagement",
                                            ]}
                                        />
                                        <Bar
                                            dataKey="engagement"
                                            radius={[6, 6, 0, 0]}
                                        >
                                            {creatorTopPosts.map((_, index) => (
                                                <Cell
                                                    key={index}
                                                    fill={
                                                        BAR_COLOURS[
                                                            index %
                                                                BAR_COLOURS.length
                                                        ]
                                                    }
                                                />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            )}
                        </>
                    )}
            </section>

            {/* Type key */}
            <div className="analytics-type-key">
                <span>
                    <Package size={13} /> Products
                </span>
                <span>
                    <BriefcaseBusiness size={13} /> Services
                </span>
                <span>
                    <Briefcase size={13} /> Daily Jobs
                </span>
                <span>
                    <Building2 size={13} /> Org Jobs
                </span>
            </div>
        </main>
    );
}
