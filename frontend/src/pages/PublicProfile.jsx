import { useEffect, useState, useMemo } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
    MapPin,
    ShieldCheck,
    Package,
    BriefcaseBusiness,
    Users,
    Eye,
    MessageCircle,
    Share2,
    Loader2,
    AlertCircle,
    Star,
    Building2,
} from "lucide-react";

import { supabase } from "../services/supabase";
import useAuth from "../hooks/useAuth";
import useFollow from "../hooks/useFollow";
import useViewTracking from "../hooks/useViewTracking";
import { filterPublicProfilePayload, filterPortfolioAccess } from "../lib/social/privacyPayload";
import FollowButton from "../components/FollowButton";
import ProfileAvatar from "../components/ProfileAvatar";
import ProductCard from "../components/ProductCard";
import WorkerCard from "../components/WorkerCard";
import JobCard from "../components/JobCard";
import OrganizationJobCard from "../components/OrganizationJobCard";
import PortfolioCard from "../components/PortfolioCard";
import "./PublicProfile.css";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function shortId(id) {
    return id ? String(id).slice(0, 8) : "unknown";
}

// ---------------------------------------------------------------------------
// PublicProfile
// ---------------------------------------------------------------------------

export default function PublicProfile() {
    const { userId } = useParams();
    const navigate = useNavigate();
    const { user } = useAuth();

    // Track this profile view
    useViewTracking("profile", userId);

    // -----------------------------------------------------------------------
    // Profile state
    // -----------------------------------------------------------------------
    const [profile, setProfile] = useState(null);
    const [portfolioProfile, setPortfolioProfile] = useState(null);
    const [profileLoading, setProfileLoading] = useState(true);
    const [profileError, setProfileError] = useState(null);

    // -----------------------------------------------------------------------
    // Follow state (real via useFollow)
    // -----------------------------------------------------------------------
    const { following: viewerFollows } = useFollow(userId);

    // -----------------------------------------------------------------------
    // Follower / following counts
    // -----------------------------------------------------------------------
    const [followerCount, setFollowerCount] = useState(null);
    const [followingCount, setFollowingCount] = useState(null);
    const [countsMigrationPending, setCountsMigrationPending] = useState(false);

    // -----------------------------------------------------------------------
    // Tab content
    // -----------------------------------------------------------------------
    const [tab, setTab] = useState("overview");

    const [products, setProducts] = useState([]);
    const [services, setServices] = useState([]);
    const [dailyJobs, setDailyJobs] = useState([]);
    const [portfolioProjects, setPortfolioProjects] = useState([]);
    const [orgJobs, setOrgJobs] = useState([]);

    const [contentMigrationPending, setContentMigrationPending] = useState({});

    // -----------------------------------------------------------------------
    // Load profile
    // -----------------------------------------------------------------------
    useEffect(() => {
        if (!userId) return;

        let active = true;
        setProfileLoading(true);
        setProfileError(null);

        async function loadProfile() {
            try {
                // Try the public_profiles view first; fall back to profiles table.
                let profileData = null;

                const viewResult = await supabase
                    .from("public_profiles")
                    .select("*")
                    .eq("id", userId)
                    .single();

                if (!viewResult.error && viewResult.data) {
                    profileData = viewResult.data;
                } else {
                    // Fallback: profiles table
                    const tableResult = await supabase
                        .from("profiles")
                        .select(
                            "id,full_name,username,avatar_path,bio,region,city,is_verified"
                        )
                        .eq("id", userId)
                        .single();

                    if (tableResult.error) throw tableResult.error;
                    profileData = tableResult.data;
                }

                if (!active) return;

                // Apply privacy filter before rendering
                const filtered = filterPublicProfilePayload(profileData);
                setProfile(filtered);

                // Load portfolio_profiles separately
                const portResult = await supabase
                    .from("portfolio_profiles")
                    .select(
                        "id,display_name,profession,visibility,phone_visibility"
                    )
                    .eq("user_id", userId)
                    .maybeSingle();

                if (!active) return;
                if (!portResult.error && portResult.data) {
                    setPortfolioProfile(portResult.data);
                }
            } catch (err) {
                if (active) {
                    setProfileError(err.message || "Could not load profile.");
                }
            } finally {
                if (active) {
                    setProfileLoading(false);
                }
            }
        }

        loadProfile();
        return () => {
            active = false;
        };
    }, [userId]);

    // -----------------------------------------------------------------------
    // Load follower / following counts
    // -----------------------------------------------------------------------
    useEffect(() => {
        if (!userId) return;
        let active = true;

        async function loadCounts() {
            try {
                const [followerResult, followingResult] = await Promise.all([
                    supabase
                        .from("follows")
                        .select("*", { count: "exact", head: true })
                        .eq("followed_id", userId),
                    supabase
                        .from("follows")
                        .select("*", { count: "exact", head: true })
                        .eq("follower_id", userId),
                ]);

                if (!active) return;

                // 42P01 = relation does not exist (migration pending)
                const missingTable =
                    followerResult.error?.code === "42P01" ||
                    followingResult.error?.code === "42P01";

                if (missingTable) {
                    setCountsMigrationPending(true);
                    setFollowerCount(0);
                    setFollowingCount(0);
                } else {
                    setFollowerCount(followerResult.count ?? 0);
                    setFollowingCount(followingResult.count ?? 0);
                }
            } catch {
                if (active) {
                    setCountsMigrationPending(true);
                    setFollowerCount(0);
                    setFollowingCount(0);
                }
            }
        }

        loadCounts();
        return () => {
            active = false;
        };
    }, [userId]);

    // -----------------------------------------------------------------------
    // Load tab content
    // -----------------------------------------------------------------------
    useEffect(() => {
        if (!userId) return;
        let active = true;

        async function loadContent() {
            // Products
            const prodResult = await supabase
                .from("products_feed")
                .select("*")
                .eq("seller_id", userId);

            if (active) {
                if (prodResult.error?.code === "42P01") {
                    setContentMigrationPending((prev) => ({
                        ...prev,
                        products: true,
                    }));
                } else {
                    setProducts(prodResult.data || []);
                }
            }

            // Services
            const svcResult = await supabase
                .from("worker_services_feed")
                .select("*")
                .eq("user_id", userId);

            if (active) {
                if (svcResult.error?.code === "42P01") {
                    setContentMigrationPending((prev) => ({
                        ...prev,
                        services: true,
                    }));
                } else {
                    setServices(svcResult.data || []);
                }
            }

            // Daily jobs
            const jobResult = await supabase
                .from("jobs")
                .select("*")
                .eq("poster_id", userId)
                .eq("moderation_status", "approved");

            if (active) {
                if (jobResult.error?.code === "42P01") {
                    setContentMigrationPending((prev) => ({
                        ...prev,
                        dailyJobs: true,
                    }));
                } else {
                    setDailyJobs(jobResult.data || []);
                }
            }

            // Organization jobs
            const orgResult = await supabase
                .from("job_posts")
                .select("*")
                .eq("publisher_id", userId)
                .eq("status", "approved");

            if (active) {
                if (orgResult.error?.code === "42P01") {
                    setContentMigrationPending((prev) => ({
                        ...prev,
                        orgJobs: true,
                    }));
                } else {
                    setOrgJobs(orgResult.data || []);
                }
            }
        }

        loadContent();
        return () => {
            active = false;
        };
    }, [userId]);

    // -----------------------------------------------------------------------
    // Load portfolio projects (requires portfolio_profile id)
    // -----------------------------------------------------------------------
    useEffect(() => {
        if (!portfolioProfile?.id) return;
        let active = true;

        async function loadPortfolioProjects() {
            const { data, error } = await supabase
                .from("portfolio_projects")
                .select("*")
                .eq("portfolio_profile_id", portfolioProfile.id)
                .eq("visibility", "public");

            if (!active) return;

            if (error?.code === "42P01") {
                setContentMigrationPending((prev) => ({
                    ...prev,
                    portfolio: true,
                }));
            } else {
                setPortfolioProjects(data || []);
            }
        }

        loadPortfolioProjects();
        return () => {
            active = false;
        };
    }, [portfolioProfile?.id]);

    // -----------------------------------------------------------------------
    // Portfolio visibility gate
    // -----------------------------------------------------------------------
    const isOwner = user?.id === userId;

    const portfolioAccess = useMemo(() => {
        if (!portfolioProfile) return { canViewProfile: false, canViewProject: false };
        return filterPortfolioAccess({
            portfolioVisibility: portfolioProfile.visibility || "public",
            projectVisibility: "public",
            viewerFollowsAuthor: viewerFollows,
            isOwner,
        });
    }, [portfolioProfile, viewerFollows, isOwner]);

    // -----------------------------------------------------------------------
    // Build visible tabs (relevance-filtered)
    // -----------------------------------------------------------------------
    const tabs = useMemo(() => {
        const list = [{ id: "overview", label: "Overview" }];

        if (products.length > 0 || contentMigrationPending.products) {
            list.push({ id: "products", label: "Products" });
        }
        if (services.length > 0 || contentMigrationPending.services) {
            list.push({ id: "services", label: "Services" });
        }
        if (dailyJobs.length > 0 || contentMigrationPending.dailyJobs) {
            list.push({ id: "dailyjobs", label: "Daily Jobs" });
        }
        if (
            portfolioAccess.canViewProfile &&
            (portfolioProjects.length > 0 || contentMigrationPending.portfolio)
        ) {
            list.push({ id: "portfolio", label: "Portfolio" });
        }
        if (orgJobs.length > 0 || contentMigrationPending.orgJobs) {
            list.push({ id: "orgjobs", label: "Org Jobs" });
        }
        // Reviews placeholder always shown
        list.push({ id: "reviews", label: "Reviews" });

        return list;
    }, [
        products,
        services,
        dailyJobs,
        portfolioProjects,
        orgJobs,
        portfolioAccess,
        contentMigrationPending,
    ]);

    // Keep active tab valid when tabs change
    useEffect(() => {
        if (!tabs.find((t) => t.id === tab)) {
            setTab("overview");
        }
    }, [tabs, tab]);

    // -----------------------------------------------------------------------
    // Share handler
    // -----------------------------------------------------------------------
    function handleShare() {
        const url = window.location.href;
        if (navigator.share) {
            navigator
                .share({ title: profile?.full_name || "Profile", url })
                .catch(() => {});
        } else if (navigator.clipboard) {
            navigator.clipboard.writeText(url);
        }
    }

    // -----------------------------------------------------------------------
    // Message handler — navigate to /messages with state
    // -----------------------------------------------------------------------
    function handleMessage() {
        navigate("/messages", { state: { otherUserId: userId } });
    }

    // -----------------------------------------------------------------------
    // Loading / error states
    // -----------------------------------------------------------------------
    if (profileLoading) {
        return (
            <main className="public-profile-page">
                <div className="public-profile-state">
                    <Loader2 size={32} className="spin" />
                    <p>Loading profile…</p>
                </div>
            </main>
        );
    }

    if (profileError || !profile) {
        return (
            <main className="public-profile-page">
                <div className="public-profile-state">
                    <AlertCircle size={32} />
                    <h2>Profile not found</h2>
                    <p>{profileError || "This profile does not exist or is private."}</p>
                    <Link to="/">Go home</Link>
                </div>
            </main>
        );
    }

    // -----------------------------------------------------------------------
    // Derived display values
    // -----------------------------------------------------------------------
    const displayName = profile.full_name || "Unknown user";
    const username =
        profile.username
            ? `@${profile.username}`
            : `@${shortId(userId)}`;
    const profession =
        portfolioProfile?.profession || portfolioProfile?.display_name || null;
    const bio = profile.bio || null;
    const location = [profile.city, profile.region]
        .filter(Boolean)
        .join(", ");

    const followerDisplay =
        followerCount !== null ? followerCount.toLocaleString() : "—";
    const followingDisplay =
        followingCount !== null ? followingCount.toLocaleString() : "—";

    // -----------------------------------------------------------------------
    // Render
    // -----------------------------------------------------------------------
    return (
        <main className="public-profile-page">
            {/* Cover decoration */}
            <div className="public-profile-cover" aria-hidden="true">
                <span />
                <span />
            </div>

            {/* Profile card */}
            <section className="public-profile-card">
                <ProfileAvatar
                    name={displayName}
                    avatarPath={profile.avatar_path}
                    className="public-profile-avatar-large"
                />

                <div className="public-profile-main">
                    <div className="public-profile-name">
                        <h1>{displayName}</h1>
                        {profile.is_verified && (
                            <ShieldCheck
                                size={18}
                                aria-label="Verified account"
                            />
                        )}
                    </div>

                    <p className="public-profile-username">{username}</p>

                    {profession && (
                        <p className="public-profile-profession">{profession}</p>
                    )}

                    {bio && (
                        <p className="public-profile-bio">{bio}</p>
                    )}

                    {location && (
                        <p className="public-profile-location">
                            <MapPin size={15} />
                            {location}
                        </p>
                    )}

                    <div className="public-profile-cta-row">
                        <FollowButton followedId={userId} />

                        {!isOwner && (
                            <div className="public-profile-actions">
                                <button
                                    type="button"
                                    onClick={handleMessage}
                                >
                                    <MessageCircle size={16} /> Message
                                </button>
                                <button type="button" onClick={handleShare}>
                                    <Share2 size={16} /> Share
                                </button>
                            </div>
                        )}

                        {isOwner && (
                            <div className="public-profile-actions">
                                <button type="button" onClick={handleShare}>
                                    <Share2 size={16} /> Share
                                </button>
                                <Link to="/profile">Edit profile</Link>
                            </div>
                        )}
                    </div>
                </div>
            </section>

            {/* Stats bar */}
            <section className="public-profile-stats" aria-label="Profile statistics">
                <div>
                    <Package size={18} />
                    <strong>{products.length}</strong>
                    <span>Products</span>
                </div>
                <div>
                    <BriefcaseBusiness size={18} />
                    <strong>{services.length}</strong>
                    <span>Services</span>
                </div>
                <div>
                    <Users size={18} />
                    <strong>{followerDisplay}</strong>
                    <span>
                        Followers
                        {countsMigrationPending && (
                            <small className="migration-note"> (pending migration)</small>
                        )}
                    </span>
                </div>
                <div>
                    <Eye size={18} />
                    <strong>{followingDisplay}</strong>
                    <span>Following</span>
                </div>
            </section>

            {/* Tabs */}
            <nav className="public-profile-tabs" aria-label="Profile sections">
                {tabs.map(({ id, label }) => (
                    <button
                        type="button"
                        key={id}
                        className={tab === id ? "active" : ""}
                        onClick={() => setTab(id)}
                    >
                        {label}
                    </button>
                ))}
            </nav>

            {/* Overview */}
            {tab === "overview" && (
                <section className="public-profile-tab-content">
                    <div className="public-profile-overview-grid">
                        <OverviewCard
                            icon={<Package size={22} />}
                            label="Products listed"
                            value={products.length}
                            pending={contentMigrationPending.products}
                        />
                        <OverviewCard
                            icon={<BriefcaseBusiness size={22} />}
                            label="Services offered"
                            value={services.length}
                            pending={contentMigrationPending.services}
                        />
                        <OverviewCard
                            icon={<Users size={22} />}
                            label="Followers"
                            value={followerCount ?? 0}
                            pending={countsMigrationPending}
                        />
                        <OverviewCard
                            icon={<Star size={22} />}
                            label="Portfolio projects"
                            value={portfolioProjects.length}
                            pending={contentMigrationPending.portfolio}
                        />
                        <OverviewCard
                            icon={<Building2 size={22} />}
                            label="Org job posts"
                            value={orgJobs.length}
                            pending={contentMigrationPending.orgJobs}
                        />
                    </div>
                </section>
            )}

            {/* Products */}
            {tab === "products" && (
                <TabSection
                    items={products}
                    migrationPending={contentMigrationPending.products}
                    emptyMessage="No products listed yet."
                    renderItem={(item) => (
                        <ProductCard key={item.id} product={item} />
                    )}
                    context="Products"
                />
            )}

            {/* Services */}
            {tab === "services" && (
                <TabSection
                    items={services}
                    migrationPending={contentMigrationPending.services}
                    emptyMessage="No services listed yet."
                    renderItem={(item) => (
                        <WorkerCard key={item.id} worker={item} />
                    )}
                    context="Services"
                />
            )}

            {/* Daily Jobs */}
            {tab === "dailyjobs" && (
                <TabSection
                    items={dailyJobs}
                    migrationPending={contentMigrationPending.dailyJobs}
                    emptyMessage="No daily jobs posted yet."
                    renderItem={(item) => (
                        <JobCard key={item.id} job={item} />
                    )}
                    context="Daily Jobs"
                />
            )}

            {/* Portfolio */}
            {tab === "portfolio" && (
                <TabSection
                    items={portfolioProjects}
                    migrationPending={contentMigrationPending.portfolio}
                    emptyMessage="No public portfolio projects yet."
                    renderItem={(item) => (
                        <PortfolioCard
                            key={item.id}
                            project={item}
                            worker={{
                                userId,
                                name: displayName,
                                avatarPath: profile.avatar_path,
                                profession,
                            }}
                        />
                    )}
                    context="Portfolio"
                    gridClass="public-profile-grid-cards"
                />
            )}

            {/* Org Jobs */}
            {tab === "orgjobs" && (
                <TabSection
                    items={orgJobs}
                    migrationPending={contentMigrationPending.orgJobs}
                    emptyMessage="No organization job posts yet."
                    renderItem={(item) => (
                        <OrganizationJobCard key={item.id} job={item} />
                    )}
                    context="Organization Jobs"
                />
            )}

            {/* Reviews */}
            {tab === "reviews" && (
                <section className="public-profile-tab-content">
                    <div className="public-profile-state">
                        <Star size={28} />
                        <p>No reviews yet.</p>
                        <small>Review functionality is coming soon.</small>
                    </div>
                </section>
            )}
        </main>
    );
}

// ---------------------------------------------------------------------------
// Overview card
// ---------------------------------------------------------------------------

function OverviewCard({ icon, label, value, pending }) {
    return (
        <div className="public-overview-card">
            <span className="public-overview-icon">{icon}</span>
            <strong className="public-overview-value">
                {pending ? "—" : Number(value).toLocaleString()}
            </strong>
            <span className="public-overview-label">
                {label}
                {pending && (
                    <small className="migration-note"> (migration pending)</small>
                )}
            </span>
        </div>
    );
}

// ---------------------------------------------------------------------------
// Generic tab section
// ---------------------------------------------------------------------------

function TabSection({
    items,
    migrationPending,
    emptyMessage,
    renderItem,
    context,
    gridClass = "public-profile-grid",
}) {
    if (migrationPending) {
        return (
            <section className="public-profile-tab-content">
                <div className="public-profile-state">
                    <AlertCircle size={28} />
                    <p>{context} will be available after database migration.</p>
                </div>
            </section>
        );
    }

    if (!items || items.length === 0) {
        return (
            <section className="public-profile-tab-content">
                <div className="public-profile-state">
                    <p>{emptyMessage}</p>
                </div>
            </section>
        );
    }

    return (
        <section className={`public-profile-tab-content ${gridClass}`}>
            {items.map(renderItem)}
        </section>
    );
}
