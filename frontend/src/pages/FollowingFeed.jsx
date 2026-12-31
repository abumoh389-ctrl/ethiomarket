import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    Building2,
    CalendarClock,
    Clock,
    FolderKanban,
    MapPin,
    ShoppingBag,
    Users,
    Wallet,
} from "lucide-react";

import useAuth from "../hooks/useAuth";
import { apiGet } from "../services/api";
import { supabase, getPublicImageUrl } from "../services/supabase";
import { mapFeedItem, normalizeFeedRow } from "../lib/social/feedAssembly";
import SocialActionBar from "../components/SocialActionBar";
import ProfileAvatar from "../components/ProfileAvatar";
import "./FollowingFeed.css";

const FEED_PAGE_LIMIT = 30;

/** Tab filters over the loaded feed. Portfolio items appear under "All". */
const TABS = [
    { value: "all", label: "All updates", types: null },
    { value: "product", label: "Products", types: ["product"] },
    { value: "worker_service", label: "Workers", types: ["worker_service"] },
    { value: "daily_job", label: "Daily work", types: ["daily_job"] },
    { value: "organization_job", label: "Organizations", types: ["organization_job"] },
];

/** Content-type to detail-source mapping for card enrichment. */
const DETAIL_SOURCES = {
    product: "products_feed",
    worker_service: "worker_services_feed",
    daily_job: "jobs",
    organization_job: "job_posts",
    portfolio_project: "portfolio_projects",
    portfolio_update: "portfolio_progress_updates",
};

/** Bucket used to resolve cover image paths per content type. */
const COVER_BUCKETS = {
    product: "product-images",
    worker_service: "worker-portfolio",
    portfolio_project: "worker-portfolio",
    portfolio_update: "worker-portfolio",
};

function formatWhen(value) {
    if (!value) return "";

    const time = Date.parse(value);

    if (Number.isNaN(time)) return "";

    const minutes = Math.max(0, Math.round((Date.now() - time) / 60000));

    if (minutes < 1) return "just now";
    if (minutes < 60) return `${minutes}m ago`;

    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;

    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;

    return new Date(time).toLocaleDateString();
}

function formatEtb(value) {
    const number = Number(value);

    if (!Number.isFinite(number) || value === null || value === undefined || value === "") {
        return null;
    }

    return `${number.toLocaleString()} ETB`;
}

function coverUrl(item, detail) {
    const path =
        item.coverImagePath ||
        detail?.images?.[0]?.image_url ||
        detail?.cover_image ||
        detail?.cover_image_path ||
        detail?.image_url ||
        null;

    if (!path) return null;

    const bucket = COVER_BUCKETS[item.type] || "product-images";

    if (path.startsWith("https://") || path.startsWith("http://")) {
        return path;
    }

    return getPublicImageUrl(bucket, path);
}

/**
 * Load poster profiles for the given user ids. Prefers the `public_profiles`
 * view (phone-safe by construction) and falls back to reading the safe
 * columns directly from `profiles`.
 */
async function fetchPosters(ids) {
    const unique = [...new Set(ids.filter(Boolean))];

    if (unique.length === 0) return {};

    const columns = "id, full_name, avatar_path, region, profession, is_verified";

    const { data: viewRows, error: viewError } = await supabase
        .from("public_profiles")
        .select(columns)
        .in("id", unique);

    if (!viewError && Array.isArray(viewRows)) {
        return Object.fromEntries(viewRows.map((row) => [row.id, row]));
    }

    const { data: profileRows, error: profileError } = await supabase
        .from("profiles")
        .select("id, full_name, avatar_path, region")
        .in("id", unique);

    if (profileError) throw profileError;

    return Object.fromEntries((profileRows || []).map((row) => [row.id, row]));
}

/** Load per-type detail rows (price, description, status, …) for the feed. */
async function fetchDetails(type, ids) {
    const table = DETAIL_SOURCES[type];
    const unique = [...new Set(ids.filter(Boolean))];

    if (!table || unique.length === 0) return {};

    const { data, error } = await supabase
        .from(table)
        .select("*")
        .in("id", unique)
        .limit(200);

    if (error) throw error;

    return Object.fromEntries((data || []).map((row) => [row.id, row]));
}

/**
 * Following feed page.
 *
 * Loads the backend-assembled feed (GET /feed/following), normalizes each row
 * through the pure feed assembly module so content-type identity survives
 * mapping, enriches poster identity and per-type display fields from real
 * tables, and renders type-specific cards with real engagement wiring.
 * Requires: 10.1, 10.2, 10.3, 10.4.
 */
export default function FollowingFeed() {
    const { user, loading: authLoading, isGuest } = useAuth();

    const [filter, setFilter] = useState("all");
    const [items, setItems] = useState([]);
    const [posters, setPosters] = useState({});
    const [details, setDetails] = useState({});
    const [nextCursor, setNextCursor] = useState(null);
    const [loading, setLoading] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [error, setError] = useState(null);

    const loadPage = useCallback(async (cursor) => {
        const endpoint = `/feed/following?limit=${FEED_PAGE_LIMIT}${
            cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""
        }`;

        const response = await apiGet(endpoint);

        const rows = Array.isArray(response?.data) ? response.data : [];

        const pageItems = rows
            .map((row) => mapFeedItem(normalizeFeedRow(row)))
            .filter((item) => item && item.type && item.id);

        // Enrich poster identity and per-type display fields from real data.
        const posterIds = pageItems.map((item) => item.authorId);
        const detailIdsByType = pageItems.reduce((accumulator, item) => {
            accumulator[item.type] = accumulator[item.type] || [];
            accumulator[item.type].push(item.id);
            return accumulator;
        }, {});

        const [posterMap, detailMap] = await Promise.all([
            fetchPosters(posterIds).catch(() => ({})),
            Promise.all(
                Object.entries(detailIdsByType).map(async ([type, ids]) => [
                    type,
                    await fetchDetails(type, ids).catch(() => ({})),
                ])
            ).then(Object.fromEntries),
        ]);

        // Cursor: prefer the backend-provided one; otherwise derive it from
        // the oldest item on this page so load-more keeps working.
        const pageCursor =
            response?.nextCursor ||
            (pageItems.length === FEED_PAGE_LIMIT
                ? pageItems[pageItems.length - 1].publishedAt
                : null);

        return { pageItems, posterMap, detailMap, pageCursor };
    }, []);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);

        try {
            const page = await loadPage(null);

            setItems(page.pageItems);
            setPosters(page.posterMap);
            setDetails(page.detailMap);
            setNextCursor(page.pageCursor);
        } catch (requestError) {
            const message = String(requestError?.message || "Failed to load your following feed.");

            setError(
                /42P01|42883|does not exist|relation|PGRST/i.test(message)
                    ? "Your following feed is awaiting database migration approval."
                    : message
            );
            setItems([]);
            setNextCursor(null);
        } finally {
            setLoading(false);
        }
    }, [loadPage]);

    const loadMore = useCallback(async () => {
        if (!nextCursor || loadingMore) return;

        setLoadingMore(true);

        try {
            const page = await loadPage(nextCursor);

            setItems((current) => {
                const seen = new Set(current.map((item) => `${item.type}:${item.id}`));
                const merged = [...current];

                for (const item of page.pageItems) {
                    const key = `${item.type}:${item.id}`;
                    if (!seen.has(key)) {
                        seen.add(key);
                        merged.push(item);
                    }
                }

                return merged;
            });

            setPosters((current) => ({ ...current, ...page.posterMap }));
            setDetails((current) => {
                const merged = { ...current };

                for (const [type, rows] of Object.entries(page.detailMap)) {
                    merged[type] = { ...(merged[type] || {}), ...rows };
                }

                return merged;
            });

            setNextCursor(page.pageCursor);
        } catch (requestError) {
            setError(String(requestError?.message || "Failed to load more updates."));
        } finally {
            setLoadingMore(false);
        }
    }, [nextCursor, loadingMore, loadPage]);

    useEffect(() => {
        if (authLoading || !user || isGuest) return;

        let cancelled = false;

        Promise.resolve().then(() => {
            if (!cancelled) load();
        });

        return () => {
            cancelled = true;
        };
    }, [authLoading, user, isGuest, load]);

    const filtered = useMemo(() => {
        const tab = TABS.find((entry) => entry.value === filter);

        if (!tab || !tab.types) return items;

        return items.filter((item) => tab.types.includes(item.type));
    }, [items, filter]);

    if (!authLoading && (!user || isGuest)) {
        return (
            <main className="following-feed-page">
                <header className="following-feed-header">
                    <div>
                        <span>PERSONALIZED FEED</span>
                        <h1>Following</h1>
                        <p>Updates from sellers, workers and organizations you follow.</p>
                    </div>
                </header>
                <div className="following-feed-signin">
                    <h2>Sign in to see updates from accounts you follow</h2>
                    <p>Your personalized feed shows products, services, daily work, organization jobs and portfolio activity from the people you follow.</p>
                    <Link to="/login" state={{ from: "/following", message: "Sign in to view your personalized following feed." }}>Sign in</Link>
                    <Link className="following-feed-signin-secondary" to="/register">Create an account</Link>
                </div>
            </main>
        );
    }

    return (
        <main className="following-feed-page">
            <header className="following-feed-header">
                <div>
                    <span>PERSONALIZED FEED</span>
                    <h1>Following</h1>
                    <p>Updates from sellers, workers and organizations you follow.</p>
                </div>
                <Link to="/followers">Manage follows</Link>
            </header>

            <nav className="following-feed-tabs" aria-label="Feed filters">
                {TABS.map((tab) => (
                    <button
                        key={tab.value}
                        type="button"
                        className={filter === tab.value ? "active" : ""}
                        onClick={() => setFilter(tab.value)}
                    >
                        {tab.label}
                    </button>
                ))}
            </nav>

            <div className="following-feed-list" aria-live="polite">
                {loading && (
                    <div className="following-feed-state">Loading updates from accounts you follow…</div>
                )}

                {!loading && error && (
                    <div className="following-feed-state following-feed-error">
                        <p>{error}</p>
                        <button type="button" onClick={load}>Try again</button>
                    </div>
                )}

                {!loading && !error && filtered.length === 0 && (
                    <div className="following-feed-empty">
                        <h2>{items.length === 0 ? "You are not following anyone yet" : "Nothing in this category yet"}</h2>
                        <p>Follow sellers, workers and organizations to see their latest products, services, jobs and portfolio activity here.</p>
                        <div className="following-feed-empty-actions">
                            <Link to="/products">Discover products</Link>
                            <Link to="/workers">Discover workers</Link>
                            <Link to="/jobs">Discover daily work</Link>
                            <Link to="/followers">Manage follows</Link>
                        </div>
                    </div>
                )}

                {!loading && !error && filtered.map((item) => {
                    const poster = posters[item.authorId] || null;
                    const posterName = poster?.full_name || null;
                    const detail = (details[item.type] || {})[item.id] || null;
                    const image = coverUrl(item, detail);
                    const when = formatWhen(item.publishedAt);

                    return (
                        <article className={`following-feed-card following-feed-${item.type}`} key={`${item.type}:${item.id}`}>
                            <div className="following-feed-author">
                                <ProfileAvatar
                                    name={posterName}
                                    avatarPath={poster?.avatar_path}
                                />
                                <div>
                                    <strong>
                                        {posterName ? (
                                            <Link to={`/profile/${item.authorId}`}>{posterName}</Link>
                                        ) : (
                                            "Followed account"
                                        )}
                                    </strong>
                                    <span>
                                        {when ? `${typeLabel(item.type)} · ${when}` : typeLabel(item.type)}
                                    </span>
                                </div>
                                <span className="following-feed-type">{typeLabel(item.type)}</span>
                            </div>

                            {renderCardBody({ item, detail, image, posterName, poster })}

                            <SocialActionBar
                                itemType={item.type}
                                itemId={item.id}
                            />
                        </article>
                    );
                })}

                {!loading && !error && nextCursor && (
                    <button
                        type="button"
                        className="following-feed-more"
                        onClick={loadMore}
                        disabled={loadingMore}
                    >
                        {loadingMore ? "Loading…" : "Load more updates"}
                    </button>
                )}
            </div>
        </main>
    );
}

function typeLabel(type) {
    switch (type) {
        case "product": return "Product";
        case "worker_service": return "Worker service";
        case "daily_job": return "Daily work";
        case "organization_job": return "Organization job";
        case "portfolio_project": return "Portfolio project";
        case "portfolio_update": return "Portfolio update";
        default: return "Update";
    }
}

function renderCardBody({ item, detail, image, posterName }) {
    const title = item.title || detail?.name || detail?.service_name || detail?.position || "Untitled update";
    const description = item.description || detail?.description || "";

    switch (item.type) {
        case "product": {
            const price = formatEtb(detail?.price_etb ?? detail?.price);
            return (
                <>
                    {image && <img className="following-feed-image" src={image} alt="" loading="lazy" />}
                    <h2><Link to={`/products/${item.id}`}>{title}</Link></h2>
                    {description && <p>{description}</p>}
                    {price && (
                        <div className="following-feed-meta"><Wallet size={15} />{price}</div>
                    )}
                    <div className="following-feed-meta"><ShoppingBag size={15} />Listed by {posterName || "a followed seller"}</div>
                </>
            );
        }

        case "worker_service": {
            const price = formatEtb(detail?.price);
            return (
                <>
                    {image && <img className="following-feed-image" src={image} alt="" loading="lazy" />}
                    <h2><Link to={`/workers/${item.id}`}>{title}</Link></h2>
                    {description && <p>{description}</p>}
                    {price && (
                        <div className="following-feed-meta"><Wallet size={15} />{price}{detail?.price_unit ? ` / ${detail.price_unit}` : ""}</div>
                    )}
                    <div className="following-feed-meta"><Users size={15} />Offered by {posterName || "a followed worker"}</div>
                </>
            );
        }

        case "daily_job": {
            const budget = formatEtb(detail?.budget_etb);
            const location = [detail?.city, detail?.region].filter(Boolean).join(", ") || item.location;
            return (
                <>
                    <h2><Link to={`/jobs/${item.id}`}>{title}</Link></h2>
                    {description && <p>{description}</p>}
                    {location && (
                        <div className="following-feed-meta"><MapPin size={15} />{location}</div>
                    )}
                    {budget && (
                        <div className="following-feed-meta"><Wallet size={15} />Budget {budget}</div>
                    )}
                    {detail?.deadline_date && (
                        <div className="following-feed-meta"><CalendarClock size={15} />Apply by {new Date(detail.deadline_date).toLocaleDateString()}</div>
                    )}
                </>
            );
        }

        case "organization_job": {
            const orgName = detail?.organization_name || posterName;
            return (
                <>
                    <h2><Link to={`/job-opportunities/${item.id}`}>{title}</Link></h2>
                    {orgName && (
                        <div className="following-feed-meta"><Building2 size={15} />{orgName}</div>
                    )}
                    {description && <p>{description}</p>}
                    {detail?.application_deadline && (
                        <div className="following-feed-meta"><CalendarClock size={15} />Apply by {new Date(detail.application_deadline).toLocaleDateString()}</div>
                    )}
                </>
            );
        }

        case "portfolio_project": {
            return (
                <>
                    {image && <img className="following-feed-image" src={image} alt="" loading="lazy" />}
                    <h2>{title}</h2>
                    {description && <p>{description}</p>}
                    <span className={`following-feed-chip status-${String(detail?.status || item.status || "planning").toLowerCase()}`}>
                        <FolderKanban size={13} />{String(detail?.status || item.status || "Planning").replace("_", " ")}
                    </span>
                    {(detail?.location || item.location) && (
                        <div className="following-feed-meta"><MapPin size={15} />{detail?.location || item.location}</div>
                    )}
                </>
            );
        }

        case "portfolio_update": {
            return (
                <>
                    <h2>Portfolio progress update</h2>
                    {(item.description || detail?.body) && <p>{item.description || detail.body}</p>}
                    <span className={`following-feed-chip status-${String(detail?.status_after || "in_progress").toLowerCase()}`}>
                        <Clock size={13} />{String(detail?.status_after || "In progress").replace("_", " ")}
                    </span>
                    {detail?.progress_percent != null && (
                        <div className="following-feed-meta progress">
                            <span className="following-feed-progress-track">
                                <span className="following-feed-progress-fill" style={{ width: `${Math.min(100, Math.max(0, Number(detail.progress_percent)))}%` }} />
                            </span>
                            {Number(detail.progress_percent)}%
                        </div>
                    )}
                </>
            );
        }

        default: {
            return (
                <>
                    <h2>{title}</h2>
                    {description && <p>{description}</p>}
                </>
            );
        }
    }
}
