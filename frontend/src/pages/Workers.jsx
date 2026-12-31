import {
    useEffect,
    useMemo,
    useState,
    useCallback,
} from "react";

import {
    Search,
    Users,
    RefreshCw,
    SlidersHorizontal,
    MapPin,
    X,
} from "lucide-react";

import { supabase } from "../services/supabase";

import WorkerCard from "../components/WorkerCard";
import "./Workers.css";

import {
    WorkerServiceCarousel,
} from "../components/WorkerWorkCarousel";

const normalize = (value) =>
    String(value ?? "")
        .toLowerCase()
        .trim()
        .replace(/\s+/g, " ");

const searchableValue = (value) => {
    if (Array.isArray(value)) {
        return value
            .map((item) => searchableValue(item))
            .join(" ");
    }

    if (typeof value === "object" && value !== null) {
        return Object.values(value)
            .map((item) => searchableValue(item))
            .join(" ");
    }

    return String(value ?? "");
};

const getExperienceNumber = (experience) => {
    const match = String(experience ?? "").match(/\d+(\.\d+)?/);

    return match ? Number(match[0]) : 0;
};

export default function Workers() {
    const [workers, setWorkers] = useState([]);

    const [search, setSearch] = useState("");
    const [category, setCategory] = useState("");
    const [location, setLocation] = useState("");
    const [sort, setSort] = useState("rating");

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Number of worker groups displayed
    const [limit, setLimit] = useState(12);

    // ==========================================
    // LOAD WORKER SERVICES
    // ==========================================

    const loadWorkers = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const {
                data,
                error: queryError,
            } = await supabase
                .from("worker_services_feed")
                .select("*")
                .order("created_at", {
                    ascending: false,
                });

            if (queryError) {
                throw queryError;
            }

            setWorkers(data || []);
        } catch (err) {
            console.error("Workers loading error:", err);

            setError(
                err.message || "Could not load worker services."
            );

            setWorkers([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadWorkers();
    }, [loadWorkers]);

    // ==========================================
    // BUILD SERVICE CATEGORIES
    // ==========================================

    const categories = useMemo(() => {
        const uniqueCategories = new Map();

        workers.forEach((worker) => {
            const value = String(worker.category ?? "").trim();

            if (value) {
                uniqueCategories.set(normalize(value), value);
            }
        });

        return Array.from(uniqueCategories.values()).sort(
            (a, b) => a.localeCompare(b)
        );
    }, [workers]);

    // ==========================================
    // SEARCH, FILTER AND SORT
    // ==========================================

    const filteredWorkers = useMemo(() => {
        let result = [...workers];

        const term = normalize(search);
        const place = normalize(location);

        const searchWords = term
            .split(" ")
            .filter(Boolean);

        // SEARCH
        if (searchWords.length > 0) {
            result = result.filter((worker) => {
                const searchableText = normalize([
                    worker.display_name,
                    worker.category,
                    worker.description,
                    searchableValue(worker.skills),
                    worker.experience,
                    worker.location,
                    worker.availability,
                    worker.price_unit,
                ].join(" "));

                return searchWords.every((word) =>
                    searchableText.includes(word)
                );
            });
        }

        // CATEGORY FILTER
        if (category) {
            result = result.filter(
                (worker) =>
                    normalize(worker.category) === normalize(category)
            );
        }

        // LOCATION FILTER
        if (place) {
            result = result.filter((worker) =>
                normalize(worker.location).includes(place)
            );
        }

        // SORT BY RATING
        if (sort === "rating") {
            result.sort((a, b) => {
                return (
                    (Number(b.rating_avg) || 0) -
                    (Number(a.rating_avg) || 0)
                );
            });
        }

        // SORT BY EXPERIENCE
        if (sort === "experience") {
            result.sort((a, b) => {
                return (
                    getExperienceNumber(b.experience) -
                    getExperienceNumber(a.experience)
                );
            });
        }

        // SORT BY NEWEST
        if (sort === "newest") {
            result.sort((a, b) => {
                return (
                    new Date(b.created_at || 0).getTime() -
                    new Date(a.created_at || 0).getTime()
                );
            });
        }

        return result;
    }, [workers, search, category, location, sort]);

    // ==========================================
    // GROUP SERVICES BY WORKER
    // ==========================================

    const groupedWorkers = useMemo(() => {
        const groups = new Map();

        filteredWorkers.forEach((worker) => {
            // Use the worker's common profile/user ID.
            // Fall back to service ID if no owner ID exists.
            const workerId = String(
                worker.worker_profile_id ||
                worker.owner_id ||
                worker.user_id ||
                worker.id
            );

            if (!groups.has(workerId)) {
                groups.set(workerId, []);
            }

            groups.get(workerId).push(worker);
        });

        return Array.from(groups.entries()).map(
            ([workerId, services]) => ({
                workerId,
                services,
            })
        );
    }, [filteredWorkers]);

    // ==========================================
    // FILTER ACTIONS
    // ==========================================

    const clearFilters = () => {
        setSearch("");
        setCategory("");
        setLocation("");
        setSort("rating");
        setLimit(12);
    };

    const handleSearch = (value) => {
        setSearch(value);
        setLimit(12);
    };

    const handleLocation = (value) => {
        setLocation(value);
        setLimit(12);
    };

    const hasFilters =
        search.trim() !== "" ||
        category !== "" ||
        location.trim() !== "" ||
        sort !== "rating";

    // ==========================================
    // PAGE UI
    // ==========================================

    return (
        <div className="page-container">

            {/* PAGE HEADING */}
            <section className="page-heading">
                <span className="section-eyebrow">
                    WORKER MARKETPLACE
                </span>

                <h1>Find skilled workers</h1>

                <p>
                    Connect with people offering professional
                    and daily services in your area.
                </p>
            </section>

            {/* SEARCH AND FILTER PANEL */}
            <section className="search-panel">

                {/* MAIN SEARCH */}
                <div className="search-input-wrap">
                    <Search size={21} />

                    <input
                        type="search"
                        placeholder="Search workers, services, skills..."
                        value={search}
                        onChange={(e) =>
                            handleSearch(e.target.value)
                        }
                    />

                    {search && (
                        <button
                            type="button"
                            onClick={() => handleSearch("")}
                            aria-label="Clear search"
                            className="search-clear-button"
                        >
                            <X size={18} />
                        </button>
                    )}
                </div>

                {/* FILTERS */}
                <div className="filter-grid">

                    {/* CATEGORY */}
                    <label>
                        Service category

                        <select
                            value={category}
                            onChange={(e) => {
                                setCategory(e.target.value);
                                setLimit(12);
                            }}
                        >
                            <option value="">
                                All work categories
                            </option>

                            {categories.map((item) => (
                                <option
                                    key={item}
                                    value={item}
                                >
                                    {item}
                                </option>
                            ))}
                        </select>
                    </label>

                    {/* LOCATION */}
                    <label>
                        Location

                        <div className="location-input-wrap">
                            <MapPin size={17} />

                            <input
                                type="text"
                                placeholder="City or region"
                                value={location}
                                onChange={(e) =>
                                    handleLocation(e.target.value)
                                }
                            />

                            {location && (
                                <button
                                    type="button"
                                    onClick={() =>
                                        handleLocation("")
                                    }
                                    aria-label="Clear location"
                                >
                                    <X size={16} />
                                </button>
                            )}
                        </div>
                    </label>

                    {/* SORT */}
                    <label>
                        Sort workers

                        <select
                            value={sort}
                            onChange={(e) => {
                                setSort(e.target.value);
                                setLimit(12);
                            }}
                        >
                            <option value="rating">
                                Highest rated
                            </option>

                            <option value="experience">
                                Most experienced
                            </option>

                            <option value="newest">
                                Recently listed
                            </option>
                        </select>
                    </label>
                </div>

                {/* FILTER ACTIONS */}
                <div className="filter-actions">
                    <span>
                        <SlidersHorizontal size={16} />

                        {filteredWorkers.length} services from{" "}
                        {groupedWorkers.length} workers
                    </span>

                    <div className="filter-action-buttons">
                        <button
                            type="button"
                            className="clear-filter-button"
                            onClick={loadWorkers}
                            disabled={loading}
                        >
                            <RefreshCw size={15} />
                            Refresh
                        </button>

                        {hasFilters && (
                            <button
                                type="button"
                                className="clear-filter-button"
                                onClick={clearFilters}
                            >
                                <X size={15} />
                                Clear filters
                            </button>
                        )}
                    </div>
                </div>
            </section>

            {/* ERROR */}
            {error && (
                <div className="error-message">
                    {error}

                    <button
                        type="button"
                        onClick={loadWorkers}
                    >
                        Try again
                    </button>
                </div>
            )}

            {/* LOADING */}
            {loading ? (
                <div className="loading-section">
                    <div className="loader" />
                    <p>Finding workers...</p>
                </div>
            ) : groupedWorkers.length > 0 ? (
                <>
                    {/* SIDE-PEEK WORKER CAROUSELS */}
                    <div className="worker-results-list">
                        {groupedWorkers
                            .slice(0, limit)
                            .map((group) => (
                                <WorkerServiceCarousel
                                    key={group.workerId}
                                    workers={group.services}
                                    renderCard={(worker, preview) => (
                                        <WorkerCard
                                            worker={worker}
                                            preview={preview}
                                        />
                                    )}
                                />
                            ))}
                    </div>

                    {/* LOAD MORE */}
                    {limit < groupedWorkers.length && (
                        <div className="load-more-wrap">
                            <button
                                type="button"
                                className="secondary-button"
                                onClick={() =>
                                    setLimit((current) => current + 12)
                                }
                            >
                                Load more workers
                            </button>
                        </div>
                    )}

                    {/* RESULTS COUNT */}
                    <p className="results-footer">
                        Showing{" "}
                        {Math.min(limit, groupedWorkers.length)}
                        {" "}of {groupedWorkers.length} workers
                        {" "}({filteredWorkers.length} services)
                    </p>
                </>
            ) : (
                /* EMPTY STATE */
                <div className="empty-state">
                    <Users size={42} />

                    <h2>No workers found</h2>

                    <p>
                        Try another service, skill, or location.
                    </p>

                    <button
                        type="button"
                        className="primary-button"
                        onClick={clearFilters}
                    >
                        Clear filters
                    </button>
                </div>
            )}
        </div>
    );
}