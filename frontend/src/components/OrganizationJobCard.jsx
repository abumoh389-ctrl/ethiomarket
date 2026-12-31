
import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { startConversation as defaultStartConversation } from "../services/supabase";

import {
    Building2,
    MapPin,
    CalendarDays,
    Clock,
    FileText,
    GraduationCap,
    Mail,
    Phone,
    MessageCircle,
    ExternalLink,
    X,
    ZoomIn,
    BriefcaseBusiness,
    Send,
    Eye,
} from "lucide-react";

import "./OrganizationJobCard.css";
import NewPostCard from "./NewPostCard";
import SocialActionBar from "./SocialActionBar";

// ============================================
// DATE HELPERS
// ============================================

function getTodayEthiopia() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        timeZone: "Africa/Addis_Ababa",
    }).formatToParts(new Date());

    const year = parts.find((p) => p.type === "year").value;
    const month = parts.find((p) => p.type === "month").value;
    const day = parts.find((p) => p.type === "day").value;

    return `${year}-${month}-${day}`;
}

function formatDate(dateString, options = {}) {
    if (!dateString) return "Not specified";

    const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(dateString);

    const date = dateOnly
        ? (() => {
            const [year, month, day] = dateString.split("-").map(Number);
            return new Date(year, month - 1, day);
        })()
        : new Date(dateString);

    if (Number.isNaN(date.getTime())) return dateString;

    return date.toLocaleDateString("en-ET", {
        year: "numeric",
        month: options.short ? "short" : "long",
        day: "numeric",
    });
}

// ============================================
// MAIN COMPONENT
// ============================================

export default function OrganizationJobCard({
    job,
    startConversation,
}) {
    const navigate = useNavigate();
    const [showDetails, setShowDetails] = useState(false);
    const [showPoster, setShowPoster] = useState(false);
    const [messaging, setMessaging] = useState(false);
    const [messageError, setMessageError] = useState("");
    const [posterScale, setPosterScale] = useState(1);

    const currentJob = job || {};

    // ============================================
    // JOB INFORMATION
    // ============================================

    const organization =
        currentJob.organization_name || "Organization";

    const title =
        currentJob.title || "Job Announcement";

    const description =
        currentJob.description || "";

    const qualifications =
        currentJob.qualifications || "";

    const posterUrl =
        currentJob.poster_url || "";

    const region =
        currentJob.region || "";

    const city =
        currentJob.city || "";

    const location = [city, region]
        .filter(Boolean)
        .join(", ");

    const email =
        currentJob.contact_email || "";

    const phone =
        currentJob.contact_phone || "";

    const applicationMethod =
        currentJob.application_method || "";

    const applicationLink =
        currentJob.application_link || "";

    const deadline =
        currentJob.application_deadline || "";

    // ============================================
    // ANNOUNCEMENT TYPE
    // ============================================

    const postType =
        currentJob.post_type || (posterUrl ? "both" : "text");

    const isImageOnly = postType === "image";
    const isTextOnly = postType === "text";
    const isMixed = postType === "both";

    const hasPoster = Boolean(posterUrl);
    const hasDescription = Boolean(description.trim());
    const hasQualifications = Boolean(qualifications.trim());

    // ============================================
    // DEADLINE STATUS
    // ============================================

    const today = getTodayEthiopia();

    const isExpired = useMemo(() => {
        if (!deadline) return false;

        if (/^\d{4}-\d{2}-\d{2}$/.test(deadline)) {
            return deadline < today;
        }

        const date = new Date(deadline);

        if (Number.isNaN(date.getTime())) return false;

        return date.getTime() < Date.now();
    }, [deadline, today]);

    const formattedDeadline = useMemo(
        () => formatDate(deadline),
        [deadline]
    );

    const formattedPostedDate = useMemo(
        () => formatDate(currentJob.created_at, { short: true }),
        [currentJob.created_at]
    );

    // ============================================
    // APPLICATION LINK
    // ============================================

    const safeApplicationUrl = useMemo(() => {
        if (!applicationLink || applicationMethod !== "online") {
            return "";
        }

        try {
            const url = new URL(applicationLink);

            if (
                url.protocol !== "https:" &&
                url.protocol !== "http:"
            ) {
                return "";
            }

            return url.href;
        } catch {
            return "";
        }
    }, [applicationLink, applicationMethod]);

    const canApply =
        !isExpired && Boolean(safeApplicationUrl);

    const applicationMethodLabel = {
        online: "Online application",
        in_person: "In-person application",
        other: "Other instructions",
    }[applicationMethod] || "Not specified";

    // ============================================
    // MODAL SCROLL CONTROL
    // ============================================

    useEffect(() => {
        if (!showDetails && !showPoster) return;

        const previousOverflow = document.body.style.overflow;

        document.body.style.overflow = "hidden";

        return () => {
            document.body.style.overflow = previousOverflow;
        };
    }, [showDetails, showPoster]);

    // ============================================
    // ESCAPE KEY
    // ============================================

    useEffect(() => {
        if (!showDetails && !showPoster) return;

        const handleKeyDown = (event) => {
            if (event.key === "Escape") {
                if (showPoster) {
                    setShowPoster(false);
                } else {
                    setShowDetails(false);
                    setMessageError("");
                }
            }
        };

        window.addEventListener("keydown", handleKeyDown);

        return () => {
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [showDetails, showPoster]);

    // ============================================
    // OPEN AND CLOSE
    // ============================================

    const openDetails = () => {
        setMessageError("");
        if (currentJob.id) {
            navigate(`/job-opportunities/${currentJob.id}`, {
                state: { announcement: currentJob },
            });
            return;
        }
        setShowDetails(true);
    };

    const closeDetails = () => {
        setShowDetails(false);
        setMessageError("");
    };

    const openPoster = () => {
        if (posterUrl) {
            setPosterScale(1);
            setShowPoster(true);
        }
    };

    const closePoster = () => {
        setShowPoster(false);
    };

    // ============================================
    // MESSAGING
    // ============================================

    const handleMessage = async () => {
        if (!currentJob.publisher_id) {
            setMessageError("Organization account not available.");
            return;
        }

        const startConv =
            typeof startConversation === "function"
                ? startConversation
                : defaultStartConversation;

        try {
            setMessaging(true);
            setMessageError("");

            const result = await startConv({
                otherUserId: currentJob.publisher_id,
                jobId: currentJob.id || null,
            });

            const conversationId =
                result?.conversationId ||
                result?.conversation_id ||
                result?.id ||
                (typeof result === "string" ? result : null);

            if (!conversationId) {
                throw new Error("Could not open the conversation.");
            }

            const params = new URLSearchParams({
                conversation: conversationId,
            });
            if (currentJob.id) {
                params.set("listingType", "organization_job");
                params.set("listingId", currentJob.id);
                params.set("listingTitle", title);
            }

            navigate(`/messages?${params.toString()}`);
        } catch (error) {
            console.error("Organization messaging error:", error);

            setMessageError(
                error?.message || "Unable to start conversation."
            );
        } finally {
            setMessaging(false);
        }
    };

    // ============================================
    // APPLY
    // ============================================

    const handleApply = () => {
        if (!canApply) return;

        window.open(
            safeApplicationUrl,
            "_blank",
            "noopener,noreferrer"
        );
    };

    // ============================================
    // STATUS
    // ============================================

    const renderStatus = () => (
        <span
            className={
                isExpired
                    ? "organization-job-expired"
                    : "organization-job-active"
            }
        >
            {isExpired ? "Expired" : "Active"}
        </span>
    );

    // ============================================
    // ANNOUNCEMENT HEADER
    // ============================================

    const renderPaperHeader = () => (
        <>
            <div className="organization-job-paper-top">
                <div className="organization-job-paper-brand">
                    <div className="organization-job-paper-logo">
                        <Building2 size={17} />
                    </div>

                    <div>
                        <span>OFFICIAL ANNOUNCEMENT</span>
                        <strong>{organization}</strong>
                    </div>
                </div>

                <span className="organization-job-paper-tag">
                    JOB VACANCY
                </span>
            </div>

            <div className="organization-job-paper-accent" />
        </>
    );

    // ============================================
    // ANNOUNCEMENT DETAILS
    // ============================================

    const renderPaperContent = (full = false) => (
        <div className="organization-job-paper-body">
            <span className="organization-job-paper-eyebrow">
                CAREER OPPORTUNITY
            </span>

            <h2>{title}</h2>

            <div className="organization-job-paper-location">
                {location && (
                    <div>
                        <MapPin size={13} />
                        <span>{location}</span>
                    </div>
                )}

                <div>
                    <CalendarDays size={13} />
                    <span>Deadline: {formattedDeadline}</span>
                </div>
            </div>

            {hasDescription && (
                <div className="organization-job-paper-section">
                    <h3>
                        <FileText size={15} />
                        Job Description
                    </h3>

                    <p>{description}</p>
                </div>
            )}

            {hasQualifications && (
                <div className="organization-job-paper-section">
                    <h3>
                        <GraduationCap size={15} />
                        Qualifications and Requirements
                    </h3>

                    <p>{qualifications}</p>
                </div>
            )}

            {full && (
                <div className="organization-job-paper-deadline">
                    <Clock size={15} />

                    <div>
                        <span>APPLICATION DEADLINE</span>
                        <strong>{formattedDeadline}</strong>
                    </div>
                </div>
            )}
        </div>
    );

    const renderPaperFooter = () => (
        <div className="organization-job-paper-footer">
            <span>{organization}</span>
            {renderStatus()}
        </div>
    );

    // ============================================
    // FULL ANNOUNCEMENT MODAL
    // ============================================

    function renderDetails() {
        if (!showDetails) return null;

        return createPortal(
            <div
                className="organization-job-modal-overlay"
                onMouseDown={(event) => {
                    if (event.target === event.currentTarget) {
                        closeDetails();
                    }
                }}
            >
                <section
                    className="organization-job-modal"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Full job announcement"
                >
                    <header className="organization-job-modal-header">
                        <div>
                            <span>ETHIOMARKET JOB ANNOUNCEMENT</span>
                            <h2>{title}</h2>
                        </div>

                        <button
                            type="button"
                            className="organization-job-modal-close"
                            onClick={closeDetails}
                            aria-label="Close announcement"
                        >
                            <X size={20} />
                        </button>
                    </header>

                    <main className="organization-job-modal-body">
                        <div className="organization-job-modal-organization">
                            <Building2 size={20} />

                            <div>
                                <strong>{organization}</strong>

                                {location && (
                                    <span>
                                        <MapPin size={12} />
                                        {location}
                                    </span>
                                )}

                                {formattedPostedDate && (
                                    <span>
                                        <CalendarDays size={12} />
                                        Published {formattedPostedDate}
                                    </span>
                                )}
                            </div>
                        </div>

                        {hasPoster && (
                            <button
                                type="button"
                                className="organization-job-modal-poster"
                                onClick={openPoster}
                                aria-label="Zoom announcement poster"
                            >
                                <img
                                    src={posterUrl}
                                    alt={`${organization} job announcement`}
                                />

                                <span>
                                    <ZoomIn size={14} />
                                    Tap to enlarge poster
                                </span>
                            </button>
                        )}

                        {!isImageOnly && (
                            <article className="organization-job-paper organization-job-paper-full">
                                {renderPaperHeader()}
                                {renderPaperContent(true)}
                                {renderPaperFooter()}
                            </article>
                        )}

                        {isImageOnly && (
                            <section className="organization-job-detail-section">
                                <h3>
                                    <BriefcaseBusiness size={16} />
                                    Announcement Information
                                </h3>

                                <div className="organization-job-detail-status">
                                    <span>Organization</span>
                                    <strong>{organization}</strong>
                                </div>

                                <div className="organization-job-detail-status">
                                    <span>Position</span>
                                    <strong>{title}</strong>
                                </div>

                                {location && (
                                    <div className="organization-job-detail-status">
                                        <span>Location</span>
                                        <strong>{location}</strong>
                                    </div>
                                )}

                                <div className="organization-job-detail-status">
                                    <span>Deadline</span>
                                    <strong>{formattedDeadline}</strong>
                                </div>

                                <div className="organization-job-detail-status">
                                    <span>Status</span>
                                    <strong className={isExpired ? "is-expired" : "is-active"}>
                                        {isExpired
                                            ? "Expired"
                                            : "Accepting Applications"}
                                    </strong>
                                </div>
                            </section>
                        )}

                        <section className="organization-job-detail-section">
                            <h3>
                                <Send size={16} />
                                How to Apply
                            </h3>

                            <div className="organization-job-detail-status">
                                <span>Application method</span>
                                <strong>{applicationMethodLabel}</strong>
                            </div>

                            {applicationMethod === "online" && (
                                <>
                                    {canApply ? (
                                        <>
                                            <p>
                                                Apply using the organization's
                                                official online application link.
                                            </p>

                                            <button
                                                type="button"
                                                className="organization-job-apply-link"
                                                onClick={handleApply}
                                            >
                                                Apply for this Job
                                                <ExternalLink size={14} />
                                            </button>
                                        </>
                                    ) : (
                                        <span className="organization-job-apply-disabled">
                                            {isExpired
                                                ? "The application deadline has passed."
                                                : "The online application link is unavailable."}
                                        </span>
                                    )}
                                </>
                            )}

                            {applicationMethod === "in_person" && (
                                <p>
                                    Applicants should apply in person
                                    according to the organization's
                                    instructions.
                                </p>
                            )}

                            {applicationMethod === "other" && (
                                <p>
                                    {applicationLink ||
                                        "Please contact the organization for application instructions."}
                                </p>
                            )}

                            {!applicationMethod && (
                                <span className="organization-job-apply-disabled">
                                    No application instructions provided.
                                </span>
                            )}

                            {isExpired && (
                                <span className="organization-job-apply-disabled">
                                    This announcement has expired.
                                </span>
                            )}
                        </section>

                        <section className="organization-job-contact-section">
                            <div className="organization-job-contact-heading">
                                <div>
                                    <span>GET IN TOUCH</span>
                                    <h3>Contact Organization</h3>
                                </div>

                                <MessageCircle size={21} />
                            </div>

                            <div className="organization-job-contact-list">
                                {email && (
                                    <a
                                        href={`mailto:${email}`}
                                        className="organization-job-contact-item"
                                    >
                                        <span className="organization-job-contact-icon">
                                            <Mail size={17} />
                                        </span>

                                        <span>
                                            <small>Email Address</small>
                                            <strong>{email}</strong>
                                        </span>

                                        <ExternalLink size={14} />
                                    </a>
                                )}

                                {phone && (
                                    <a
                                        href={`tel:${phone}`}
                                        className="organization-job-contact-item"
                                    >
                                        <span className="organization-job-contact-icon">
                                            <Phone size={17} />
                                        </span>

                                        <span>
                                            <small>Phone Number</small>
                                            <strong>{phone}</strong>
                                        </span>

                                        <ExternalLink size={14} />
                                    </a>
                                )}

                                {currentJob.publisher_id && (
                                    <button
                                        type="button"
                                        className="organization-job-contact-item organization-job-message-button"
                                        onClick={handleMessage}
                                        disabled={messaging}
                                    >
                                        <span className="organization-job-contact-icon">
                                            <MessageCircle size={17} />
                                        </span>

                                        <span>
                                            <small>EthioMarket Messaging</small>
                                            <strong>
                                                {messaging
                                                    ? "Opening conversation..."
                                                    : "Message Organization"}
                                            </strong>
                                        </span>

                                        <ExternalLink size={14} />
                                    </button>
                                )}
                            </div>

                            {messageError && (
                                <p className="organization-job-no-contact">
                                    {messageError}
                                </p>
                            )}

                            {!email && !phone && !currentJob.publisher_id && (
                                <p className="organization-job-no-contact">
                                    No contact information is available.
                                </p>
                            )}
                        </section>
                    </main>

                    <footer className="organization-job-modal-footer">
                        <button
                            type="button"
                            onClick={closeDetails}
                        >
                            Close Announcement
                        </button>
                    </footer>
                </section>
            </div>,
            document.body
        );
    }

    // ============================================
    // FULLSCREEN POSTER VIEWER
    // ============================================

    function renderPosterViewer() {
        if (!showPoster || !posterUrl) return null;

        return createPortal(
            <div
                className="organization-job-fullscreen"
                onClick={closePoster}
                role="presentation"
            >
                <button
                    type="button"
                    className="organization-job-fullscreen-close"
                    onClick={(event) => {
                        event.stopPropagation();
                        closePoster();
                    }}
                    aria-label="Close poster"
                >
                    <X size={22} />
                </button>

                <div className="organization-job-fullscreen-controls">
                    <button type="button" onClick={(event) => { event.stopPropagation(); setPosterScale((value) => Math.max(.5, value - .25)); }} aria-label="Zoom out">−</button>
                    <button type="button" onClick={(event) => { event.stopPropagation(); setPosterScale(1); }} aria-label="Reset zoom">{Math.round(posterScale * 100)}%</button>
                    <button type="button" onClick={(event) => { event.stopPropagation(); setPosterScale((value) => Math.min(3, value + .25)); }} aria-label="Zoom in">+</button>
                </div>

                <div className="organization-job-fullscreen-scroll">
                    <img
                        src={posterUrl}
                        alt={`${organization} full announcement poster`}
                        style={{ transform: `scale(${posterScale})` }}
                        onClick={(event) => event.stopPropagation()}
                    />
                </div>
            </div>,
            document.body
        );
    }

    // ============================================
    // NO JOB
    // ============================================

    if (!job) return null;

    // ============================================
    // UNIFIED HOME PAGE CARD
    // ALL THREE ANNOUNCEMENT TYPES USE SAME LAYOUT
    // ============================================

    return (
        <>
            {/* Entrance animation and temporary NEW badge wrap the
                announcement card without altering its real fields. */}
            <NewPostCard
                itemId={currentJob.id}
                createdAt={currentJob.created_at}
                className="organization-job-card-newpost"
            >
                <article
                className={`organization-job-card ${isTextOnly ? "organization-job-text-card" : ""
                    }`}
            >
                {/* POSTER PREVIEW */}

                {hasPoster ? (
                    <div className="organization-job-image">
                        <button
                            type="button"
                            className="organization-job-image-button"
                            onClick={openPoster}
                            aria-label="View full announcement poster"
                        >
                            <img
                                src={posterUrl}
                                alt={`${organization} job announcement`}
                                loading="lazy"
                            />
                        </button>

                        <span className="organization-job-image-label">
                            <ZoomIn size={12} />
                            View Poster
                        </span>
                    </div>
                ) : (
                    <div className="organization-job-image organization-job-no-poster">
                        <div className="organization-job-no-poster-content">
                            <FileText size={32} />
                            <strong>JOB ANNOUNCEMENT</strong>
                            <span>Official opportunity</span>
                        </div>
                    </div>
                )}

                {/* CARD CONTENT */}

                <div className="organization-job-content">
                    <div className="organization-job-heading">
                        <div className="organization-job-icon">
                            <Building2 size={17} />
                        </div>

                        <div className="organization-job-heading-text">
                            <strong className="organization-job-organization">
                                {organization}
                            </strong>

                            {location && (
                                <span className="organization-job-location">
                                    <MapPin size={11} />
                                    {location}
                                </span>
                            )}
                        </div>
                    </div>

                    <h3 className="organization-job-title">
                        {title}
                    </h3>

                    {/* DESCRIPTION */}

                    {hasDescription && (
                        <p className="organization-job-description">
                            {description}
                        </p>
                    )}

                    {/* QUALIFICATIONS */}

                    {hasQualifications && (
                        <div className="organization-job-qualification">
                            <h4>
                                <GraduationCap size={13} />
                                Qualifications
                            </h4>

                            <p>{qualifications}</p>
                        </div>
                    )}

                    {/* DEADLINE */}

                    <div className="organization-job-deadline">
                        <CalendarDays size={15} />

                        <div>
                            <span>Application deadline</span>
                            <strong>{formattedDeadline}</strong>
                        </div>

                        {renderStatus()}
                    </div>

                    {/* DIRECT CONTACT ACTIONS */}

                    {(phone || email || currentJob.publisher_id) && (
                        <div className="organization-job-card-contact">
                            {phone && (
                                <a
                                    href={`tel:${phone}`}
                                    className="organization-job-call-button"
                                    aria-label={`Call ${organization}`}
                                >
                                    <Phone size={15} />
                                    <span>Call</span>
                                </a>
                            )}

                            {email && (
                                <a
                                    href={`mailto:${email}`}
                                    className="organization-job-email-button"
                                    aria-label={`Email ${organization}`}
                                >
                                    <Mail size={15} />
                                    <span>Email</span>
                                </a>
                            )}

                            {currentJob.publisher_id && (
                                <button
                                    type="button"
                                    className="organization-job-message-card-button"
                                    onClick={handleMessage}
                                    disabled={messaging}
                                >
                                    <MessageCircle size={15} />
                                    <span>
                                        {messaging ? "Opening..." : "Message"}
                                    </span>
                                </button>
                            )}
                        </div>
                    )}

                    {messageError && (
                        <p className="organization-job-card-message-error">
                            {messageError}
                        </p>
                    )}

                    <SocialActionBar
                        initialLikes={currentJob.likes ?? 0}
                        initialViews={currentJob.views ?? 0}
                        compact
                    />

                    {/* FULL ANNOUNCEMENT BUTTON */}

                    <button
                        type="button"
                        className="organization-job-action"
                        onClick={openDetails}
                    >
                        <span>View Full Announcement</span>
                        <Eye size={15} />
                    </button>
                </div>
            </article>
            </NewPostCard>

            {/* PORTALS */}

            {renderDetails()}
            {renderPosterViewer()}
        </>
    );
}
