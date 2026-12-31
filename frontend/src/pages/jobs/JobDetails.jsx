import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { createPortal } from "react-dom";
import {
    ArrowLeft,
    BadgeCheck,
    Building2,
    MapPin,
    CalendarDays,
    FileText,
    GraduationCap,
    Mail,
    Phone,
    MessageCircle,
    Share2,
    Bookmark,
    ExternalLink,
    X,
    ZoomIn,
    AlertCircle,
    Loader2,
} from "lucide-react";
import { supabase, getSignedImage, startConversation } from "../../services/supabase";
import useAuth from "../../hooks/useAuth";
import useViewTracking from "../../hooks/useViewTracking";
import "./JobDetails.css";

// ============================================
// ETHIOPIAN MONTHS
// ============================================

const ETHIOPIAN_MONTHS = [
    "Meskerem / መስከረም",
    "Tikimt / ጥቅምት",
    "Hidar / ኅዳር",
    "Tahsas / ታኅሣሥ",
    "Tir / ጥር",
    "Yekatit / የካቲት",
    "Megabit / መጋቢት",
    "Miyazia / ሚያዝያ",
    "Ginbot / ግንቦት",
    "Sene / ሰኔ",
    "Hamle / ሐምሌ",
    "Nehase / ነሐሴ",
    "Pagume / ጳጉሜ",
];

function formatEthiopianDate(date) {
    if (!date || !date.day || !date.month || !date.year) return null;
    const month = ETHIOPIAN_MONTHS[Number(date.month) - 1];
    if (!month) return null;
    return `${date.day} ${month} ${date.year}`;
}

function formatGregorianDate(dateString) {
    if (!dateString) return null;
    try {
        return new Date(dateString).toLocaleDateString("en-ET", {
            year: "numeric", month: "long", day: "numeric",
        });
    } catch {
        return dateString;
    }
}

function getApplicationMethodLabel(method) {
    return { online: "Online Application", in_person: "In-Person Application", other: "Other Instructions" }[method] || "Not specified";
}

function getPostTypeLabel(postType) {
    return { image: "Poster Image Only", text: "Text Announcement", both: "Text + Poster" }[postType] || "Organization Announcement";
}

// ============================================
// MAIN COMPONENT
// ============================================

export default function JobDetails() {
    const location = useLocation();
    const navigate = useNavigate();
    const { id } = useParams();
    const { user } = useAuth();

    // State.announcement may come from navigation (preview flow) or we load from DB
    const [announcement, setAnnouncement] = useState(location.state?.announcement || null);
    const [loading, setLoading] = useState(!location.state?.announcement);
    const [loadError, setLoadError] = useState("");
    const [posterPreview, setPosterPreview] = useState("");
    const [fullscreenPoster, setFullscreenPoster] = useState(false);
    const [posterScale, setPosterScale] = useState(1);
    const [orgProfile, setOrgProfile] = useState(null);
    const [orgLogoUrl, setOrgLogoUrl] = useState("");
    const [messaging, setMessaging] = useState(false);
    const [actionFeedback, setActionFeedback] = useState("");
    const [saved, setSaved] = useState(false);

    useViewTracking("organization_job", announcement?.id || id);

    // ==========================================
    // LOAD FROM DATABASE WHEN NO NAVIGATION STATE
    // ==========================================

    useEffect(() => {
        if (announcement) return; // already have data from navigation state
        if (!id) { setLoadError("No announcement ID provided."); setLoading(false); return; }

        let active = true;

        async function fetchAnnouncement() {
            setLoading(true);
            setLoadError("");
            try {
                const { data, error } = await supabase
                    .from("job_posts")
                    .select("*")
                    .eq("id", id)
                    .single();

                if (error) throw error;
                if (!data) throw new Error("Announcement not found.");
                if (active) setAnnouncement(data);
            } catch (err) {
                if (active) setLoadError(err.message || "Could not load this announcement.");
            } finally {
                if (active) setLoading(false);
            }
        }

        fetchAnnouncement();
        return () => { active = false; };
    }, [id, announcement]);

    // ==========================================
    // LOAD ORGANIZATION PROFILE & LOGO
    // ==========================================

    useEffect(() => {
        const publisherId = announcement?.publisher_id;
        if (!publisherId) {
            setOrgProfile(null);
            setOrgLogoUrl("");
            return;
        }
        let active = true;
        async function fetchOrgProfile() {
            try {
                const { data } = await supabase
                    .from("profiles")
                    .select("id, full_name, avatar_path, is_verified, city, region")
                    .eq("id", publisherId)
                    .maybeSingle();
                if (!active || !data) return;
                setOrgProfile(data);
                if (data.avatar_path) {
                    const signed = await getSignedImage("avatars", data.avatar_path);
                    if (active && signed) setOrgLogoUrl(signed);
                }
            } catch {
                // Keep fallback icon
            }
        }
        fetchOrgProfile();
        return () => { active = false; };
    }, [announcement?.publisher_id]);

    useEffect(() => {
        if (!user?.id || !announcement?.id) return;
        supabase
            .from("saves")
            .select("id")
            .eq("user_id", user.id)
            .eq("item_type", "organization_job")
            .eq("item_id", announcement.id)
            .maybeSingle()
            .then(({ data }) => setSaved(Boolean(data)))
            .catch(() => {});
    }, [user?.id, announcement?.id]);

    // ==========================================
    // POSTER PREVIEW — handle both File objects
    // (from navigation state) and stored URLs
    // ==========================================

    useEffect(() => {
        if (!announcement) { setPosterPreview(""); return; }

        // poster_url is a stored URL from Supabase Storage
        if (announcement.poster_url) {
            setPosterPreview(announcement.poster_url);
            return;
        }

        // poster is a File object passed from the posting preview
        if (announcement.poster instanceof File) {
            const url = URL.createObjectURL(announcement.poster);
            setPosterPreview(url);
            return () => URL.revokeObjectURL(url);
        }

        setPosterPreview("");
    }, [announcement]);

    // ==========================================
    // ESCAPE KEY FOR FULLSCREEN
    // ==========================================

    useEffect(() => {
        if (!fullscreenPoster) return;
        const handler = (e) => { if (e.key === "Escape") setFullscreenPoster(false); };
        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, [fullscreenPoster]);

    useEffect(() => {
        if (fullscreenPoster) {
            document.body.style.overflow = "hidden";
            return () => { document.body.style.overflow = ""; };
        }
    }, [fullscreenPoster]);

    // ==========================================
    // LOADING STATE
    // ==========================================

    if (loading) {
        return (
            <div className="organization-details-loading">
                <Loader2 size={34} className="spin-icon" />
                <p>Loading announcement…</p>
            </div>
        );
    }

    if (loadError) {
        return (
            <div className="organization-details-empty">
                <div className="organization-details-empty-card">
                    <AlertCircle size={40} style={{ color: "#dc2626", marginBottom: 12 }} />
                    <h2>Could Not Load Announcement</h2>
                    <p>{loadError}</p>
                    <button type="button" onClick={() => navigate(-1)}>Go Back</button>
                </div>
            </div>
        );
    }

    if (!announcement) {
        return (
            <div className="organization-details-empty">
                <div className="organization-details-empty-card">
                    <h2>Announcement Not Found</h2>
                    <p>This announcement is not available or may have been removed.</p>
                    <button type="button" onClick={() => navigate(-1)}>Go Back</button>
                </div>
            </div>
        );
    }

    // ==========================================
    // DESTRUCTURE ANNOUNCEMENT FIELDS
    // ==========================================

    const {
        organization_name,
        title,
        description,
        qualifications,
        application_method,
        application_link,
        contact_email,
        contact_phone,
        application_deadline,
        application_deadline_ethiopian,
        post_type,
        region,
        city,
        created_at,
        status,
    } = announcement;

    const location_text = [city, region].filter(Boolean).join(", ");
    const isExpired = (() => {
        if (!application_deadline) return false;
        try { return new Date(application_deadline) < new Date(); } catch { return false; }
    })();

    const safeApplicationUrl = (() => {
        if (application_method !== "online" || !application_link) return "";
        try {
            const u = new URL(application_link);
            return (u.protocol === "https:" || u.protocol === "http:") ? u.href : "";
        } catch { return ""; }
    })();

    // ==========================================
    // FULLSCREEN POSTER VIEWER PORTAL
    // ==========================================

    function renderPosterFullscreen() {
        if (!fullscreenPoster || !posterPreview) return null;
        return createPortal(
            <div
                className="jd-fullscreen-overlay"
                onClick={() => setFullscreenPoster(false)}
                role="presentation"
            >
                <button
                    type="button"
                    className="jd-fullscreen-close"
                    onClick={(e) => { e.stopPropagation(); setFullscreenPoster(false); }}
                    aria-label="Close poster"
                >
                    <X size={22} />
                </button>
                <div className="jd-fullscreen-controls">
                    <button type="button" onClick={(e) => { e.stopPropagation(); setPosterScale(s => Math.max(0.5, s - 0.25)); }}>−</button>
                    <button type="button" onClick={(e) => { e.stopPropagation(); setPosterScale(1); }}>{Math.round(posterScale * 100)}%</button>
                    <button type="button" onClick={(e) => { e.stopPropagation(); setPosterScale(s => Math.min(4, s + 0.25)); }}>+</button>
                </div>
                <div className="jd-fullscreen-scroll" onClick={(e) => e.stopPropagation()}>
                    <img
                        src={posterPreview}
                        alt={`${organization_name} announcement poster`}
                        style={{ transform: `scale(${posterScale})`, transformOrigin: "center" }}
                    />
                </div>
            </div>,
            document.body
        );
    }

    // ==========================================
    // PAGE RENDER
    // ==========================================

    return (
        <div className="organization-details-page">
            <div className="organization-details-container">

                {/* BACK */}
                <button
                    type="button"
                    className="organization-details-back"
                    onClick={() => navigate(-1)}
                >
                    <ArrowLeft size={16} />
                    Back
                </button>

                {/* ── ORGANIZATION IDENTITY ── */}
                <div className="jd-org-identity">
                    <div className="jd-org-logo" style={{ overflow: "hidden" }}>
                        {orgLogoUrl ? (
                            <img
                                src={orgLogoUrl}
                                alt={organization_name || "Organization logo"}
                                style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            />
                        ) : (
                            <Building2 size={22} />
                        )}
                    </div>
                    <div className="jd-org-info">
                        <span className="jd-org-label">OFFICIAL ANNOUNCEMENT</span>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                            {announcement.publisher_id ? (
                                <Link
                                    to={`/profile/${announcement.publisher_id}`}
                                    className="jd-org-name"
                                    style={{ textDecoration: "none", color: "inherit" }}
                                >
                                    {organization_name || orgProfile?.full_name || "Organization"}
                                </Link>
                            ) : (
                                <strong className="jd-org-name">
                                    {organization_name || "Organization"}
                                </strong>
                            )}
                            {orgProfile?.is_verified && (
                                <BadgeCheck size={16} style={{ color: "#087f5b", flexShrink: 0 }} title="Verified organization" />
                            )}
                        </div>
                        {(location_text || orgProfile?.city || orgProfile?.region) && (
                            <span className="jd-org-location">
                                <MapPin size={12} /> {location_text || [orgProfile?.city, orgProfile?.region].filter(Boolean).join(", ")}
                            </span>
                        )}
                    </div>
                    <div className="jd-status-badge">
                        <span className={isExpired ? "jd-expired" : "jd-active"}>
                            {isExpired ? "Expired" : "Active"}
                        </span>
                        <span className="jd-post-type-badge">{getPostTypeLabel(post_type)}</span>
                    </div>
                </div>

                {/* ── QUICK ACTIONS (PROFILE / MESSAGE / SAVE / SHARE) ── */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
                    {announcement.publisher_id && (
                        <Link
                            to={`/profile/${announcement.publisher_id}`}
                            className="organization-details-back"
                            style={{ marginBottom: 0, textDecoration: "none" }}
                        >
                            <Building2 size={15} /> Organization Profile
                        </Link>
                    )}
                    {announcement.publisher_id && (
                        <button
                            type="button"
                            className="organization-details-back"
                            style={{ marginBottom: 0 }}
                            disabled={messaging}
                            onClick={async () => {
                                if (!user) {
                                    navigate("/login", { state: { from: location.pathname } });
                                    return;
                                }
                                try {
                                    setMessaging(true);
                                    const convId = await startConversation({
                                        otherUserId: announcement.publisher_id,
                                        jobId: announcement.id || null,
                                    });
                                    const idStr = convId?.conversationId || convId?.id || convId;
                                    const params = new URLSearchParams({ conversation: idStr });
                                    if (announcement.id) {
                                        params.set("listingType", "organization_job");
                                        params.set("listingId", announcement.id);
                                        params.set("listingTitle", title || organization_name || "Job");
                                    }
                                    navigate(`/messages?${params.toString()}`);
                                } catch (err) {
                                    setActionFeedback(err.message || "Could not start conversation.");
                                } finally {
                                    setMessaging(false);
                                }
                            }}
                        >
                            <MessageCircle size={15} /> {messaging ? "Opening…" : "Message Organization"}
                        </button>
                    )}
                    {announcement.id && (
                        <button
                            type="button"
                            className="organization-details-back"
                            style={{ marginBottom: 0 }}
                            onClick={async () => {
                                if (!user) {
                                    navigate("/login", { state: { from: location.pathname } });
                                    return;
                                }
                                try {
                                    if (saved) {
                                        await supabase
                                            .from("saves")
                                            .delete()
                                            .eq("user_id", user.id)
                                            .eq("item_type", "organization_job")
                                            .eq("item_id", announcement.id);
                                        setSaved(false);
                                        setActionFeedback("Removed from saved.");
                                    } else {
                                        await supabase.from("saves").insert({
                                            user_id: user.id,
                                            item_type: "organization_job",
                                            item_id: announcement.id,
                                        });
                                        setSaved(true);
                                        setActionFeedback("Saved announcement.");
                                    }
                                } catch {
                                    setActionFeedback("Could not update saved status.");
                                }
                            }}
                        >
                            <Bookmark size={15} /> {saved ? "Saved" : "Save"}
                        </button>
                    )}
                    <button
                        type="button"
                        className="organization-details-back"
                        style={{ marginBottom: 0 }}
                        onClick={async () => {
                            const url = window.location.href;
                            if (navigator.share) {
                                try {
                                    await navigator.share({ title: title || organization_name, url });
                                    return;
                                } catch {
                                    // fallback to clipboard
                                }
                            }
                            await navigator.clipboard?.writeText(url);
                            setActionFeedback("Link copied to clipboard.");
                        }}
                    >
                        <Share2 size={15} /> Share
                    </button>
                </div>
                {actionFeedback && (
                    <p style={{ fontSize: 12, color: "#087f5b", margin: "0 0 12px" }}>{actionFeedback}</p>
                )}

                {/* ── JOB TITLE ── */}
                {title && (
                    <header className="jd-title-block">
                        <span className="jd-eyebrow">CAREER OPPORTUNITY</span>
                        <h1 className="jd-title">{title}</h1>
                    </header>
                )}

                {/* ── META ROW ── */}
                <div className="jd-meta-row">
                    {application_deadline && (
                        <div className="jd-meta-item">
                            <CalendarDays size={14} />
                            <div>
                                <span>Deadline</span>
                                <strong>{formatGregorianDate(application_deadline) || application_deadline}</strong>
                            </div>
                        </div>
                    )}
                    {application_deadline_ethiopian && formatEthiopianDate(application_deadline_ethiopian) && (
                        <div className="jd-meta-item">
                            <CalendarDays size={14} />
                            <div>
                                <span>Ethiopian Calendar</span>
                                <strong>{formatEthiopianDate(application_deadline_ethiopian)}</strong>
                            </div>
                        </div>
                    )}
                    {created_at && (
                        <div className="jd-meta-item">
                            <CalendarDays size={14} />
                            <div>
                                <span>Published</span>
                                <strong>{formatGregorianDate(created_at)}</strong>
                            </div>
                        </div>
                    )}
                </div>

                {/* ── POSTER IMAGE ── */}
                {post_type !== "text" && (
                    <section className="jd-section">
                        <h2>
                            <FileText size={16} />
                            Official Announcement Poster
                        </h2>
                        {posterPreview ? (
                            <div className="jd-poster-wrapper">
                                <img
                                    src={posterPreview}
                                    alt={`${organization_name} announcement poster`}
                                    className="jd-poster-img"
                                />
                                <button
                                    type="button"
                                    className="jd-poster-zoom"
                                    onClick={() => { setPosterScale(1); setFullscreenPoster(true); }}
                                >
                                    <ZoomIn size={14} /> View Full Poster
                                </button>
                            </div>
                        ) : (
                            <p className="jd-muted">Poster image is not available for this announcement.</p>
                        )}
                    </section>
                )}

                {/* ── DESCRIPTION ── */}
                {post_type !== "image" && description?.trim() && (
                    <section className="jd-section">
                        <h2>
                            <FileText size={16} />
                            Job Description
                        </h2>
                        <p className="jd-body-text">{description}</p>
                    </section>
                )}

                {/* ── QUALIFICATIONS ── */}
                {post_type !== "image" && qualifications?.trim() && (
                    <section className="jd-section">
                        <h2>
                            <GraduationCap size={16} />
                            Qualifications &amp; Requirements
                        </h2>
                        <p className="jd-body-text">{qualifications}</p>
                    </section>
                )}

                {/* ── APPLICATION INFORMATION ── */}
                <section className="jd-section">
                    <h2>
                        <FileText size={16} />
                        How to Apply
                    </h2>

                    <div className="jd-info-grid">
                        <div className="jd-info-row">
                            <span>Application Method</span>
                            <strong>{getApplicationMethodLabel(application_method)}</strong>
                        </div>
                        {application_deadline && (
                            <div className="jd-info-row">
                                <span>Deadline</span>
                                <strong className={isExpired ? "jd-expired-text" : ""}>
                                    {isExpired ? "⚠ Expired — " : ""}{formatGregorianDate(application_deadline) || application_deadline}
                                </strong>
                            </div>
                        )}
                    </div>

                    {application_method === "online" && (
                        safeApplicationUrl && !isExpired ? (
                            <a
                                href={safeApplicationUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="jd-apply-btn"
                            >
                                Apply Online <ExternalLink size={14} />
                            </a>
                        ) : (
                            <p className="jd-apply-disabled">
                                {isExpired ? "The application deadline has passed." : "The online application link is not available."}
                            </p>
                        )
                    )}

                    {application_method === "in_person" && (
                        <p className="jd-instructions">{application_link || "Please apply in person according to the organization's instructions."}</p>
                    )}

                    {application_method === "other" && application_link && (
                        <p className="jd-instructions">{application_link}</p>
                    )}
                </section>

                {/* ── CONTACT ── */}
                {(contact_email || contact_phone) && (
                    <section className="jd-section jd-contact-section">
                        <h2>Contact Organization</h2>
                        <div className="jd-contact-list">
                            {contact_email && (
                                <a href={`mailto:${contact_email}`} className="jd-contact-item">
                                    <span className="jd-contact-icon"><Mail size={17} /></span>
                                    <span>
                                        <small>Email Address</small>
                                        <strong>{contact_email}</strong>
                                    </span>
                                    <ExternalLink size={13} />
                                </a>
                            )}
                            {contact_phone && (
                                <a href={`tel:${contact_phone}`} className="jd-contact-item">
                                    <span className="jd-contact-icon"><Phone size={17} /></span>
                                    <span>
                                        <small>Phone Number</small>
                                        <strong>{contact_phone}</strong>
                                    </span>
                                    <ExternalLink size={13} />
                                </a>
                            )}
                        </div>
                    </section>
                )}

                {/* ── FOOTER ── */}
                <footer className="organization-details-footer">
                    <strong>{organization_name}</strong>
                    <p>Please follow the application instructions and submit before the deadline.</p>
                </footer>

            </div>

            {/* FULLSCREEN POSTER PORTAL */}
            {renderPosterFullscreen()}
        </div>
    );
}
