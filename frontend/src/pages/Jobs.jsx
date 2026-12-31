import "./Jobs.css";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    Search,
    MapPin,
    CalendarDays,
    Clock,
    Users,
    Banknote,
    BriefcaseBusiness,
    X,
    Phone,
    MessageCircle,
    UserRound,
    ArrowUpRight,
    RefreshCw,
    AlertCircle,
    CheckCircle2,
    Timer,
    CalendarClock,
    Filter,
    ChevronRight,
} from "lucide-react";

import { supabase } from "../services/supabase";
import "./Jobs.css";

// ============================================
// DATE HELPERS
// ============================================

function getTodayISO() {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Addis_Ababa",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(new Date());
}

function parseDate(value) {
    if (!value) return null;

    const date = new Date(`${value}T12:00:00`);

    return Number.isNaN(date.getTime()) ? null : date;
}

function formatEthiopianDate(value) {
    const date = parseDate(value);

    if (!date) return "Not specified";

    return new Intl.DateTimeFormat("en-u-ca-ethiopic", {
        year: "numeric",
        month: "long",
        day: "numeric",
        timeZone: "Africa/Addis_Ababa",
    }).format(date);
}

function formatPostedDate(value) {
    if (!value) return "Recently posted";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Recently posted";
    }

    const difference = Math.max(
        0,
        Date.now() - date.getTime()
    );

    const minutes = Math.floor(difference / 60000);
    const hours = Math.floor(difference / 3600000);
    const days = Math.floor(difference / 86400000);

    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes} min ago`;
    if (hours < 24) return `${hours} hours ago`;
    if (days < 7) return `${days} days ago`;

    return date.toLocaleDateString();
}

function formatTime(value) {
    if (!value) return "Not specified";

    const [hours, minutes] = value.split(":");

    if (hours === undefined || minutes === undefined) {
        return value;
    }

    const date = new Date();
    date.setHours(Number(hours), Number(minutes), 0, 0);

    return date.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
    });
}

function getDeadlineInfo(deadline) {
    if (!deadline) {
        return {
            expired: false,
            text: "Deadline not specified",
        };
    }

    const today = getTodayISO();
    const expired = deadline < today;

    if (expired) {
        return {
            expired: true,
            text: "Application closed",
        };
    }

    const difference =
        parseDate(deadline).getTime() -
        parseDate(today).getTime();

    const days = Math.floor(
        difference / (1000 * 60 * 60 * 24)
    );

    if (days === 0) {
        return {
            expired: false,
            text: "Deadline is today",
        };
    }

    if (days === 1) {
        return {
            expired: false,
            text: "1 day remaining",
        };
    }

    return {
        expired: false,
        text: `${days} days remaining`,
    };
}

function formatMoney(amount, negotiable) {
    if (amount !== null && amount !== undefined && amount !== "") {
        const formatted = Number(amount).toLocaleString();

        return `${formatted} ETB${negotiable ? " (Negotiable)" : ""}`;
    }

    return negotiable ? "Negotiable" : "Not specified";
}

function getTelephoneLink(phone) {
    return phone ? String(phone).replace(/[^\d+]/g, "") : "";
}

function getPosterName(job) {
    const profile =
        job.profiles ||
        job.profile ||
        job.poster ||
        job.user_profile ||
        {};

    return (
        profile.full_name ||
        profile.name ||
        profile.display_name ||
        profile.username ||
        job.poster_name ||
        "Daily Work Poster"
    );
}

function getPosterAvatar(job) {
    const profile =
        job.profiles ||
        job.profile ||
        job.poster ||
        job.user_profile ||
        {};

    return (
        profile.avatar_url ||
        profile.profile_image ||
        profile.profile_photo ||
        profile.photo_url ||
        job.poster_avatar ||
        ""
    );
}

function getInitials(name) {
    return String(name)
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(part => part.charAt(0).toUpperCase())
        .join("") || "U";
}

function getJobStatus(job) {
    const deadline = getDeadlineInfo(job.deadline_date);

    if (deadline.expired) return "expired";

    if (
        String(job.job_status || "").toLowerCase() !== "open"
    ) {
        return String(job.job_status || "closed").toLowerCase();
    }

    return "open";
}

// ============================================
// POSTER AVATAR
// ============================================

function PosterAvatar({ name, image }) {
    const [imageFailed, setImageFailed] = useState(false);

    if (image && !imageFailed) {
        return (
            <img
                className="jobs-poster-avatar"
                src={image}
                alt={name}
                onError={() => setImageFailed(true)}
            />
        );
    }

    return (
        <div className="jobs-poster-avatar jobs-avatar-fallback">
            {getInitials(name)}
        </div>
    );
}

// ============================================
// JOB CARD
// ============================================

function JobCard({ job, onViewDetails, onMessage }) {
    const posterName = getPosterName(job);
    const posterAvatar = getPosterAvatar(job);

    const deadline = getDeadlineInfo(job.deadline_date);
    const status = getJobStatus(job);

    const location = [
        job.city,
        job.region,
    ].filter(Boolean).join(", ");

    const telephone = getTelephoneLink(job.contact_phone);

    const isNew =
        job.created_at &&
        Date.now() - new Date(job.created_at).getTime() <
        24 * 60 * 60 * 1000;

    return (
        <article className="jobs-card">

            {/* POSTER INFORMATION */}

            <div className="jobs-card-poster">

                <div className="jobs-poster-left">
                    <PosterAvatar
                        name={posterName}
                        image={posterAvatar}
                    />

                    <div className="jobs-poster-text">
                        <strong>{posterName}</strong>
                        <span>
                            {formatPostedDate(job.created_at)}
                        </span>
                    </div>
                </div>

                <div className="jobs-poster-actions">

                    {job.user_id && (
                        <button
                            type="button"
                            className="jobs-profile-link"
                            onClick={() =>
                                window.location.assign(
                                    `/profile/${job.user_id}`
                                )
                            }
                            aria-label={`View ${posterName}'s profile`}
                        >
                            Profile
                            <ArrowUpRight size={14} />
                        </button>
                    )}

                </div>

            </div>

            {/* TITLE AND STATUS */}

            <div className="jobs-card-heading">

                <div className="jobs-card-category">
                    <BriefcaseBusiness size={14} />
                    Daily Work
                </div>

                <div className="jobs-badges">

                    {isNew && (
                        <span className="jobs-badge jobs-badge-new">
                            NEW
                        </span>
                    )}

                    <span
                        className={`jobs-badge jobs-badge-${status}`}
                    >
                        {status === "open"
                            ? "OPEN"
                            : status.toUpperCase()}
                    </span>

                </div>

            </div>

            <h3 className="jobs-card-title">
                {job.title || "Untitled daily job"}
            </h3>

            <p className="jobs-card-description">
                {job.description || "No description provided."}
            </p>

            {/* QUICK INFORMATION */}

            <div className="jobs-card-info">

                <div className="jobs-info-item">
                    <MapPin size={16} />
                    <div>
                        <span>Location</span>
                        <strong>{location || "Not specified"}</strong>
                    </div>
                </div>

                <div className="jobs-info-item">
                    <CalendarDays size={16} />
                    <div>
                        <span>Work date</span>
                        <strong>
                            {formatEthiopianDate(job.start_date)}
                        </strong>
                    </div>
                </div>

                <div className="jobs-info-item">
                    <Banknote size={16} />
                    <div>
                        <span>Payment / worker</span>
                        <strong>
                            {formatMoney(
                                job.budget_etb,
                                job.budget_negotiable
                            )}
                        </strong>
                    </div>
                </div>

                <div className="jobs-info-item">
                    <Users size={16} />
                    <div>
                        <span>Workers needed</span>
                        <strong>{job.workers_needed || "Not specified"}</strong>
                    </div>
                </div>

            </div>

            {/* DEADLINE */}

            <div
                className={`jobs-card-deadline ${deadline.expired ? "is-expired" : ""
                    }`}
            >
                <Timer size={16} />
                <span>{deadline.text}</span>
            </div>

            {/* ACTIONS */}

            <div className="jobs-card-actions">

                <button
                    type="button"
                    className="jobs-details-button"
                    onClick={() => onViewDetails(job)}
                >
                    View full details
                    <ChevronRight size={17} />
                </button>

                <button
                    type="button"
                    className="jobs-message-button"
                    onClick={() => onMessage(job)}
                    disabled={!job.user_id}
                    title="Open messages"
                >
                    <MessageCircle size={17} />
                    Message
                </button>

                {telephone && (
                    <a
                        className="jobs-call-button"
                        href={`tel:${telephone}`}
                        aria-label="Call poster"
                    >
                        <Phone size={17} />
                    </a>
                )}

            </div>

        </article>
    );
}

// ============================================
// FULL-SCREEN JOB DETAILS
// ============================================

function JobDetailsModal({ job, onClose, onMessage }) {
    const posterName = getPosterName(job);
    const posterAvatar = getPosterAvatar(job);

    const deadline = getDeadlineInfo(job.deadline_date);
    const status = getJobStatus(job);

    const telephone = getTelephoneLink(job.contact_phone);

    useEffect(() => {
        if (!job) return;

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        function handleEscape(event) {
            if (event.key === "Escape") {
                onClose();
            }
        }

        document.addEventListener("keydown", handleEscape);

        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener("keydown", handleEscape);
        };
    }, [job, onClose]);

    if (!job) return null;

    const information = [
        {
            icon: MapPin,
            label: "Region",
            value: job.region || "Not specified",
        },
        {
            icon: MapPin,
            label: "City / Area",
            value: job.city || "Not specified",
        },
        {
            icon: MapPin,
            label: "Specific location",
            value: job.location_detail || "Not specified",
        },
        {
            icon: CalendarDays,
            label: "Work date",
            value: formatEthiopianDate(job.start_date),
        },
        {
            icon: CalendarClock,
            label: "Application deadline",
            value: formatEthiopianDate(job.deadline_date),
        },
        {
            icon: Clock,
            label: "Starting time",
            value: formatTime(job.start_time),
        },
        {
            icon: Timer,
            label: "Work duration",
            value: job.duration_text || "Not specified",
        },
        {
            icon: Users,
            label: "Workers needed",
            value: job.workers_needed ?? "Not specified",
        },
        {
            icon: Banknote,
            label: "Payment per worker",
            value: formatMoney(
                job.budget_etb,
                job.budget_negotiable
            ),
        },
        {
            icon: Phone,
            label: "Contact phone",
            value: job.contact_phone || "Not provided",
        },
    ];

    return (
        <div
            className="jobs-modal-overlay"
            onMouseDown={event => {
                if (event.target === event.currentTarget) {
                    onClose();
                }
            }}
        >

            <section
                className="jobs-modal"
                role="dialog"
                aria-modal="true"
                aria-labelledby="jobs-modal-title"
            >

                {/* MODAL HEADER */}

                <header className="jobs-modal-header">

                    <div>
                        <span className="jobs-modal-eyebrow">
                            DAILY WORK DETAILS
                        </span>

                        <h2>Complete job information</h2>
                    </div>

                    <button
                        type="button"
                        className="jobs-modal-close"
                        onClick={onClose}
                        aria-label="Close details"
                    >
                        <X size={23} />
                    </button>

                </header>

                {/* MODAL BODY */}

                <div className="jobs-modal-body">

                    {/* POSTER */}

                    <div className="jobs-modal-poster">

                        <div className="jobs-modal-poster-info">
                            <PosterAvatar
                                name={posterName}
                                image={posterAvatar}
                            />

                            <div>
                                <strong>{posterName}</strong>
                                <span>
                                    Posted {formatPostedDate(job.created_at)}
                                </span>
                            </div>
                        </div>

                        {job.user_id && (
                            <button
                                type="button"
                                className="jobs-modal-profile"
                                onClick={() =>
                                    window.location.assign(
                                        `/profile/${job.user_id}`
                                    )
                                }
                            >
                                View profile
                                <ArrowUpRight size={15} />
                            </button>
                        )}

                    </div>

                    {/* JOB TITLE */}

                    <div className="jobs-modal-title-section">

                        <div className="jobs-modal-title-top">
                            <span className="jobs-card-category">
                                <BriefcaseBusiness size={14} />
                                Daily Work
                            </span>

                            <span
                                className={`jobs-badge jobs-badge-${status}`}
                            >
                                {status.toUpperCase()}
                            </span>
                        </div>

                        <h1 id="jobs-modal-title">
                            {job.title || "Untitled daily job"}
                        </h1>

                        <p className="jobs-modal-location">
                            <MapPin size={17} />
                            {[job.city, job.region]
                                .filter(Boolean)
                                .join(", ") || "Location not specified"}
                        </p>

                    </div>

                    {/* DESCRIPTION */}

                    <section className="jobs-modal-section">

                        <h3>Work description</h3>

                        <p className="jobs-modal-description">
                            {job.description || "No description provided."}
                        </p>

                    </section>

                    {/* COMPLETE INFORMATION */}

                    <section className="jobs-modal-section">

                        <h3>Complete work information</h3>

                        <div className="jobs-modal-information-grid">

                            {information.map(item => {
                                const Icon = item.icon;

                                return (
                                    <div
                                        className="jobs-modal-info-item"
                                        key={item.label}
                                    >
                                        <div className="jobs-modal-info-icon">
                                            <Icon size={19} />
                                        </div>

                                        <div>
                                            <span>{item.label}</span>
                                            <strong>{item.value}</strong>
                                        </div>
                                    </div>
                                );
                            })}

                        </div>

                    </section>

                    {/* STATUS AND DEADLINE */}

                    <section className="jobs-modal-section">

                        <h3>Application status</h3>

                        <div
                            className={`jobs-modal-status ${deadline.expired || status !== "open"
                                    ? "status-closed"
                                    : "status-open"
                                }`}
                        >
                            {deadline.expired || status !== "open" ? (
                                <AlertCircle size={20} />
                            ) : (
                                <CheckCircle2 size={20} />
                            )}

                            <div>
                                <strong>
                                    {status === "open" && !deadline.expired
                                        ? "Applications are open"
                                        : "Applications are closed"}
                                </strong>

                                <span>{deadline.text}</span>
                            </div>
                        </div>

                    </section>

                </div>

                {/* MODAL FOOTER */}

                <footer className="jobs-modal-footer">

                    <button
                        type="button"
                        className="jobs-modal-secondary"
                        onClick={onClose}
                    >
                        Close
                    </button>

                    <button
                        type="button"
                        className="jobs-modal-message"
                        onClick={() => onMessage(job)}
                        disabled={!job.user_id}
                    >
                        <MessageCircle size={17} />
                        Message poster
                    </button>

                    {telephone && (
                        <a
                            href={`tel:${telephone}`}
                            className="jobs-modal-call"
                        >
                            <Phone size={17} />
                            Call poster
                        </a>
                    )}

                </footer>

            </section>

        </div>
    );
}

// ============================================
// MAIN JOBS PAGE
// ============================================

export default function Jobs() {
    const navigate = useNavigate();

    const [jobs, setJobs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("all");

    const [selectedJob, setSelectedJob] = useState(null);

    // ========================================
    // LOAD JOBS
    // ========================================

    const loadJobs = useCallback(async (isRefresh = false) => {
        if (isRefresh) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }

        setError("");

        try {
            // Keep existing database table and fields.
            // Newest posts are returned first.

            const { data, error: queryError } = await supabase
                .from("jobs")
                .select("*")
                .eq("moderation_status", "approved")
                .eq("job_status", "open")
                .order("created_at", { ascending: false });

            if (queryError) throw queryError;

            setJobs(data || []);

        } catch (err) {
            console.error("Loading daily jobs failed:", err);

            setError(
                err.message ||
                "Could not load daily jobs. Please try again."
            );

        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    // ========================================
    // INITIAL LOAD AND EXPIRE JOBS
    // ========================================

    useEffect(() => {
        let active = true;

        async function initialize() {
            try {
                const { error: expirationError } =
                    await supabase.rpc("expire_daily_jobs");

                if (expirationError) {
                    console.error(
                        "Daily job expiration error:",
                        expirationError
                    );
                }
            } catch (err) {
                console.error(err);
            }

            if (active) {
                await loadJobs();
            }
        }

        initialize();

        return () => {
            active = false;
        };
    }, [loadJobs]);

    // ========================================
    // FILTER AND SEARCH
    // ========================================

    const filteredJobs = useMemo(() => {
        const query = search.trim().toLowerCase();

        return jobs.filter(job => {
            const status = getJobStatus(job);

            const matchesFilter =
                filter === "all" ||
                (filter === "open" && status === "open") ||
                (filter === "closed" && status !== "open");

            const searchable = [
                job.title,
                job.description,
                job.city,
                job.region,
                job.location_detail,
                getPosterName(job),
            ].filter(Boolean).join(" ").toLowerCase();

            const matchesSearch =
                !query || searchable.includes(query);

            return matchesFilter && matchesSearch;
        });
    }, [jobs, search, filter]);

    // ========================================
    // MESSAGE POSTER
    // ========================================

    function handleMessage(job) {
        if (!job?.user_id) return;

        setSelectedJob(null);

        // Opens the existing messages page.
        // Direct conversation requires your existing chat function.
        navigate("/messages");
    }

    // ========================================
    // UI
    // ========================================

    return (
        <main className="jobs-page">

            {/* PAGE HEADING */}

            <section className="jobs-page-heading">

                <div>
                    <span className="jobs-page-eyebrow">
                        ETHIOMARKET
                    </span>

                    <h1>Daily Jobs</h1>

                    <p>
                        Find daily work opportunities and connect
                        with people who need workers.
                    </p>
                </div>

                <button
                    type="button"
                    className="jobs-refresh-button"
                    onClick={() => loadJobs(true)}
                    disabled={refreshing}
                >
                    <RefreshCw
                        size={16}
                        className={refreshing ? "jobs-spinning" : ""}
                    />
                    Refresh
                </button>

            </section>

            {/* SEARCH AND FILTER */}

            <section className="jobs-toolbar">

                <div className="jobs-search-box">
                    <Search size={19} />

                    <input
                        type="search"
                        placeholder="Search work, location or poster..."
                        value={search}
                        onChange={event => setSearch(event.target.value)}
                    />

                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch("")}
                            aria-label="Clear search"
                        >
                            <X size={17} />
                        </button>
                    )}
                </div>

                <div className="jobs-filter-group">
                    <Filter size={17} />

                    <button
                        type="button"
                        className={filter === "all" ? "active" : ""}
                        onClick={() => setFilter("all")}
                    >
                        All
                    </button>

                    <button
                        type="button"
                        className={filter === "open" ? "active" : ""}
                        onClick={() => setFilter("open")}
                    >
                        Open
                    </button>

                    <button
                        type="button"
                        className={filter === "closed" ? "active" : ""}
                        onClick={() => setFilter("closed")}
                    >
                        Closed
                    </button>
                </div>

            </section>

            {/* RESULT COUNT */}

            <div className="jobs-results-heading">
                <div>
                    <h2>Available work</h2>
                    <span>
                        {filteredJobs.length} job
                        {filteredJobs.length === 1 ? "" : "s"} found
                    </span>
                </div>
            </div>

            {/* ERROR */}

            {error && (
                <div className="jobs-error">
                    <AlertCircle size={19} />
                    <span>{error}</span>

                    <button
                        type="button"
                        onClick={() => loadJobs()}
                    >
                        Try again
                    </button>
                </div>
            )}

            {/* LOADING */}

            {loading && (
                <div className="jobs-loading">
                    <span className="jobs-loader" />
                    <p>Loading daily jobs...</p>
                </div>
            )}

            {/* JOB LIST */}

            {!loading && !error && (
                <>
                    {filteredJobs.length > 0 ? (

                        <section className="jobs-grid">

                            {filteredJobs.map(job => (
                                <JobCard
                                    key={job.id || job.created_at + job.title}
                                    job={job}
                                    onViewDetails={setSelectedJob}
                                    onMessage={handleMessage}
                                />
                            ))}

                        </section>

                    ) : (

                        <div className="jobs-empty">

                            <div className="jobs-empty-icon">
                                <BriefcaseBusiness size={30} />
                            </div>

                            <h3>No daily jobs found</h3>

                            <p>
                                {search
                                    ? "Try another search term or change the filter."
                                    : "There are no daily job posts available right now."}
                            </p>

                            {(search || filter !== "all") && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearch("");
                                        setFilter("all");
                                    }}
                                >
                                    Clear filters
                                </button>
                            )}

                        </div>

                    )}
                </>
            )}

            {/* FULL-SCREEN DETAILS */}

            {selectedJob && (
                <JobDetailsModal
                    job={selectedJob}
                    onClose={() => setSelectedJob(null)}
                    onMessage={handleMessage}
                />
            )}

        </main>
    );
}
