import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    ArrowRight, BriefcaseBusiness, Building2, CalendarDays,
    ChevronLeft, ChevronRight, Clock, Search, ShieldAlert,
    ShoppingBag, Sparkles, Store, Users, X,
    FolderKanban, Bell, TrendingUp,
} from "lucide-react";

import { supabase } from "../services/supabase";
import { apiGet } from "../services/api";
import { useAuth } from "../context/AuthContext";
import ProductStackCarousel from "../components/ProductStackCarousel";
import WorkerCard from "../components/WorkerCard";
import JobCard from "../components/JobCard";
import { WorkerServiceCarousel } from "../components/WorkerWorkCarousel";
import OrganizationJobCard from "../components/OrganizationJobCard";
import PortfolioCard from "../components/PortfolioCard";
import UnifiedSearch from "../components/UnifiedSearch";
import "./Home.css";

const LIMITS = {
    products: 200,
    workers: 30,
    jobs: 30,
    organizations: 30,
    section: 3,
    activity: 12,
    portfolios: 6,
    feed: 6,
    trending: 8,
};

const EMPTY = {
    products: [],
    workers: [],
    jobs: [],
    organizations: [],
};

const REFRESH = 30000;

const dateText = value => {
    if (!value) return "Recently posted";
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? "Recently posted"
        : date.toLocaleDateString();
};

function matches(item, query) {
    if (!query) return true;
    return Object.values(item || {})
        .filter(
            value =>
                typeof value === "string" ||
                typeof value === "number" ||
                Array.isArray(value)
        )
        .flat()
        .join(" ")
        .toLowerCase()
        .includes(query);
}

function groupBy(items, getKey, prefix, type) {
    const groups = new Map();
    items.forEach(item => {
        const identity = getKey(item);
        const key = identity
            ? `${prefix}-${identity}`
            : `${prefix}-${item.id}`;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(item);
    });
    return [...groups.entries()]
        .map(([id, data]) => {
            const sorted = data.sort(
                (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0)
            );
            return { id, type, createdAt: sorted[0]?.created_at, data: sorted };
        })
        .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
}

export default function Home() {
    const { user } = useAuth();

    const [feed, setFeed] = useState(EMPTY);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [suspension, setSuspension] = useState(null);
    const [checkingAccount, setCheckingAccount] = useState(true);
    const [memberCount, setMemberCount] = useState(null);

    // Additional sections state
    const [portfolios, setPortfolios] = useState([]);
    const [portfolioError, setPortfolioError] = useState(false);
    const [followingFeed, setFollowingFeed] = useState([]);
    const [feedError, setFeedError] = useState(false);
    const [alertCount, setAlertCount] = useState(null);
    const [trending, setTrending] = useState([]);
    const [trendingError, setTrendingError] = useState(false);

    // Check whether the current account is suspended.
    useEffect(() => {
        let active = true;
        async function checkAccount() {
            if (!user?.id) {
                setSuspension(null);
                setCheckingAccount(false);
                return;
            }
            setCheckingAccount(true);
            const { data, error: accountError } = await supabase
                .from("profiles")
                .select("is_banned, suspension_reason, suspension_message, suspended_at, suspended_until")
                .eq("id", user.id)
                .single();
            if (!active) return;
            if (accountError) console.error("Account check:", accountError);
            setSuspension(data?.is_banned ? data : null);
            setCheckingAccount(false);
        }
        checkAccount();
        return () => { active = false; };
    }, [user?.id]);

    // Load core marketplace data.
    useEffect(() => {
        let active = true;
        async function loadMarketplace() {
            if (checkingAccount || suspension) {
                setLoading(false);
                return;
            }
            try {
                const [
                    productsResult,
                    workersResult,
                    jobsResult,
                    organizationsResult,
                    membersResult,
                ] = await Promise.all([
                    supabase.from("products_feed").select("*").order("created_at", { ascending: false }).limit(LIMITS.products),
                    supabase.from("worker_services_feed").select("*").order("created_at", { ascending: false }).limit(LIMITS.workers),
                    supabase.from("daily_jobs_feed").select("*").order("created_at", { ascending: false }).limit(LIMITS.jobs),
                    supabase.from("job_posts").select("*").eq("status", "approved").order("created_at", { ascending: false }).limit(LIMITS.organizations),
                    supabase.from("profiles").select("id", { count: "exact", head: true }),
                ]);

                if (productsResult.error) throw productsResult.error;
                if (workersResult.error) throw workersResult.error;
                if (jobsResult.error) throw jobsResult.error;
                if (organizationsResult.error) throw organizationsResult.error;
                if (!active) return;

                const products = groupBy(
                    productsResult.data || [],
                    item => item.seller_id,
                    "seller",
                    "product-group"
                ).map(group => ({
                    ...group,
                    data: { products: group.data, productCount: group.data.length },
                }));

                const workers = groupBy(
                    workersResult.data || [],
                    item => item.worker_profile_id || item.owner_id || item.user_id,
                    "worker",
                    "worker-group"
                ).map(group => ({ ...group, data: { workers: group.data } }));

                const jobs = (jobsResult.data || []).map(job => ({
                    id: `job-${job.id}`,
                    type: "job",
                    createdAt: job.created_at,
                    data: job,
                }));

                const organizations = (organizationsResult.data || []).map(job => ({
                    id: `organization-${job.id}`,
                    type: "organization",
                    createdAt: job.created_at,
                    data: job,
                }));

                setFeed({ products, workers, jobs, organizations });
                setMemberCount(membersResult.count ?? null);
                setError("");
            } catch (err) {
                console.error("Marketplace loading:", err);
                if (active) setError(err.message || "Unable to load marketplace posts.");
            } finally {
                if (active) setLoading(false);
            }
        }

        loadMarketplace();
        const timer = window.setInterval(loadMarketplace, REFRESH);
        return () => { active = false; window.clearInterval(timer); };
    }, [user?.id, checkingAccount, suspension]);

    // Load portfolio profiles (migration-pending: skip on error).
    useEffect(() => {
        let active = true;
        async function loadPortfolios() {
            try {
                const { data, error: pErr } = await supabase
                    .from("portfolio_profiles")
                    .select("*, portfolio_projects!inner(id, title, cover_image_path, status)")
                    .eq("visibility", "public")
                    .limit(LIMITS.portfolios);
                if (pErr) throw pErr;
                if (active) setPortfolios(data || []);
            } catch {
                if (active) setPortfolioError(true);
            }
        }
        if (!checkingAccount && !suspension) loadPortfolios();
        return () => { active = false; };
    }, [checkingAccount, suspension]);

    // Load following feed (authenticated only).
    useEffect(() => {
        let active = true;
        async function loadFollowing() {
            if (!user?.id) return;
            try {
                const data = await apiGet(`/feed/following?limit=${LIMITS.feed}`);
                if (active) setFollowingFeed(Array.isArray(data?.items) ? data.items : (Array.isArray(data) ? data : []));
            } catch {
                if (active) setFeedError(true);
            }
        }
        if (!checkingAccount && !suspension) loadFollowing();
        return () => { active = false; };
    }, [user?.id, checkingAccount, suspension]);

    // Load active alert count (authenticated only).
    useEffect(() => {
        let active = true;
        async function loadAlerts() {
            if (!user?.id) return;
            try {
                const { count } = await supabase
                    .from("job_alerts")
                    .select("id", { count: "exact", head: true })
                    .eq("user_id", user.id)
                    .eq("is_active", true);
                if (active) setAlertCount(count ?? 0);
            } catch {
                // Skip silently.
            }
        }
        if (!checkingAccount && !suspension) loadAlerts();
        return () => { active = false; };
    }, [user?.id, checkingAccount, suspension]);

    // Load trending (migration-pending: skip gracefully).
    useEffect(() => {
        let active = true;
        async function loadTrending() {
            try {
                const { data, error: tErr } = await supabase
                    .from("view_counts")
                    .select("item_type, item_id, total_views")
                    .order("total_views", { ascending: false })
                    .limit(LIMITS.trending);
                if (tErr) throw tErr;
                if (active) setTrending(data || []);
            } catch {
                if (active) setTrendingError(true);
            }
        }
        if (!checkingAccount && !suspension) loadTrending();
        return () => { active = false; };
    }, [checkingAccount, suspension]);

    // Filter helpers — no search state here, UnifiedSearch handles navigation-based search.
    const filteredProducts = useMemo(() => feed.products, [feed.products]);
    const filteredWorkers = useMemo(() => feed.workers, [feed.workers]);
    const filteredJobs = useMemo(() => feed.jobs, [feed.jobs]);
    const filteredOrganizations = useMemo(() => feed.organizations || [], [feed.organizations]);

    // Latest activity across all types.
    const latestActivity = useMemo(
        () => [
            ...feed.products.flatMap(group =>
                group.data.products.map(item => ({
                    id: `product-${item.id}`,
                    title: item.title || "Product listing",
                    type: "Product",
                    date: item.created_at,
                    location: [item.city, item.region].filter(Boolean).join(", "),
                    path: "/products",
                    icon: ShoppingBag,
                    original: item,
                }))
            ),
            ...feed.workers.flatMap(group =>
                group.data.workers.map(item => ({
                    id: `worker-${item.id}`,
                    title: item.title || item.category || "Worker service",
                    type: "Worker service",
                    date: item.created_at,
                    location: item.location || "",
                    path: "/workers",
                    icon: Users,
                    original: item,
                }))
            ),
            ...feed.jobs.map(item => ({
                id: item.id,
                title: item.data.title || "Daily work opportunity",
                type: "Daily work",
                date: item.createdAt,
                location: [item.data.city, item.data.region].filter(Boolean).join(", "),
                path: "/jobs",
                icon: BriefcaseBusiness,
                original: item.data,
            })),
        ]
            .sort((a, b) => new Date(b.date || 0) - new Date(a.date || 0))
            .slice(0, LIMITS.activity),
        [feed]
    );

    // Recommended workers: top 4 from worker feed by recency.
    const recommendedWorkers = useMemo(
        () => feed.workers.slice(0, 4),
        [feed.workers]
    );

    if (checkingAccount) {
        return (
            <main className="home-page">
                <div className="home-state">Checking account...</div>
            </main>
        );
    }

    if (suspension) {
        return (
            <main className="home-page">
                <section className="home-suspension">
                    <ShieldAlert size={42} />
                    <h1>Account suspended</h1>
                    <p>Your access to EthioMarket has been restricted.</p>
                    <p><strong>Reason:</strong> {suspension.suspension_reason || "Marketplace rule violation"}</p>
                    <p><strong>Message:</strong> {suspension.suspension_message || "Please contact administration."}</p>
                    <p><CalendarDays size={15} /> Suspended: {dateText(suspension.suspended_at)}</p>
                    <p><Clock size={15} /> Ends: {dateText(suspension.suspended_until)}</p>
                </section>
            </main>
        );
    }

    // Reusable section helper.
    const section = (title, subtitle, path, content, kicker) => (
        <section className="home-section">
            <div className="home-section-heading">
                <div>
                    <span className="home-section-kicker">{kicker}</span>
                    <h2>{title}</h2>
                    <p>{subtitle}</p>
                </div>
                <Link to={path} className="home-view-all">
                    View all <ArrowRight size={16} />
                </Link>
            </div>
            {content}
        </section>
    );

    return (
        <main className="home-page">

            {/* ---- UNIFIED SEARCH (compact) ---- */}
            <section className="home-search-section" aria-label="Search marketplace">
                <UnifiedSearch compact />
            </section>

            {/* ---- CATEGORY TILES ---- */}
            <section className="home-category-section" aria-label="Marketplace categories">
                <div className="home-category-grid">
                    <Link to="/products" className="home-category-card home-category-products">
                        <span className="home-category-icon"><ShoppingBag size={21} /></span>
                        <span>
                            <strong>Products</strong>
                            <small>Shop and sell local items</small>
                        </span>
                        <ArrowRight size={17} />
                    </Link>
                    <Link to="/workers" className="home-category-card home-category-workers">
                        <span className="home-category-icon"><Users size={21} /></span>
                        <span>
                            <strong>Worker Services</strong>
                            <small>Find skilled professionals</small>
                        </span>
                        <ArrowRight size={17} />
                    </Link>
                    <Link to="/jobs" className="home-category-card home-category-daily">
                        <span className="home-category-icon"><BriefcaseBusiness size={21} /></span>
                        <span>
                            <strong>Daily Jobs</strong>
                            <small>Short-term work nearby</small>
                        </span>
                        <ArrowRight size={17} />
                    </Link>
                    <Link to="/job-opportunities" className="home-category-card home-category-careers">
                        <span className="home-category-icon"><Building2 size={21} /></span>
                        <span>
                            <strong>Job Opportunities</strong>
                            <small>Explore formal vacancies</small>
                        </span>
                        <ArrowRight size={17} />
                    </Link>
                    <Link to="/portfolios" className="home-category-card home-category-portfolios">
                        <span className="home-category-icon"><FolderKanban size={21} /></span>
                        <span>
                            <strong>Portfolios</strong>
                            <small>Browse professional work</small>
                        </span>
                        <ArrowRight size={17} />
                    </Link>
                </div>
            </section>

            {error && <div className="home-error">{error}</div>}

            {loading ? (
                <div className="home-state">
                    <span className="home-loader" />
                    Loading marketplace...
                </div>
            ) : (
                <>
                    {/* ---- LATEST PRODUCTS ---- */}
                    {section(
                        "Latest Products",
                        "Discover recently listed products from local sellers.",
                        "/products",
                        filteredProducts.length ? (
                            <div className="home-discovery-grid">
                                {filteredProducts.slice(0, LIMITS.section).map(group => (
                                    <div className="home-discovery-card" key={group.id}>
                                        <ProductStackCarousel
                                            products={group.data.products}
                                            productCount={group.data.productCount}
                                        />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="home-empty">No products found.</div>
                        ),
                        "SHOP AND SELL"
                    )}

                    {/* ---- DAILY JOBS ---- */}
                    {section(
                        "Daily Jobs",
                        "Find temporary jobs and daily labor opportunities.",
                        "/jobs",
                        filteredJobs.length ? (
                            <div className="home-discovery-grid">
                                {filteredJobs.slice(0, LIMITS.section).map(job => (
                                    <div className="home-discovery-card" key={job.id}>
                                        <JobCard job={job.data} />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="home-empty">No daily jobs found.</div>
                        ),
                        "SHORT-TERM OPPORTUNITIES"
                    )}

                    {/* ---- WORKER SERVICES ---- */}
                    {section(
                        "Worker Services",
                        "Explore worker services and their work.",
                        "/workers",
                        filteredWorkers.length ? (
                            <div className="home-discovery-grid">
                                {filteredWorkers.slice(0, LIMITS.section).map(group => (
                                    <div className="home-discovery-card" key={group.id}>
                                        <WorkerServiceCarousel
                                            workers={group.data.workers}
                                            renderCard={(worker, preview) => (
                                                <WorkerCard worker={worker} preview={preview} />
                                            )}
                                        />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="home-empty">No workers found.</div>
                        ),
                        "FIND PROFESSIONALS"
                    )}

                    {/* ---- PROFESSIONAL PORTFOLIOS (migration-pending safe) ---- */}
                    {!portfolioError && portfolios.length > 0 && (
                        <section className="home-section">
                            <div className="home-section-heading">
                                <div>
                                    <span className="home-section-kicker">CREATIVE WORK</span>
                                    <h2>Professional Portfolios</h2>
                                    <p>Browse completed work from verified professionals.</p>
                                </div>
                                <Link to="/portfolios" className="home-view-all">
                                    View all <ArrowRight size={16} />
                                </Link>
                            </div>
                            <div className="home-discovery-grid">
                                {portfolios.slice(0, LIMITS.section).map(profile => {
                                    const projects = profile.portfolio_projects || [];
                                    return projects.slice(0, 1).map(project => (
                                        <div className="home-discovery-card" key={project.id}>
                                            <PortfolioCard
                                                project={project}
                                                worker={{
                                                    userId: profile.user_id,
                                                    name: profile.display_name || "Professional",
                                                    avatarPath: profile.avatar_path,
                                                    profession: profile.profession,
                                                }}
                                            />
                                        </div>
                                    ));
                                })}
                            </div>
                        </section>
                    )}

                    {/* ---- ORGANIZATION JOBS ---- */}
                    {section(
                        "Formal Job Opportunities",
                        "Approved vacancies from organizations and employers.",
                        "/job-opportunities",
                        filteredOrganizations.length ? (
                            <div className="home-discovery-grid">
                                {filteredOrganizations.slice(0, LIMITS.section).map(job => (
                                    <div className="home-discovery-card" key={job.id}>
                                        <OrganizationJobCard job={job.data} />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div className="home-empty">No formal opportunities found.</div>
                        ),
                        "BUILD YOUR FUTURE"
                    )}

                    {/* ---- FOLLOWING FEED (authenticated only) ---- */}
                    {user && !feedError && followingFeed.length > 0 && (
                        <section className="home-section">
                            <div className="home-section-heading">
                                <div>
                                    <span className="home-section-kicker">PEOPLE YOU FOLLOW</span>
                                    <h2>Following Feed</h2>
                                    <p>Latest posts from people you follow.</p>
                                </div>
                                <Link to="/following" className="home-view-all">
                                    View all <ArrowRight size={16} />
                                </Link>
                            </div>
                            <div className="home-activity-list">
                                {followingFeed.slice(0, LIMITS.feed).map((item, idx) => (
                                    <Link
                                        key={item.id || idx}
                                        to={item.path || "/following"}
                                        className="home-activity-item"
                                    >
                                        <span className="home-activity-icon">
                                            <Store size={19} />
                                        </span>
                                        <span className="home-activity-details">
                                            <strong>{item.title || item.content || "New post"}</strong>
                                            <small>{item.type || "Following"}{item.poster_name ? ` · ${item.poster_name}` : ""}</small>
                                        </span>
                                        <span className="home-activity-date">{dateText(item.created_at)}</span>
                                        <ArrowRight size={16} />
                                    </Link>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* ---- RECOMMENDED WORKERS (top 4) ---- */}
                    {recommendedWorkers.length > 0 && (
                        <section className="home-section">
                            <div className="home-section-heading">
                                <div>
                                    <span className="home-section-kicker">TOP PICKS</span>
                                    <h2>Recommended Workers</h2>
                                    <p>Skilled professionals you might need.</p>
                                </div>
                                <Link to="/workers" className="home-view-all">
                                    View all <ArrowRight size={16} />
                                </Link>
                            </div>
                            <div className="home-discovery-grid">
                                {recommendedWorkers.map(group => (
                                    <div className="home-discovery-card" key={group.id}>
                                        <WorkerServiceCarousel
                                            workers={group.data.workers}
                                            renderCard={(worker, preview) => (
                                                <WorkerCard worker={worker} preview={preview} />
                                            )}
                                        />
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* ---- PERSONALIZED ALERT SUMMARIES (authenticated) ---- */}
                    {user && alertCount !== null && (
                        <section className="home-section home-alert-summary">
                            <div className="home-alert-banner">
                                <span className="home-alert-icon"><Bell size={20} /></span>
                                <div>
                                    <strong>
                                        {alertCount > 0
                                            ? `You have ${alertCount} active job alert${alertCount !== 1 ? "s" : ""}`
                                            : "No active job alerts"}
                                    </strong>
                                    <p>
                                        {alertCount > 0
                                            ? "EthioMarket will notify you when matching jobs are posted."
                                            : "Set up job alerts to get notified of new matching opportunities."}
                                    </p>
                                </div>
                                <Link to="/job-alerts" className="home-alert-link">
                                    {alertCount > 0 ? "Manage alerts" : "Create alert"}
                                    <ArrowRight size={15} />
                                </Link>
                            </div>
                        </section>
                    )}

                    {/* ---- TRENDING (migration-pending: skipped when table absent) ---- */}
                    {!trendingError && trending.length > 0 && (
                        <section className="home-section">
                            <div className="home-section-heading">
                                <div>
                                    <span className="home-section-kicker">POPULAR NOW</span>
                                    <h2>Trending</h2>
                                    <p>Most-viewed content across the marketplace.</p>
                                </div>
                            </div>
                            <div className="home-trending-list">
                                {trending.map((row, idx) => (
                                    <div key={`${row.item_type}-${row.item_id}`} className="home-trending-item">
                                        <span className="home-trending-rank">{idx + 1}</span>
                                        <span className="home-trending-type">{row.item_type}</span>
                                        <span className="home-trending-views">
                                            <TrendingUp size={14} />
                                            {Number(row.total_views).toLocaleString()} views
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* ---- LATEST ACTIVITY ---- */}
                    <section className="home-section home-activity-section">
                        <div className="home-section-heading">
                            <div>
                                <span className="home-section-kicker">WHAT'S NEW</span>
                                <h2>Latest Activity</h2>
                                <p>Recent products, worker services and daily work posts.</p>
                            </div>
                        </div>
                        {latestActivity.length ? (
                            <div className="home-activity-list">
                                {latestActivity.map(item => {
                                    const Icon = item.icon;
                                    return (
                                        <Link to={item.path} className="home-activity-item" key={item.id}>
                                            <span className="home-activity-icon"><Icon size={19} /></span>
                                            <span className="home-activity-details">
                                                <strong>{item.title}</strong>
                                                <small>{item.type}{item.location ? ` · ${item.location}` : ""}</small>
                                            </span>
                                            <span className="home-activity-date">{dateText(item.date)}</span>
                                            <ArrowRight size={16} />
                                        </Link>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="home-empty">No recent activity found.</div>
                        )}
                    </section>
                </>
            )}
        </main>
    );
}
