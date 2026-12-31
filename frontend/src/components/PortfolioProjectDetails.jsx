import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    CalendarDays,
    Flag,
    Image as ImageIcon,
    MapPin,
    Pencil,
} from "lucide-react";

import { supabase, getPortfolioImageUrl } from "../services/supabase";
import useAuth from "../hooks/useAuth";
import { isMigrationPendingError } from "../lib/migrationGate";
import MigrationPendingState from "./MigrationPendingState";
import ProfileAvatar from "./ProfileAvatar";
import FollowButton from "./FollowButton";
import SocialActionBar from "./SocialActionBar";
import PortfolioCard from "./PortfolioCard";
import ProgressTimeline from "./ProgressTimeline";
import ImageViewer from "./ImageViewer";
import "./PortfolioProjectDetails.css";
import "./portfolioShared.css";

const RELATION_MISSING_CODE = "42P01";

function isRelationMissing(error) {
    return Boolean(
        error &&
        (error.code === RELATION_MISSING_CODE || isMigrationPendingError(error))
    );
}

function formatDate(value) {
    if (!value) return null;
    const time = Date.parse(value);
    if (Number.isNaN(time)) return null;
    return new Date(time).toLocaleDateString();
}

/** Phone-safe worker identity, preferring the public_profiles view. */
async function fetchWorker(userId) {
    const viewColumns = "id, full_name, avatar_path, region, city";

    const { data: viewRow, error: viewError } = await supabase
        .from("public_profiles")
        .select(viewColumns)
        .eq("id", userId)
        .maybeSingle();

    if (!viewError && viewRow) return viewRow;

    const { data: profileRow, error: profileError } = await supabase
        .from("profiles")
        .select("id, full_name, avatar_path, region, city")
        .eq("id", userId)
        .maybeSingle();

    if (profileError) throw profileError;

    return profileRow || null;
}

/**
 * PortfolioProjectDetails — full public/owner view of one portfolio project.
 *
 * Loads the project row, its registered images, its progress updates, the
 * owning worker's identity, related public projects by the same worker, and
 * the project's recorded view count. Renders the complete gallery, a
 * side-by-side before/after comparison, the progress timeline, project facts
 * (dates, location, status, progress), the worker block with a real follow
 * button, and real engagement through SocialActionBar.
 *
 * Migration gating: when the backing relations are missing (migrations
 * prepared but not applied) an explicit awaiting-migration state is rendered
 * and no data is invented.
 *
 * Props: projectId (required)
 *
 * Validating: Requirements 6.3, 6.4, 15.1
 */
export default function PortfolioProjectDetails({ projectId }) {
    const { user } = useAuth();

    const [project, setProject] = useState(null);
    const [worker, setWorker] = useState(null);
    const [images, setImages] = useState([]);
    const [updates, setUpdates] = useState([]);
    const [related, setRelated] = useState([]);
    const [views, setViews] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [migrationPending, setMigrationPending] = useState(false);
    const [viewer, setViewer] = useState(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError("");
        setMigrationPending(false);

        try {
            const { data: projectRow, error: projectError } = await supabase
                .from("portfolio_projects")
                .select(
                    "*, portfolio_profiles!inner ( id, user_id, profession, professional_title, visibility, region, city )"
                )
                .eq("id", projectId)
                .maybeSingle();

            if (projectError) throw projectError;
            if (!projectRow) throw new Error("Portfolio project not found.");

            const profile = projectRow.portfolio_profiles || null;
            const ownerId = profile?.user_id || null;

            const [imageResult, updateResult, workerResult, relatedResult, viewResult] =
                await Promise.all([
                    supabase
                        .from("portfolio_project_images")
                        .select("*")
                        .eq("project_id", projectId)
                        .order("display_order", { ascending: true }),
                    supabase
                        .from("portfolio_progress_updates")
                        .select("*")
                        .eq("project_id", projectId)
                        .order("created_at", { ascending: true })
                        .limit(100),
                    ownerId
                        ? fetchWorker(ownerId).catch(() => null)
                        : Promise.resolve(null),
                    profile
                        ? supabase
                              .from("portfolio_projects")
                              .select(
                                  "id, title, category, status, location, cover_image_path, progress_percent, visibility, created_at, published_at, updated_at"
                              )
                              .eq("portfolio_profile_id", profile.id)
                              .eq("visibility", "public")
                              .neq("id", projectId)
                              .order("updated_at", { ascending: false })
                              .limit(6)
                        : Promise.resolve({ data: [] }),
                    supabase
                        .from("view_counts")
                        .select("total_views")
                        .eq("item_type", "portfolio_project")
                        .eq("item_id", projectId)
                        .maybeSingle(),
                ]);

            if (imageResult.error) throw imageResult.error;
            if (updateResult.error) throw updateResult.error;

            setProject(projectRow);
            setImages(imageResult.data || []);
            setUpdates(updateResult.data || []);
            setWorker(workerResult || null);
            setRelated(
                Array.isArray(relatedResult?.data)
                    ? relatedResult.data.filter((row) => row && row.id)
                    : []
            );
            setViews(Number(viewResult?.data?.total_views) || 0);
        } catch (loadError) {
            if (isRelationMissing(loadError)) {
                setMigrationPending(true);
                setProject(null);
            } else {
                setError(loadError?.message || "Unable to load this portfolio project.");
            }
        } finally {
            setLoading(false);
        }
    }, [projectId]);

    useEffect(() => {
        if (!projectId) return;
        let cancelled = false;

        Promise.resolve().then(() => {
            if (!cancelled) load();
        });

        return () => {
            cancelled = true;
        };
    }, [projectId, load]);

    if (loading) {
        return (
            <div className="portfolio-details-page">
                <div className="portfolio-details-state">Loading portfolio project…</div>
            </div>
        );
    }

    if (migrationPending) {
        return (
            <div className="portfolio-details-page">
                <MigrationPendingState context="Portfolio project details" />
            </div>
        );
    }

    if (error || !project) {
        return (
            <div className="portfolio-details-page">
                <div className="portfolio-details-state portfolio-details-error">
                    <h2>Project unavailable</h2>
                    <p>{error || "This portfolio project could not be found."}</p>
                    <button type="button" onClick={load}>
                        Try again
                    </button>
                </div>
            </div>
        );
    }

    const owner = project.portfolio_profiles || null;
    const ownerId = owner?.user_id || null;
    const isOwner = Boolean(user?.id && ownerId && user.id === ownerId);

    const imageRows = images
        .filter((image) => image && image.image_path)
        .map((image) => ({
            ...image,
            url: getPortfolioImageUrl(image.image_path),
        }))
        .filter((image) => image.url);

    const viewerList = imageRows.map((image) => ({
        url: image.url,
        caption: image.caption || project.title || "Portfolio image",
    }));

    const viewerIndexByUrl = new Map(viewerList.map((item, index) => [item.url, index]));

    const beforeRows = imageRows.filter((image) => image.kind === "before");
    const afterRows = imageRows.filter((image) => image.kind === "after");
    const comparisonPairs = Math.min(beforeRows.length, afterRows.length);

    const workerName = worker?.full_name || "Professional worker";
    const workerLocation =
        [project.location, worker?.city, worker?.region, owner?.city, owner?.region]
            .filter(Boolean)
            .join(", ") || null;

    const startDate = formatDate(project.start_date);
    const completionDate = formatDate(project.completion_date);

    return (
        <div className="portfolio-details-page">
            <header className="portfolio-details-header">
                <div>
                    <span className="portfolio-details-eyebrow">
                        {owner?.profession || "PORTFOLIO PROJECT"}
                    </span>
                    <h1>{project.title || "Untitled project"}</h1>
                    <div className="portfolio-details-facts">
                        <span className={`portfolio-status-chip status-${project.status || "planning"}`}>
                            <Flag size={13} />
                            {String(project.status || "planning").replace("_", " ")}
                        </span>
                        {project.category && <span>{project.category}</span>}
                        {workerLocation && (
                            <span>
                                <MapPin size={13} /> {workerLocation}
                            </span>
                        )}
                        {startDate && (
                            <span>
                                <CalendarDays size={13} /> Started {startDate}
                            </span>
                        )}
                        {completionDate && (
                            <span>
                                <CalendarDays size={13} /> Completed {completionDate}
                            </span>
                        )}
                    </div>
                    {project.progress_percent != null && (
                        <div className="portfolio-details-progress">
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
                            <strong>{Number(project.progress_percent)}%</strong>
                        </div>
                    )}
                </div>

                {isOwner && (
                    <Link className="portfolio-details-edit" to={`/portfolio/edit/${project.id}`}>
                        <Pencil size={15} /> Edit project
                    </Link>
                )}
            </header>

            <SocialActionBar
                itemType="portfolio_project"
                itemId={project.id}
                initialViews={views}
            />

            {project.description && (
                <section className="portfolio-block portfolio-details-description">
                    <div className="portfolio-section-heading">
                        <strong>About this project</strong>
                    </div>
                    <p>{project.description}</p>
                </section>
            )}

            <section className="portfolio-block">
                <div className="portfolio-section-heading">
                    <strong>Project gallery</strong>
                    <span>{imageRows.length} images</span>
                </div>

                {imageRows.length > 0 ? (
                    <div className="portfolio-details-gallery">
                        {imageRows.map((image, index) => (
                            <button
                                key={image.id || index}
                                type="button"
                                onClick={() => setViewer({ images: viewerList, index })}
                                aria-label="Open image viewer"
                            >
                                <img src={image.url} alt={image.caption || project.title || ""} loading="lazy" />
                                {image.caption && <span>{image.caption}</span>}
                            </button>
                        ))}
                    </div>
                ) : (
                    <div className="portfolio-details-empty">
                        <ImageIcon size={26} />
                        No images have been added to this project yet.
                    </div>
                )}
            </section>

            {comparisonPairs > 0 && (
                <section className="portfolio-block">
                    <div className="portfolio-section-heading">
                        <strong>Before and after</strong>
                        <span>{comparisonPairs} comparison{comparisonPairs === 1 ? "" : "s"}</span>
                    </div>
                    <div className="portfolio-details-comparisons">
                        {Array.from({ length: comparisonPairs }).map((_, pairIndex) => {
                            const before = beforeRows[pairIndex];
                            const after = afterRows[pairIndex];

                            return (
                                <div className="portfolio-details-comparison" key={pairIndex}>
                                    {[
                                        ["Before", before],
                                        ["After", after],
                                    ].map(([label, image]) => (
                                        <button
                                            key={label}
                                            type="button"
                                            onClick={() =>
                                                setViewer({
                                                    images: viewerList,
                                                    index:
                                                        viewerIndexByUrl.get(image.url) ?? 0,
                                                })
                                            }
                                            aria-label={`Open ${label.toLowerCase()} photo`}
                                        >
                                            <img
                                                src={image.url}
                                                alt={`${label} — ${project.title || "project"}`}
                                                loading="lazy"
                                            />
                                            <span>{label}</span>
                                        </button>
                                    ))}
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            <section className="portfolio-block">
                <div className="portfolio-section-heading">
                    <strong>Progress timeline</strong>
                    <span>{updates.length} updates</span>
                </div>
                <ProgressTimeline updates={updates} />
            </section>

            <section className="portfolio-block portfolio-details-worker">
                <ProfileAvatar name={workerName} avatarPath={worker?.avatar_path} />
                <div className="portfolio-details-worker-main">
                    <strong>
                        {ownerId ? (
                            <Link to={`/portfolios/${ownerId}`}>{workerName}</Link>
                        ) : (
                            workerName
                        )}
                    </strong>
                    <span>
                        {owner?.professional_title || owner?.profession || "Portfolio owner"}
                    </span>
                    {workerLocation && (
                        <span>
                            <MapPin size={12} /> {workerLocation}
                        </span>
                    )}
                </div>
                {ownerId && <FollowButton followedId={ownerId} />}
            </section>

            {related.length > 0 && (
                <section className="portfolio-block">
                    <div className="portfolio-section-heading">
                        <strong>More projects by this worker</strong>
                        <span>{related.length} projects</span>
                    </div>
                    <div className="portfolio-details-related">
                        {related.map((row) => (
                            <PortfolioCard
                                key={row.id}
                                project={row}
                                worker={{
                                    userId: ownerId,
                                    name: workerName,
                                    avatarPath: worker?.avatar_path,
                                    profession: owner?.profession,
                                }}
                                editable={isOwner}
                            />
                        ))}
                    </div>
                </section>
            )}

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
