
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "../../services/supabase";
import useViewTracking from "../../hooks/useViewTracking";
import "./DailyJobDetails.css";

// ============================================
// ETHIOPIAN DATE FORMAT
// ============================================

const ethiopianDateFormatter = new Intl.DateTimeFormat(
    "en-u-ca-ethiopic-nu-latn",
    {
        year: "numeric",
        month: "long",
        day: "numeric",
        timeZone: "Africa/Addis_Ababa",
    }
);

function formatEthiopianDate(dateValue) {
    if (!dateValue) return "Not provided";

    const date = new Date(`${dateValue}T12:00:00`);

    if (Number.isNaN(date.getTime())) {
        return "Invalid date";
    }

    return ethiopianDateFormatter.format(date);
}

// ============================================
// TIME FORMAT
// ============================================

function formatTime(timeValue) {
    if (!timeValue) return "Not provided";

    const [hours, minutes] = timeValue.split(":");

    const date = new Date();
    date.setHours(Number(hours), Number(minutes), 0, 0);

    return date.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
    });
}

// ============================================
// PAYMENT FORMAT
// ============================================

function formatPayment(amount) {
    if (amount === null || amount === undefined) {
        return "Not specified";
    }

    return `${Number(amount).toLocaleString()} ETB`;
}

// ============================================
// MAIN COMPONENT
// ============================================

export default function DailyJobDetails() {

    const { id } = useParams();

    useViewTracking("daily_job", id);

    const [job, setJob] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // ========================================
    // FETCH DAILY JOB
    // ========================================

    useEffect(() => {

        let isMounted = true;

        async function fetchDailyJob() {

            setLoading(true);
            setError("");
            setJob(null);

            if (!id) {
                setError("Daily job ID was not provided.");
                setLoading(false);
                return;
            }

            try {

                const { data, error: fetchError } = await supabase
                    .from("jobs")
                    .select(`
                        id,
                        user_id,
                        title,
                        description,
                        region,
                        city,
                        location_detail,
                        start_date,
                        deadline_date,
                        start_time,
                        duration_text,
                        workers_needed,
                        budget_etb,
                        budget_negotiable,
                        contact_phone,
                        job_status
                    `)
                    .eq("id", id)
                    .single();

                if (fetchError) {
                    throw fetchError;
                }

                if (isMounted) {
                    setJob(data);
                }

            } catch (err) {

                console.error("Daily job details error:", err);

                if (isMounted) {
                    setError(
                        err.code === "PGRST116"
                            ? "This daily job could not be found."
                            : err.message || "Could not load daily job details."
                    );
                }

            } finally {

                if (isMounted) {
                    setLoading(false);
                }

            }
        }

        fetchDailyJob();

        return () => {
            isMounted = false;
        };

    }, [id]);

    // ========================================
    // LOADING
    // ========================================

    if (loading) {
        return (
            <div className="daily-details-center">
                <div className="daily-details-spinner"></div>
                <p>Loading daily job details...</p>
            </div>
        );
    }

    // ========================================
    // ERROR
    // ========================================

    if (error) {
        return (
            <div className="daily-details-center">
                <div className="daily-details-error">
                    <h2>Unable to Load Job</h2>
                    <p>{error}</p>
                </div>
            </div>
        );
    }

    // ========================================
    // JOB NOT FOUND
    // ========================================

    if (!job) {
        return (
            <div className="daily-details-center">
                <h2>Daily Job Not Found</h2>
            </div>
        );
    }

    const isOpen = job.job_status === "open";

    // ========================================
    // MAIN UI
    // ========================================

    return (

        <div className="daily-details-page">

            <div className="daily-details-container">

                {/* HEADER */}

                <header className="daily-details-header">

                    <div className="daily-details-heading">

                        <span className="daily-details-category">
                            DAILY JOB / የዕለት ሥራ
                        </span>

                        <h1>{job.title}</h1>

                        <p className="daily-details-location">
                            <span>📍</span>

                            {[
                                job.location_detail,
                                job.city,
                                job.region
                            ].filter(Boolean).join(", ")}
                        </p>

                    </div>

                    <span
                        className={`daily-details-status ${isOpen ? "open" : "closed"
                            }`}
                    >
                        {job.job_status || "Unknown"}
                    </span>

                </header>

                {/* WORK DESCRIPTION */}

                <section className="daily-details-section">

                    <h2>Work Description / የሥራ መግለጫ</h2>

                    <p className="daily-details-description">
                        {job.description}
                    </p>

                </section>

                {/* LOCATION */}

                <section className="daily-details-section">

                    <h2>Work Location / የሥራ ቦታ</h2>

                    <div className="daily-details-grid">

                        <InfoItem
                            label="Region / ክልል"
                            value={job.region || "Not provided"}
                        />

                        <InfoItem
                            label="City / Area / ከተማ"
                            value={job.city}
                        />

                        <InfoItem
                            label="Specific Location / የተለየ ቦታ"
                            value={job.location_detail || "Not provided"}
                        />

                    </div>

                </section>

                {/* DATE AND TIME */}

                <section className="daily-details-section">

                    <h2>Date and Time / ቀን እና ሰዓት</h2>

                    <div className="daily-details-grid">

                        <InfoItem
                            label="Work Date / የሥራ ቀን"
                            value={formatEthiopianDate(job.start_date)}
                        />

                        <InfoItem
                            label="Application Deadline / የመጨረሻ ቀን"
                            value={formatEthiopianDate(job.deadline_date)}
                        />

                        <InfoItem
                            label="Starting Time / የመጀመሪያ ሰዓት"
                            value={formatTime(job.start_time)}
                        />

                        <InfoItem
                            label="Work Duration / የሥራ ቆይታ"
                            value={job.duration_text}
                        />

                    </div>

                </section>

                {/* WORKERS AND PAYMENT */}

                <section className="daily-details-section">

                    <h2>Workers and Payment / ሠራተኞች እና ክፍያ</h2>

                    <div className="daily-details-grid">

                        <InfoItem
                            label="Workers Needed / የሠራተኞች ብዛት"
                            value={`${job.workers_needed} worker(s)`}
                        />

                        <InfoItem
                            label="Payment per Worker / ለአንድ ሠራተኛ"
                            value={formatPayment(job.budget_etb)}
                        />

                        <InfoItem
                            label="Payment Negotiable / ክፍያ ድርድር"
                            value={
                                job.budget_negotiable
                                    ? "Yes / አዎ"
                                    : "No / አይ"
                            }
                        />

                    </div>

                </section>

                {/* CONTACT */}

                <section className="daily-details-section">

                    <h2>Contact Information / የመገናኛ መረጃ</h2>

                    {job.contact_phone ? (

                        <div className="daily-details-contact">

                            <div>
                                <span className="daily-details-label">
                                    Contact Phone
                                </span>

                                <p className="daily-details-phone">
                                    {job.contact_phone}
                                </p>
                            </div>

                            <a
                                href={`tel:${job.contact_phone}`}
                                className="daily-details-call"
                            >
                                Call Now
                            </a>

                        </div>

                    ) : (

                        <p className="daily-details-muted">
                            No phone number provided.
                            You may contact the job poster through
                            the app when that feature is connected.
                        </p>

                    )}

                </section>

                {/* FOOTER */}

                <footer className="daily-details-footer">

                    <p>
                        Job Status:{" "}
                        <strong>{job.job_status}</strong>
                    </p>

                    {!isOpen && (
                        <p className="daily-details-muted">
                            This job is not currently accepting applications.
                        </p>
                    )}

                </footer>

            </div>

        </div>
    );
}

// ============================================
// REUSABLE INFORMATION ITEM
// ============================================

function InfoItem({ label, value }) {

    return (

        <div className="daily-details-info-item">

            <span className="daily-details-label">
                {label}
            </span>

            <strong>
                {value || "Not provided"}
            </strong>

        </div>

    );
}
