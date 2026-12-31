import { Link } from "react-router-dom";
import "./PreviewJobCard.css";

// ============================================================================
// PREVIEW DAILY JOB CARD
// ============================================================================

export default function PreviewJobCard({ job }) {
    const location = [job?.city, job?.region].filter(Boolean).join(", ");
    const posterName = job?.poster_name || job?.profiles?.full_name || "Employer";
    const status = job?.job_status === "open" ? "OPEN" : "CLOSED";

    return (
        <article className="preview-job-card">
            <div className="preview-job-header">
                <span className="preview-job-avatar">{posterName.charAt(0).toUpperCase()}</span>
                <div className="preview-job-employer">
                    <strong>{posterName}</strong>
                    <small>Posted recently</small>
                </div>
                <span className={`preview-job-status ${status.toLowerCase()}`}>{status}</span>
            </div>
            <h3 className="preview-job-title">{job?.title || "Daily work"}</h3>
            <p className="preview-job-desc">{job?.description || "No description provided."}</p>
            <div className="preview-job-info">
                <span><i data-lucide="map-pin" size={13} /> {location || "Location N/A"}</span>
                <span><i data-lucide="banknote" size={13} /> {job?.budget_etb ? `${Number(job.budget_etb).toLocaleString()} ETB` : "Negotiable"}</span>
                <span><i data-lucide="calendar" size={13} /> {job?.start_date || "Date TBA"}</span>
                <span><i data-lucide="timer" size={13} /> {job?.workers_needed || "1"} workers</span>
            </div>
            <div className="preview-job-actions">
                <Link to={`/jobs/${job?.id}`} className="preview-job-view">View details</Link>
                <button type="button" className="preview-job-contact"><i data-lucide="phone" size={13} /> Contact</button>
            </div>
        </article>
    );
}
