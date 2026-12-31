import { useState } from "react";
import { CalendarClock, Clock3 } from "lucide-react";
import { getPortfolioImageUrl } from "../services/supabase";
import ImageViewer from "./ImageViewer";
import "./ProgressTimeline.css";

/**
 * ProgressTimeline — chronological history of a project's progress updates.
 *
 * Each entry shows its publication date, body, the status the project moved
 * to (`status_after`), the reported progress percentage as a filled bar, and
 * thumbnails of attached photos. Thumbnails open the shared ImageViewer.
 *
 * Props:
 *   updates  array of portfolio_progress_updates rows (any order; rendered
 *            oldest-first)
 *
 * Validating: Requirements 7.1, 6.3
 */
export default function ProgressTimeline({ updates }) {
    const [viewer, setViewer] = useState(null);

    const rows = (Array.isArray(updates) ? updates : [])
        .filter((update) => update && update.id)
        .sort(
            (a, b) =>
                Date.parse(a.created_at || 0) - Date.parse(b.created_at || 0)
        );

    if (rows.length === 0) {
        return (
            <div className="progress-timeline progress-timeline-empty">
                No progress updates have been published for this project yet.
            </div>
        );
    }

    return (
        <div className="progress-timeline">
            {rows.map((update) => {
                const photos = (Array.isArray(update.photos) ? update.photos : [])
                    .filter(Boolean)
                    .map((path) => ({
                        url: getPortfolioImageUrl(path),
                        caption: "Progress update photo",
                    }))
                    .filter((photo) => photo.url);

                const percent = Number(update.progress_percent);

                return (
                    <article className="progress-timeline-item" key={update.id}>
                        <div className="progress-timeline-marker" aria-hidden="true" />
                        <div className="progress-timeline-card">
                            <header>
                                <span className="progress-timeline-date">
                                    <CalendarClock size={14} />
                                    {update.created_at
                                        ? new Date(update.created_at).toLocaleString()
                                        : "Progress update"}
                                </span>
                                {update.status_after && (
                                    <span
                                        className={`portfolio-status-chip status-${update.status_after}`}
                                    >
                                        <Clock3 size={13} />
                                        {String(update.status_after).replace("_", " ")}
                                    </span>
                                )}
                            </header>

                            <p>{update.body}</p>

                            {Number.isFinite(percent) && (
                                <div className="progress-timeline-progress">
                                    <span
                                        className="progress-timeline-progress-fill"
                                        style={{
                                            width: `${Math.min(100, Math.max(0, percent))}%`,
                                        }}
                                    />
                                    <span className="progress-timeline-progress-label">
                                        {percent}%
                                    </span>
                                </div>
                            )}

                            {photos.length > 0 && (
                                <div className="progress-timeline-photos">
                                    {photos.map((photo, photoIndex) => (
                                        <button
                                            key={`${update.id}-${photoIndex}`}
                                            type="button"
                                            onClick={() =>
                                                setViewer({
                                                    images: photos,
                                                    index: photoIndex,
                                                })
                                            }
                                            aria-label="Open progress photo"
                                        >
                                            <img src={photo.url} alt="" loading="lazy" />
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </article>
                );
            })}

            {viewer && (
                <ImageViewer
                    images={viewer.images}
                    startIndex={viewer.index}
                    onClose={() => setViewer(null)}
                />
            )}
        </div>
    );
}
