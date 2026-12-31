import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getSignedImage } from "../services/supabase";
import "./PreviewOrgJobCard.css";

// ============================================================================
// PREVIEW ORG JOB CARD (Formal job opportunities)
// ============================================================================

export default function PreviewOrgJobCard({ job }) {
    const [posterSrc, setPosterSrc] = useState(null);
    const [posterFailed, setPosterFailed] = useState(false);

    useEffect(() => {
        let active = true;
        async function load() {
            if (!job?.poster_url) { if (active) { setPosterFailed(true); } return; }
            try {
                const { data } = await getSignedImage("job-poster", job.poster_url);
                if (!active) return;
                if (data) { setPosterSrc(data); setPosterFailed(false); }
                else { setPosterSrc(null); setPosterFailed(true); }
            } catch {
                if (active) { setPosterSrc(null); setPosterFailed(true); }
            }
        }
        load();
        return () => { active = false; };
    }, [job?.poster_url]);

    const isPlaceholder = !posterSrc || posterFailed;
    const resolvedPoster = isPlaceholder
        ? previewImage({ category: "poster", width: 300, height: 400, label: "Job Poster" })
        : posterSrc;

    const title = job?.title || "Job Announcement";
    const org = job?.organization_name || "Organization";
    const location = [job?.city, job?.region].filter(Boolean).join(", ");
    const deadline = job?.application_deadline || "Open";

    return (
        <article className="preview-org-job-card">
            <div className="preview-org-job-poster-wrap">
                <img src={resolvedPoster} alt={title} className="preview-org-job-poster" />
                {isPlaceholder && <span className="preview-placeholder-badge">PREVIEW POSTER</span>}
            </div>
            <div className="preview-org-job-body">
                <div className="preview-org-job-org">
                    <i data-lucide="building-2" size={14} /> {org}
                </div>
                <h3 className="preview-org-job-title">{title}</h3>
                <div className="preview-org-job-meta">
                    <span><i data-lucide="map-pin" size={12} /> {location || "Ethiopia"}</span>
                    <span><i data-lucide="calendar" size={12} /> {deadline}</span>
                </div>
                <button type="button" className="preview-org-job-action">View Announcement</button>
            </div>
        </article>
    );
}
