/**
 * UnifiedSearch — compact or full search bar with animated results panel.
 *
 * Props:
 *   compact       bool   — single-row mode; expands filters on focus
 *   initialQuery  string — pre-filled search query
 *   initialType   string — pre-selected result type
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
    Search,
    X,
    Loader2,
    ChevronDown,
    Camera,
    Hash,
} from "lucide-react";

import { supabase } from "../services/supabase";
import "./UnifiedSearch.css";

const TYPES = [
    { value: "all", label: "All" },
    { value: "products", label: "Products" },
    { value: "workers", label: "Workers" },
    { value: "services", label: "Services" },
    { value: "daily_job", label: "Daily Jobs" },
    { value: "organization_job", label: "Org Jobs" },
    { value: "portfolio", label: "Portfolios" },
];

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

/** Map search result type to its detail route. */
function resultRoute(item) {
    switch (item.type) {
        case "product":
            return `/products/${item.id}`;
        case "worker_service":
            return `/workers/${item.id}`;
        case "daily_job":
            return `/jobs/${item.id}`;
        case "organization_job":
            return `/job-opportunities/${item.id}`;
        case "portfolio_project":
            return `/portfolio-projects/${item.id}`;
        case "photo_post":
            return `/photoscroll/${item.id}`;
        case "user":
            return `/u/${item.username || item.id}`;
        case "hashtag":
            return `/hashtag/${encodeURIComponent(item.tag || item.id)}`;
        default:
            return "/";
    }
}

/** Fallback search directly against Supabase views. */
async function supabaseSearch(q, type) {
    const results = [];
    const lower = q.toLowerCase();

    if (type === "all" || type === "products") {
        const { data } = await supabase
            .from("products_feed")
            .select("id, title, city, region, seller_id, created_at")
            .ilike("title", `%${lower}%`)
            .limit(5);
        (data || []).forEach((row) =>
            results.push({
                id: row.id,
                type: "product",
                title: row.title || "Product",
                location: [row.city, row.region].filter(Boolean).join(", "),
                poster: null,
            })
        );
    }

    if (type === "all" || type === "workers" || type === "services") {
        const { data } = await supabase
            .from("worker_services_feed")
            .select("id, title, category, city, region, display_name, created_at")
            .or(`title.ilike.%${lower}%,category.ilike.%${lower}%`)
            .limit(5);
        (data || []).forEach((row) =>
            results.push({
                id: row.id,
                type: "worker_service",
                title: row.title || row.category || "Worker service",
                location: [row.city, row.region].filter(Boolean).join(", "),
                poster: { name: row.display_name },
            })
        );
    }

    if (type === "all" || type === "daily_job") {
        const { data } = await supabase
            .from("daily_jobs_feed")
            .select("id, title, city, region, created_at")
            .ilike("title", `%${lower}%`)
            .limit(5);
        (data || []).forEach((row) =>
            results.push({
                id: row.id,
                type: "daily_job",
                title: row.title || "Daily job",
                location: [row.city, row.region].filter(Boolean).join(", "),
                poster: null,
            })
        );
    }

    if (type === "all" || type === "organization_job") {
        const { data } = await supabase
            .from("job_posts")
            .select("id, title, organization_name, region, city, created_at")
            .eq("status", "approved")
            .ilike("title", `%${lower}%`)
            .limit(5);
        (data || []).forEach((row) =>
            results.push({
                id: row.id,
                type: "organization_job",
                title: row.title || "Job opportunity",
                location: [row.city, row.region].filter(Boolean).join(", "),
                poster: { name: row.organization_name },
            })
        );
    }

    if (type === "all" || type === "portfolio") {
        const { data } = await supabase
            .from("portfolio_projects")
            .select("id, title, category, location, created_at")
            .eq("status", "completed")
            .ilike("title", `%${lower}%`)
            .limit(5);
        (data || []).forEach((row) =>
            results.push({
                id: row.id,
                type: "portfolio_project",
                title: row.title || "Portfolio project",
                location: row.location || "",
                poster: null,
            })
        );
    }

    return results;
}

/** Badge colour per type. */
function typeBadgeClass(type) {
    switch (type) {
        case "product": return "usearch-badge-product";
        case "worker_service": return "usearch-badge-worker";
        case "daily_job": return "usearch-badge-daily";
        case "organization_job": return "usearch-badge-org";
        case "portfolio_project": return "usearch-badge-portfolio";
        case "photo_post": return "usearch-badge-photo";
        case "user": return "usearch-badge-user";
        case "hashtag": return "usearch-badge-hashtag";
        default: return "usearch-badge-default";
    }
}

function typeLabel(type) {
    switch (type) {
        case "product": return "Product";
        case "worker_service": return "Worker";
        case "daily_job": return "Daily job";
        case "organization_job": return "Org job";
        case "portfolio_project": return "Portfolio";
        case "photo_post": return "Photo";
        case "user": return "Person";
        case "hashtag": return "Hashtag";
        default: return type;
    }
}

export default function UnifiedSearch({
    compact = false,
    initialQuery = "",
    initialType = "all",
}) {
    const navigate = useNavigate();

    const [query, setQuery] = useState(initialQuery);
    const [selectedType, setSelectedType] = useState(initialType);
    const [expanded, setExpanded] = useState(!compact);

    const [results, setResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [panelOpen, setPanelOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(-1);

    const inputRef = useRef(null);
    const containerRef = useRef(null);
    const abortRef = useRef(null);

    // Close panel on outside click.
    useEffect(() => {
        function handleOutside(event) {
            if (
                containerRef.current &&
                !containerRef.current.contains(event.target)
            ) {
                setPanelOpen(false);
                setActiveIndex(-1);
            }
        }
        document.addEventListener("mousedown", handleOutside);
        return () => document.removeEventListener("mousedown", handleOutside);
    }, []);

    const doSearch = useCallback(
        async (q, type) => {
            if (!q.trim()) {
                setResults([]);
                setPanelOpen(false);
                return;
            }

            if (abortRef.current) {
                abortRef.current.abort();
            }

            const controller = new AbortController();
            abortRef.current = controller;

            setLoading(true);
            setError("");

            try {
                const params = new URLSearchParams({ q, type, page: 1 });
                const response = await fetch(
                    `${API_URL}/search?${params.toString()}`,
                    { signal: controller.signal }
                );

                if (!response.ok) throw new Error("API unavailable");

                const json = await response.json();
                const items = Array.isArray(json.results)
                    ? json.results.slice(0, 10)
                    : [];
                setResults(items);
                setPanelOpen(true);
            } catch (err) {
                if (err.name === "AbortError") return;

                // Fall back to Supabase direct search.
                try {
                    const fallback = await supabaseSearch(q, type);
                    setResults(fallback.slice(0, 10));
                    setPanelOpen(fallback.length > 0);
                    if (fallback.length === 0) {
                        setError("No results found.");
                        setPanelOpen(true);
                    }
                } catch (fbErr) {
                    setError(fbErr.message || "Search failed.");
                    setPanelOpen(true);
                }
            } finally {
                setLoading(false);
            }
        },
        []
    );

    // Debounced auto-search while typing (300 ms).
    useEffect(() => {
        const timer = setTimeout(() => {
            if (query.trim().length >= 2) {
                doSearch(query, selectedType);
            } else {
                setResults([]);
                setPanelOpen(false);
            }
        }, 300);
        return () => clearTimeout(timer);
    }, [query, selectedType, doSearch]);

    function handleSubmit(event) {
        event.preventDefault();
        if (!query.trim()) return;
        doSearch(query, selectedType);
        inputRef.current?.focus();
    }

    function handleKeyDown(event) {
        if (!panelOpen) return;

        if (event.key === "Escape") {
            setPanelOpen(false);
            setActiveIndex(-1);
            return;
        }

        if (event.key === "ArrowDown") {
            event.preventDefault();
            setActiveIndex((i) => Math.min(i + 1, results.length - 1));
        }

        if (event.key === "ArrowUp") {
            event.preventDefault();
            setActiveIndex((i) => Math.max(i - 1, 0));
        }

        if (event.key === "Enter" && activeIndex >= 0) {
            event.preventDefault();
            const item = results[activeIndex];
            if (item) {
                navigate(resultRoute(item));
                setPanelOpen(false);
            }
        }
    }

    function handleResultClick(item) {
        navigate(resultRoute(item));
        setPanelOpen(false);
        setQuery("");
    }

    function handleClear() {
        setQuery("");
        setResults([]);
        setPanelOpen(false);
        setActiveIndex(-1);
        inputRef.current?.focus();
    }

    const showFilters = !compact || expanded;

    return (
        <div
            className={`usearch${compact ? " usearch-compact" : ""}`}
            ref={containerRef}
        >
            <form
                className="usearch-row"
                onSubmit={handleSubmit}
                role="search"
                aria-label="Unified marketplace search"
            >
                <span className="usearch-icon" aria-hidden="true">
                    <Search size={18} />
                </span>

                <input
                    ref={inputRef}
                    className="usearch-input"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={handleKeyDown}
                    onFocus={() => {
                        if (compact) setExpanded(true);
                        if (results.length > 0) setPanelOpen(true);
                    }}
                    placeholder="Search products, workers, jobs, portfolios…"
                    aria-label="Search query"
                    autoComplete="off"
                />

                {query && (
                    <button
                        type="button"
                        className="usearch-clear"
                        onClick={handleClear}
                        aria-label="Clear search"
                    >
                        <X size={16} />
                    </button>
                )}

                {compact && !expanded && (
                    <button
                        type="button"
                        className="usearch-expand"
                        onClick={() => setExpanded(true)}
                        aria-label="Show filters"
                    >
                        <ChevronDown size={16} />
                    </button>
                )}

                <button type="submit" className="usearch-submit" aria-label="Submit search">
                    {loading ? <Loader2 size={16} className="usearch-spin" /> : "Search"}
                </button>
            </form>

            {/* TYPE SELECTOR — hidden in compact until expanded */}
            {showFilters && (
                <div className="usearch-types" role="tablist" aria-label="Result type filter">
                    {TYPES.map((t) => (
                        <button
                            key={t.value}
                            type="button"
                            role="tab"
                            aria-selected={selectedType === t.value}
                            className={`usearch-type-tab${selectedType === t.value ? " active" : ""}`}
                            onClick={() => setSelectedType(t.value)}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
            )}

            {/* RESULTS PANEL */}
            <AnimatePresence>
                {panelOpen && (
                    <motion.div
                        className="usearch-panel"
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        role="listbox"
                        aria-label="Search results"
                    >
                        {loading && (
                            <div className="usearch-state">
                                <Loader2 size={18} className="usearch-spin" />
                                Searching…
                            </div>
                        )}

                        {!loading && error && (
                            <div className="usearch-state usearch-empty">
                                {error}
                            </div>
                        )}

                        {!loading && !error && results.length === 0 && (
                            <div className="usearch-state usearch-empty">
                                No results for "{query}".
                            </div>
                        )}

                        {!loading && results.length > 0 && (
                            <>
                                {/* Standard marketplace results */}
                                {results.some(item => item.type !== "photo_post" && item.type !== "user" && item.type !== "hashtag") && (
                                    <ul className="usearch-list">
                                        {results.filter(item => item.type !== "photo_post" && item.type !== "user" && item.type !== "hashtag").map((item, idx) => {
                                            const globalIdx = results.indexOf(item);
                                            return (
                                                <li key={`${item.type}-${item.id}`}>
                                                    <button
                                                        type="button"
                                                        className={`usearch-result${activeIndex === globalIdx ? " usearch-result-active" : ""}`}
                                                        onClick={() => handleResultClick(item)}
                                                        role="option"
                                                        aria-selected={activeIndex === globalIdx}
                                                        onMouseEnter={() => setActiveIndex(globalIdx)}
                                                    >
                                                        <span className={`usearch-type-badge ${typeBadgeClass(item.type)}`}>
                                                            {typeLabel(item.type)}
                                                        </span>
                                                        <span className="usearch-result-info">
                                                            <strong>{item.title}</strong>
                                                            {item.poster?.name && (
                                                                <span className="usearch-result-poster">
                                                                    {item.poster.name}
                                                                </span>
                                                            )}
                                                            {item.location && (
                                                                <span className="usearch-result-location">
                                                                    {item.location}
                                                                </span>
                                                            )}
                                                        </span>
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}

                                {/* PHOTO POSTS group */}
                                {results.some(item => item.type === "photo_post") && (
                                    <div className="usearch-group">
                                        <p className="usearch-group-label">Photos</p>
                                        <ul className="usearch-list">
                                            {results.filter(item => item.type === "photo_post").map((item) => {
                                                const globalIdx = results.indexOf(item);
                                                const thumb = item.images?.[0]?.url || item.thumbnail_url || null;
                                                return (
                                                    <li key={`photo_post-${item.id}`}>
                                                        <button
                                                            type="button"
                                                            className={`usearch-result${activeIndex === globalIdx ? " usearch-result-active" : ""}`}
                                                            onClick={() => handleResultClick(item)}
                                                            role="option"
                                                            aria-selected={activeIndex === globalIdx}
                                                            onMouseEnter={() => setActiveIndex(globalIdx)}
                                                        >
                                                            {thumb ? (
                                                                <img
                                                                    src={thumb}
                                                                    alt=""
                                                                    className="usearch-photo-thumb"
                                                                    loading="lazy"
                                                                />
                                                            ) : (
                                                                <span className="usearch-photo-icon" aria-hidden="true">
                                                                    <Camera size={16} />
                                                                </span>
                                                            )}
                                                            <span className="usearch-result-info">
                                                                <strong>
                                                                    {String(item.caption || item.title || "Photo").slice(0, 60)}
                                                                </strong>
                                                                {item.poster?.name && (
                                                                    <span className="usearch-result-poster">
                                                                        {item.poster.name}
                                                                    </span>
                                                                )}
                                                            </span>
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </div>
                                )}

                                {/* USERS group */}
                                {results.some(item => item.type === "user") && (
                                    <div className="usearch-group">
                                        <p className="usearch-group-label">People</p>
                                        <ul className="usearch-list">
                                            {results.filter(item => item.type === "user").map((item) => {
                                                const globalIdx = results.indexOf(item);
                                                return (
                                                    <li key={`user-${item.id}`}>
                                                        <button
                                                            type="button"
                                                            className={`usearch-result${activeIndex === globalIdx ? " usearch-result-active" : ""}`}
                                                            onClick={() => handleResultClick(item)}
                                                            role="option"
                                                            aria-selected={activeIndex === globalIdx}
                                                            onMouseEnter={() => setActiveIndex(globalIdx)}
                                                        >
                                                            <span className="usearch-result-info">
                                                                <strong>{item.full_name || item.title}</strong>
                                                                {item.username && (
                                                                    <span className="usearch-result-poster">
                                                                        @{item.username}
                                                                    </span>
                                                                )}
                                                            </span>
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </div>
                                )}

                                {/* HASHTAGS group */}
                                {results.some(item => item.type === "hashtag") && (
                                    <div className="usearch-group">
                                        <p className="usearch-group-label">Hashtags</p>
                                        <ul className="usearch-list">
                                            {results.filter(item => item.type === "hashtag").map((item) => {
                                                const globalIdx = results.indexOf(item);
                                                return (
                                                    <li key={`hashtag-${item.id || item.tag}`}>
                                                        <button
                                                            type="button"
                                                            className={`usearch-result${activeIndex === globalIdx ? " usearch-result-active" : ""}`}
                                                            onClick={() => handleResultClick(item)}
                                                            role="option"
                                                            aria-selected={activeIndex === globalIdx}
                                                            onMouseEnter={() => setActiveIndex(globalIdx)}
                                                        >
                                                            <span className="usearch-hashtag-icon" aria-hidden="true">
                                                                <Hash size={16} />
                                                            </span>
                                                            <span className="usearch-result-info">
                                                                <strong>#{item.tag || item.title}</strong>
                                                                {item.post_count != null && (
                                                                    <span className="usearch-result-location">
                                                                        {Number(item.post_count).toLocaleString()} posts
                                                                    </span>
                                                                )}
                                                            </span>
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </div>
                                )}
                            </>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
