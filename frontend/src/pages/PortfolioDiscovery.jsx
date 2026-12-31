import { useCallback, useEffect, useMemo, useState } from "react";
import {
    Briefcase,
    MapPin,
    RefreshCw,
    Search,
    SlidersHorizontal,
    X,
} from "lucide-react";

import { supabase } from "../services/supabase";
import { isMigrationPendingError } from "../lib/migrationGate";
import MigrationPendingState from "../components/MigrationPendingState";
import PortfolioCard from "../components/PortfolioCard";
import "./PortfolioDiscovery.css";

const AVAILABILITY_OPTIONS = [
    ["", "Any availability"],
    ["available", "Available for new work"],
    ["busy", "Currently busy"],
    ["unavailable", "Not taking work"],
];

function normalize(value) {
    return String(value ?? "")
        .toLowerCase()
        .trim()
        .replace(/\s+/g, " ");
}

/**
 * PortfolioDiscovery — browse public professional portfolios.
 *
 * Fetches portfolio profiles with their associated user identity from Supabase.
 * For each profile one project is selected as the representative card cover
 * (first completed project, or first project). Filter panel supports profession,
 * location, skills keyword, min experience years, availability, and
 * recently-updated toggle. Filters are applied client-side.
 *
 * Loading state renders three placeholder skeleton cards. Migration-pending
 * state renders MigrationPendingState.
 *
 * Validating: Requirements 6.5
 */
export default function PortfolioDiscovery() {
    const [profiles, setProfiles] = useState([]);
    const [projects, setProjects] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [migrationPending, setMigrationPending] = useState(false);

    // Filter state
    const [professionFilter, setProfessionFilter] = useState("");
    const [locationFilter, setLocationFilter] = useState("");
    const [skillsFilter, setSkillsFilter] = useState("");
    const [minExperience, setMinExperience] = useState("");
    const [availabilityFilter, setAvailabilityFilter] = useState("");
    const [recentOnly, setRecentOnly] = useState(false);

    // Mobile filter panel
    const [filtersOpen, setFiltersOpen] = useState(false);

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        setMigrationPending(false);

        try {
            const { data: profileRows, error: profileError } = await supabase
                .from("portfolio_profiles")
                .select("*, profiles!inner(full_name, avatar_path)")
                .eq("visibility", "public")
                .order("updated_at", { ascending: false })
                .limit(200);

            if (profileError) throw profileError;

            const profileData = profileRows || [];
            setProfiles(profileData);

            if (profileData.length === 0) {
                setProjects([]);
                return;
            }

            const profileIds = profileData.map((p) => p.id).filter(Boolean);

            const { data: projectRows, error: projectError } = await supabase
                .from("portfolio_projects")
                .select(
                    "id, title, category, status, location, cover_image_path, progress_percent, visibility, created_at, published_at, updated_at, portfolio_profile_id"
                )
                .in("portfolio_profile_id", profileIds)
                .eq("visibility", "public")
                .order("updated_at", { ascending: false });

            if (projectError) throw projectError;

            setProjects(projectRows || []);
        } catch (loadError) {
            if (isMigrationPendingError(loadError)) {
                setMigrationPending(true);
            } else {
                setError(loadError?.message || "Unable to load professional portfolios.");
            }
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        load();
    }, [load]);

    // Build a map: profileId → best representative project
    const representativeProject = useMemo(() => {
        const byProfile = new Map();

        for (const project of projects) {
            const pid = project.portfolio_profile_id;
            if (!pid) continue;

            const existing = byProfile.get(pid);

            if (!existing) {
                byProfile.set(pid, project);
                continue;
            }

            // Prefer completed over other statuses
            if (project.status === "completed" && existing.status !== "completed") {
                byProfile.set(pid, project);
            }
        }

        return byProfile;
    }, [projects]);

    // Apply client-side filters
    const filtered = useMemo(() => {
        let result = profiles;

        const professionTerm = normalize(professionFilter);
        const locationTerm = normalize(locationFilter);

        const skillTerms = skillsFilter
            .split(",")
            .map((s) => normalize(s))
            .filter(Boolean);

        const minExp = minExperience === "" ? null : Number(minExperience);

        if (professionTerm) {
            result = result.filter((p) =>
                normalize(p.profession).includes(professionTerm) ||
                normalize(p.professional_title).includes(professionTerm)
            );
        }

        if (locationTerm) {
            result = result.filter((p) =>
                normalize(p.region).includes(locationTerm) ||
                normalize(p.city).includes(locationTerm) ||
                normalize(p.working_location).includes(locationTerm)
            );
        }

        if (skillTerms.length > 0) {
            result = result.filter((p) => {
                const skillsText = normalize(
                    Array.isArray(p.skills) ? p.skills.join(" ") : String(p.skills || "")
                );
                return skillTerms.every((term) => skillsText.includes(term));
            });
        }

        if (minExp !== null && !Number.isNaN(minExp)) {
            result = result.filter(
                (p) => Number(p.experience_years || 0) >= minExp
            );
        }

        if (availabilityFilter) {
            result = result.filter((p) => p.availability === availabilityFilter);
        }

        if (recentOnly) {
            const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
            const cutoff = new Date().valueOf() - ONE_WEEK_MS;
            result = result.filter(
                (p) => Date.parse(p.updated_at || p.created_at || 0) >= cutoff
            );
        }

        return result;
    }, [
        profiles,
        professionFilter,
        locationFilter,
        skillsFilter,
        minExperience,
        availabilityFilter,
        recentOnly,
    ]);

    const hasFilters =
        professionFilter !== "" ||
        locationFilter !== "" ||
        skillsFilter !== "" ||
        minExperience !== "" ||
        availabilityFilter !== "" ||
        recentOnly;

    function clearFilters() {
        setProfessionFilter("");
        setLocationFilter("");
        setSkillsFilter("");
        setMinExperience("");
        setAvailabilityFilter("");
        setRecentOnly(false);
    }

    if (migrationPending) {
        return (
            <main className="portfolio-discovery-page">
                <MigrationPendingState context="Professional Portfolios" />
            </main>
        );
    }

    return (
        <main className="portfolio-discovery-page">
            {/* Page heading */}
            <section className="portfolio-discovery-heading">
                <span>PROFESSIONAL PORTFOLIOS</span>
                <h1>Browse skilled professionals</h1>
                <p>Explore portfolios showcasing completed and ongoing professional work.</p>
            </section>

            {/* Mobile filter toggle */}
            <button
                type="button"
                className="portfolio-discovery-filter-toggle"
                onClick={() => setFiltersOpen((v) => !v)}
            >
                <SlidersHorizontal size={16} />
                {filtersOpen ? "Hide filters" : "Show filters"}
            </button>

            <div className="portfolio-discovery-layout">
                {/* Filter panel */}
                <aside
                    className={`portfolio-discovery-filters ${filtersOpen ? "open" : ""}`}
                    aria-label="Portfolio filters"
                >
                    <div className="portfolio-discovery-filter-header">
                        <SlidersHorizontal size={15} />
                        <strong>Filters</strong>
                        {hasFilters && (
                            <button type="button" onClick={clearFilters}>
                                <X size={14} /> Clear
                            </button>
                        )}
                    </div>

                    <label>
                        Profession
                        <div className="portfolio-discovery-input-wrap">
                            <Briefcase size={15} />
                            <input
                                type="text"
                                value={professionFilter}
                                onChange={(event) => setProfessionFilter(event.target.value)}
                                placeholder="Painter, electrician…"
                            />
                        </div>
                    </label>

                    <label>
                        Location
                        <div className="portfolio-discovery-input-wrap">
                            <MapPin size={15} />
                            <input
                                type="text"
                                value={locationFilter}
                                onChange={(event) => setLocationFilter(event.target.value)}
                                placeholder="City or region"
                            />
                        </div>
                    </label>

                    <label>
                        Skills (comma-separated)
                        <input
                            type="text"
                            value={skillsFilter}
                            onChange={(event) => setSkillsFilter(event.target.value)}
                            placeholder="Painting, tiling…"
                        />
                    </label>

                    <label>
                        Min. experience (years)
                        <input
                            type="number"
                            min="0"
                            step="1"
                            value={minExperience}
                            onChange={(event) => setMinExperience(event.target.value)}
                            placeholder="3"
                        />
                    </label>

                    <label>
                        Availability
                        <select
                            value={availabilityFilter}
                            onChange={(event) => setAvailabilityFilter(event.target.value)}
                        >
                            {AVAILABILITY_OPTIONS.map(([value, label]) => (
                                <option key={value} value={value}>{label}</option>
                            ))}
                        </select>
                    </label>

                    <label className="portfolio-discovery-toggle-label">
                        <input
                            type="checkbox"
                            checked={recentOnly}
                            onChange={(event) => setRecentOnly(event.target.checked)}
                        />
                        Updated in last 7 days
                    </label>
                </aside>

                {/* Results */}
                <div className="portfolio-discovery-results">
                    <div className="portfolio-discovery-results-header">
                        <span>
                            {loading ? "Loading…" : `${filtered.length} portfolio${filtered.length === 1 ? "" : "s"}`}
                        </span>
                        <button type="button" onClick={load} disabled={loading}>
                            <RefreshCw size={14} />
                            Refresh
                        </button>
                    </div>

                    {error && (
                        <div className="portfolio-discovery-error">
                            {error}
                            <button type="button" onClick={load}>Try again</button>
                        </div>
                    )}

                    {loading ? (
                        <div className="portfolio-discovery-grid">
                            {[1, 2, 3].map((n) => (
                                <div className="portfolio-discovery-skeleton" key={n}>
                                    <div className="skeleton-cover" />
                                    <div className="skeleton-body">
                                        <div className="skeleton-line wide" />
                                        <div className="skeleton-line" />
                                        <div className="skeleton-line short" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : filtered.length === 0 ? (
                        <div className="portfolio-discovery-empty">
                            <Search size={36} />
                            <h2>No portfolios found</h2>
                            <p>Try adjusting your filters or check back later.</p>
                            {hasFilters && (
                                <button type="button" onClick={clearFilters}>
                                    Clear filters
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="portfolio-discovery-grid">
                            {filtered.map((portfolioProfile) => {
                                const userRow = portfolioProfile.profiles || null;
                                const repProject = representativeProject.get(portfolioProfile.id);

                                if (!repProject) return null;

                                return (
                                    <PortfolioCard
                                        key={portfolioProfile.id}
                                        project={repProject}
                                        worker={{
                                            userId: portfolioProfile.user_id,
                                            name: userRow?.full_name || "Professional worker",
                                            avatarPath: userRow?.avatar_path,
                                            profession: portfolioProfile.profession,
                                            city: portfolioProfile.city,
                                            region: portfolioProfile.region,
                                        }}
                                    />
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </main>
    );
}
