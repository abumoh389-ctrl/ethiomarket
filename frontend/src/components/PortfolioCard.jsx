import { Link } from "react-router-dom";
import { FolderKanban, MapPin, Pencil } from "lucide-react";

import { getPortfolioImageUrl } from "../services/supabase";
import ProfileAvatar from "./ProfileAvatar";
import SocialActionBar from "./SocialActionBar";
import NewPostCard from "./NewPostCard";
import "./PortfolioCard.css";
import "./portfolioShared.css";

/**
 * PortfolioCard — listing card for a single portfolio project.
 *
 * Shows the owning worker's identity through the shared ProfileAvatar, the
 * project cover resolved from the public "worker-portfolio" bucket, title,
 * status chip (planning gray / in_progress blue / completed emerald /
 * archived muted), category and location, and real engagement through
 * SocialActionBar wired with itemType="portfolio_project".
 *
 * The card links to the project details route. Cards are wrapped in the
 * shared NewPostCard treatment so new projects animate once and carry the
 * NEW badge inside the 48-hour window.
 *
 * Props:
 *   project   portfolio_projects row (id, title, category, status, location,
 *             cover_image_path, created_at/published_at)
 *   worker    { userId, name, avatarPath, profession }
 *   views     optional preloaded view count for the project
 *   editable  when true renders an owner edit link
 *
 * Validating: Requirements 6.3, 20.1, 20.4
 */
export default function PortfolioCard({ project, worker, views = 0, editable = false }) {
    if (!project || !project.id) return null;

    const coverPath = project.cover_image_path || project.__coverFallbackPath || null;
    const coverUrl = coverPath ? getPortfolioImageUrl(coverPath) : null;

    const workerName = worker?.name || "Professional worker";
    const profession = worker?.profession || project.category || "Portfolio project";
    const location = [project.location, worker?.city, worker?.region]
        .filter(Boolean)
        .join(", ");

    return (
        <NewPostCard
            itemId={`portfolio_project:${project.id}`}
            createdAt={project.published_at || project.created_at}
            className="portfolio-card-wrap"
        >
            <article className="portfolio-card">
                <Link
                    to={`/portfolio-projects/${project.id}`}
                    className="portfolio-card-cover"
                >
                    {coverUrl ? (
                        <img src={coverUrl} alt={project.title || "Portfolio project"} loading="lazy" />
                    ) : (
                        <FolderKanban size={30} />
                    )}
                    <span className={`portfolio-status-chip status-${project.status || "planning"}`}>
                        {String(project.status || "planning").replace("_", " ")}
                    </span>
                    {project.progress_percent != null && (
                        <span className="portfolio-card-progress">
                            <span className="portfolio-progress-bar">
                                <span
                                    style={{
                                        width: `${Math.min(
                                            100,
                                            Math.max(0, Number(project.progress_percent) || 0)
                                        )}%`,
                                    }}
                                />
                            </span>
                            {Number(project.progress_percent)}%
                        </span>
                    )}
                </Link>

                <div className="portfolio-card-body">
                    <div className="portfolio-card-worker">
                        <ProfileAvatar name={workerName} avatarPath={worker?.avatarPath} />
                        <div>
                            {worker?.userId ? (
                                <Link to={`/portfolios/${worker.userId}`}>{workerName}</Link>
                            ) : (
                                <span>{workerName}</span>
                            )}
                            <span>{profession}</span>
                        </div>
                    </div>

                    <h2>
                        <Link to={`/portfolio-projects/${project.id}`}>
                            {project.title || "Untitled project"}
                        </Link>
                    </h2>

                    <span className="portfolio-card-category">
                        {project.category || "Portfolio project"}
                    </span>

                    {location && (
                        <span className="portfolio-card-location">
                            <MapPin size={13} /> {location}
                        </span>
                    )}

                    <SocialActionBar
                        itemType="portfolio_project"
                        itemId={project.id}
                        initialViews={Number(views) || 0}
                        compact
                    />

                    {editable && (
                        <Link
                            className="portfolio-card-edit"
                            to={`/portfolio/edit/${project.id}`}
                        >
                            <Pencil size={13} /> Edit project
                        </Link>
                    )}
                </div>
            </article>
        </NewPostCard>
    );
}
