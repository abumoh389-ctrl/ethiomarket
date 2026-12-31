
import { useEffect, useMemo, useState, useCallback } from "react";
import { supabase } from "../services/supabase";
import OrganizationJobCarousel from "../components/OrganizationJobCarousel";
import "./JobOpportunities.css";

export default function JobOpportunities() {
    const [jobs, setJobs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [search, setSearch] = useState("");
    const [typeFilter, setTypeFilter] = useState("all");

    // Notification for newly approved job announcements
    const [newJobCount, setNewJobCount] = useState(0);

    // ==========================================
    // SORT NEWEST FIRST
    // ==========================================

    const sortNewestFirst = (items) => {
        return [...items].sort((a, b) => {
            return (
                new Date(b.created_at || 0).getTime() -
                new Date(a.created_at || 0).getTime()
            );
        });
    };

    // ==========================================
    // FETCH APPROVED JOBS
    // ==========================================

    const fetchJobOpportunities = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const { data, error: fetchError } = await supabase
                .from("job_posts")
                .select("*")
                .eq("status", "approved")
                .order("created_at", { ascending: false });

            if (fetchError) throw fetchError;

            setJobs(sortNewestFirst(data || []));
            setNewJobCount(0);
        } catch (err) {
            console.error("Error loading job opportunities:", err);
            setError(err.message || "Unable to load job opportunities.");
        } finally {
            setLoading(false);
        }
    }, []);

    // ==========================================
    // INITIAL FETCH
    // ==========================================

    useEffect(() => {
        fetchJobOpportunities();
    }, [fetchJobOpportunities]);

    // ==========================================
    // REALTIME NEW JOB NOTIFICATIONS
    // ==========================================

    useEffect(() => {
        const channel = supabase
            .channel("organization-job-post-notifications")
            .on(
                "postgres_changes",
                {
                    event: "*",
                    schema: "public",
                    table: "job_posts",
                },
                (payload) => {
                    const newRecord = payload.new;

                    // Refresh when a post is inserted or its
                    // approval status changes.
                    if (
                        payload.eventType === "INSERT" ||
                        (
                            payload.eventType === "UPDATE" &&
                            newRecord?.status === "approved"
                        )
                    ) {
                        if (newRecord?.status === "approved") {
                            setNewJobCount((count) => count + 1);
                        }

                        fetchJobOpportunities();
                    }
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(channel);
        };
    }, [fetchJobOpportunities]);

    // ==========================================
    // SEARCH AND FILTER
    // ==========================================

    const filteredJobs = useMemo(() => {
        const keyword = search.trim().toLowerCase();

        return sortNewestFirst(jobs).filter((job) => {
            const searchableFields = [
                job.title,
                job.organization_name,
                job.description,
                job.region,
                job.city,
                job.qualifications,
                job.application_method,
                job.application_link,
            ];

            const matchesSearch =
                !keyword ||
                searchableFields.some((value) =>
                    String(value || "")
                        .toLowerCase()
                        .includes(keyword)
                );

            const matchesType =
                typeFilter === "all" ||
                job.post_type === typeFilter;

            return matchesSearch && matchesType;
        });
    }, [jobs, search, typeFilter]);

    // ==========================================
    // COUNT ORGANIZATIONS
    // ==========================================

    const publisherCount = useMemo(() => {
        return new Set(
            filteredJobs.map((job) =>
                job.publisher_id || `individual-${job.id}`
            )
        ).size;
    }, [filteredJobs]);

    // ==========================================
    // CLEAR FILTERS
    // ==========================================

    const clearFilters = () => {
        setSearch("");
        setTypeFilter("all");
    };

    // ==========================================
    // RENDER
    // ==========================================

    return (
        <div className="job-opportunities-page">

            <div className="job-page-header">
                <div>
                    <span className="job-page-label">
                        CAREER CENTER
                    </span>

                    <h1>Job Opportunities</h1>

                    <p>
                        Explore job vacancies and recruitment
                        announcements from organizations and companies.
                    </p>
                </div>

                <button
                    type="button"
                    className="job-refresh-button"
                    onClick={fetchJobOpportunities}
                    disabled={loading}
                >
                    {loading ? "Loading..." : "Refresh"}
                </button>
            </div>

            {/* NEW JOB NOTIFICATION */}

            {newJobCount > 0 && (
                <button
                    type="button"
                    className="job-new-notification"
                    onClick={fetchJobOpportunities}
                >
                    <span>🔔</span>
                    {newJobCount} new job announcement
                    {newJobCount > 1 ? "s" : ""} available.
                    <strong>Refresh to view</strong>
                </button>
            )}

            <div className="job-search-panel">

                <div className="job-search-box">
                    <span>⌕</span>

                    <input
                        type="search"
                        placeholder="Search job title, organization, city or region..."
                        value={search}
                        onChange={(event) =>
                            setSearch(event.target.value)
                        }
                    />
                </div>

                <div className="job-filter-buttons">
                    {[
                        { value: "all", label: "All Jobs" },
                        { value: "text", label: "Text" },
                        { value: "image", label: "Poster" },
                        { value: "both", label: "Text + Poster" },
                    ].map((filter) => (
                        <button
                            key={filter.value}
                            type="button"
                            className={
                                typeFilter === filter.value
                                    ? "active"
                                    : ""
                            }
                            onClick={() =>
                                setTypeFilter(filter.value)
                            }
                        >
                            {filter.label}
                        </button>
                    ))}
                </div>
            </div>

            <div className="job-results-heading">
                <div>
                    <h2>Available Vacancies</h2>
                    <p>{publisherCount} organizations</p>
                </div>

                <span>
                    {filteredJobs.length} opportunities
                </span>
            </div>

            {loading && (
                <div className="job-message">
                    <div className="job-loader"></div>
                    <p>Loading job opportunities...</p>
                </div>
            )}

            {!loading && error && (
                <div className="job-message job-error">
                    <h3>Unable to load jobs</h3>
                    <p>{error}</p>

                    <button
                        type="button"
                        onClick={fetchJobOpportunities}
                    >
                        Try Again
                    </button>
                </div>
            )}

            {!loading &&
                !error &&
                filteredJobs.length === 0 && (
                    <div className="job-message">
                        <div className="job-empty-icon">⌕</div>

                        <h3>No job opportunities found</h3>

                        <p>
                            {search || typeFilter !== "all"
                                ? "Try another search word or change the filter."
                                : "There are currently no approved vacancies."}
                        </p>

                        {(search || typeFilter !== "all") && (
                            <button
                                type="button"
                                onClick={clearFilters}
                            >
                                Clear Filters
                            </button>
                        )}
                    </div>
                )}

            {!loading &&
                !error &&
                filteredJobs.length > 0 && (
                    <OrganizationJobCarousel
                        jobs={filteredJobs}
                    />
                )}

        </div>
    );
}
