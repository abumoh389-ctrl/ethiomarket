import { useEffect, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import {
    Archive,
    ArrowLeft,
    Check,
    ImagePlus,
    Save,
    Trash2,
} from "lucide-react";

import useAuth from "../hooks/useAuth";
import { apiGet, apiPatch, apiPost } from "../services/api";
import {
    uploadPortfolioImage,
    uploadPortfolioImages,
} from "../services/supabase";
import { isMigrationPendingError, isNotFoundError } from "../lib/migrationGate";
import MigrationPendingState from "../components/MigrationPendingState";
import "./PortfolioProjectEdit.css";

const STATUS_OPTIONS = [
    ["planning", "Planning"],
    ["in_progress", "Work in progress"],
    ["completed", "Completed"],
    ["archived", "Archived"],
];

const VISIBILITY_OPTIONS = [
    ["public", "Public — visible to everyone"],
    ["followers", "Followers only"],
    ["private", "Private — only me"],
];

const PHOTO_GROUPS = [
    ["gallery", "Gallery photos", "gallery"],
    ["before", "Before work photos", "before"],
    ["after", "Completed result photos", "after"],
];

function toDateInput(value) {
    return String(value || "").slice(0, 10) || "";
}

/**
 * PortfolioProjectEdit — owner edit / progress-update page for a portfolio project.
 *
 * Loads the project via GET /portfolio/projects/:id/admin, presents the
 * project field editing form, a progress-update section and an archive action.
 *
 * Validating: Requirements 6.2, 7.1
 */
export default function PortfolioProjectEdit() {
    const { projectId } = useParams();
    const navigate = useNavigate();
    const { user, isGuest, loading: authLoading } = useAuth();

    // ---- Project form state ----
    const [project, setProject] = useState(null);
    const [form, setForm] = useState({
        title: "",
        description: "",
        category: "",
        status: "planning",
        start_date: "",
        completion_date: "",
        progress_percent: "",
        location: "",
        visibility: "public",
    });

    // ---- New images state ----
    const [cover, setCover] = useState(null);
    const [photos, setPhotos] = useState({ gallery: [], before: [], after: [] });

    // ---- Progress update form state ----
    const [updateBody, setUpdateBody] = useState("");
    const [updateStatus, setUpdateStatus] = useState("");
    const [updateProgress, setUpdateProgress] = useState("");
    const [updatePhotos, setUpdatePhotos] = useState([]);

    // ---- Page state ----
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [archiving, setArchiving] = useState(false);
    const [confirmArchive, setConfirmArchive] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [migrationPending, setMigrationPending] = useState(false);
    const [notFound, setNotFound] = useState(false);

    // ---- Load project ----
    useEffect(() => {
        if (authLoading || !user || isGuest || !projectId) return;
        let cancelled = false;

        async function loadProject() {
            setLoading(true);
            setError("");
            try {
                const response = await apiGet(`/portfolio/projects/${projectId}/admin`);
                if (cancelled) return;
                const data = response?.data || null;
                if (!data) {
                    setNotFound(true);
                    return;
                }
                setProject(data);
                setForm({
                    title: data.title || "",
                    description: data.description || "",
                    category: data.category || "",
                    status: data.status || "planning",
                    start_date: toDateInput(data.start_date),
                    completion_date: toDateInput(data.completion_date),
                    progress_percent:
                        data.progress_percent == null ? "" : String(data.progress_percent),
                    location: data.location || "",
                    visibility: data.visibility || "public",
                });
            } catch (loadError) {
                if (cancelled) return;
                if (isMigrationPendingError(loadError)) {
                    setMigrationPending(true);
                } else if (isNotFoundError(loadError)) {
                    setNotFound(true);
                } else {
                    setError(loadError?.message || "Unable to load this project.");
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        }

        loadProject();
        return () => { cancelled = true; };
    }, [authLoading, user, isGuest, projectId]);

    // ---- Field helpers ----
    function updateField(field, value) {
        setForm((current) => ({ ...current, [field]: value }));
    }

    function addCover(event) {
        const file = event.target.files?.[0];
        if (!file) return;
        if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
            setError("Cover image must be a JPG, PNG or WebP file under 5 MB.");
            return;
        }
        setError("");
        setCover({ id: `cover-${file.name}`, file, url: URL.createObjectURL(file) });
        event.target.value = "";
    }

    function addPhotos(group, event) {
        const files = Array.from(event.target.files || []).filter(
            (file) =>
                ["image/jpeg", "image/png", "image/webp"].includes(file.type) &&
                file.size <= 5 * 1024 * 1024
        );
        setPhotos((current) => ({
            ...current,
            [group]: [
                ...current[group],
                ...files.map((file) => ({
                    id: `${file.name}-${file.lastModified}`,
                    file,
                    url: URL.createObjectURL(file),
                    caption: "",
                })),
            ],
        }));
        event.target.value = "";
    }

    function setPhotoCaption(group, id, caption) {
        setPhotos((current) => ({
            ...current,
            [group]: current[group].map((photo) =>
                photo.id === id ? { ...photo, caption } : photo
            ),
        }));
    }

    function removePhoto(group, id) {
        setPhotos((current) => ({
            ...current,
            [group]: current[group].filter((photo) => photo.id !== id),
        }));
    }

    function addUpdatePhotos(event) {
        const files = Array.from(event.target.files || []).filter(
            (file) =>
                ["image/jpeg", "image/png", "image/webp"].includes(file.type) &&
                file.size <= 5 * 1024 * 1024
        );
        setUpdatePhotos((current) => [
            ...current,
            ...files.map((file) => ({
                id: `${file.name}-${file.lastModified}`,
                file,
                url: URL.createObjectURL(file),
            })),
        ]);
        event.target.value = "";
    }

    function removeUpdatePhoto(id) {
        setUpdatePhotos((current) => current.filter((photo) => photo.id !== id));
    }

    // ---- Save project details ----
    async function saveProject(event) {
        event.preventDefault();
        setError("");
        setSuccess("");

        if (!String(form.title || "").trim()) {
            setError("Project title is required.");
            return;
        }

        setSaving(true);
        try {
            const payload = {
                title: String(form.title).trim(),
                description: form.description || null,
                category: form.category || null,
                status: form.status || "planning",
                start_date: form.start_date || null,
                completion_date: form.completion_date || null,
                progress_percent:
                    form.progress_percent === "" ? null : Number(form.progress_percent),
                location: form.location || null,
                visibility: form.visibility || "public",
            };

            if (
                payload.progress_percent != null &&
                (!Number.isFinite(payload.progress_percent) ||
                    payload.progress_percent < 0 ||
                    payload.progress_percent > 100)
            ) {
                throw new Error("Progress must be between 0 and 100.");
            }

            await apiPatch(`/portfolio/projects/${projectId}`, payload);

            // Upload new cover if selected
            if (cover?.file) {
                const coverPath = await uploadPortfolioImage(cover.file, user.id, projectId);
                await apiPatch(`/portfolio/projects/${projectId}`, { cover_image_path: coverPath });
                setCover(null);
            }

            // Upload new photo sets
            const registrations = [];
            for (const [group, , kind] of PHOTO_GROUPS) {
                const entries = photos[group] || [];
                if (entries.length === 0) continue;
                const paths = await uploadPortfolioImages(
                    entries.map((photo) => photo.file),
                    user.id,
                    projectId
                );
                paths.forEach((path, index) => {
                    registrations.push({
                        image_path: path,
                        kind,
                        caption: entries[index]?.caption?.trim() || null,
                        display_order: index,
                    });
                });
            }
            if (registrations.length > 0) {
                await apiPost(`/portfolio/projects/${projectId}/images`, { images: registrations });
            }
            setPhotos({ gallery: [], before: [], after: [] });
            setSuccess("Project updated successfully.");
        } catch (saveError) {
            if (isMigrationPendingError(saveError)) {
                setMigrationPending(true);
            } else {
                setError(saveError?.message || "Unable to save the project.");
            }
        } finally {
            setSaving(false);
        }
    }

    // ---- Post progress update ----
    async function postProgressUpdate(event) {
        event.preventDefault();
        setError("");
        setSuccess("");

        if (!String(updateBody || "").trim()) {
            setError("Progress update body is required.");
            return;
        }

        setSaving(true);
        try {
            // Upload any attached photos
            let photoPaths = [];
            if (updatePhotos.length > 0) {
                photoPaths = await uploadPortfolioImages(
                    updatePhotos.map((photo) => photo.file),
                    user.id,
                    projectId
                );
            }

            const payload = {
                body: String(updateBody).trim(),
                status_after: updateStatus || null,
                progress_percent:
                    updateProgress === "" ? null : Number(updateProgress),
                photos: photoPaths,
            };

            if (
                payload.progress_percent != null &&
                (!Number.isFinite(payload.progress_percent) ||
                    payload.progress_percent < 0 ||
                    payload.progress_percent > 100)
            ) {
                throw new Error("Progress must be between 0 and 100.");
            }

            await apiPost(`/portfolio/projects/${projectId}/updates`, payload);

            setUpdateBody("");
            setUpdateStatus("");
            setUpdateProgress("");
            setUpdatePhotos([]);
            setSuccess("Progress update published.");
        } catch (updateError) {
            if (isMigrationPendingError(updateError)) {
                setMigrationPending(true);
            } else {
                setError(updateError?.message || "Unable to publish the progress update.");
            }
        } finally {
            setSaving(false);
        }
    }

    // ---- Archive project ----
    async function archiveProject() {
        setError("");
        setSuccess("");
        setArchiving(true);
        try {
            await apiPatch(`/portfolio/projects/${projectId}/archive`, {});
            navigate(-1);
        } catch (archiveError) {
            if (isMigrationPendingError(archiveError)) {
                setMigrationPending(true);
            } else {
                setError(archiveError?.message || "Unable to archive the project.");
            }
        } finally {
            setArchiving(false);
            setConfirmArchive(false);
        }
    }

    // ---- Guards ----
    if (!authLoading && (!user || isGuest)) {
        return (
            <Navigate
                to="/login"
                replace
                state={{
                    from: `/portfolio/edit/${projectId}`,
                    message: "Please sign in to edit a portfolio project.",
                }}
            />
        );
    }

    if (authLoading || loading) {
        return (
            <main className="portfolio-edit-page">
                <div className="portfolio-edit-state">Loading project…</div>
            </main>
        );
    }

    if (migrationPending) {
        return (
            <main className="portfolio-edit-page">
                <MigrationPendingState context="Portfolio project editing" />
            </main>
        );
    }

    if (notFound || !project) {
        return (
            <main className="portfolio-edit-page">
                <div className="portfolio-edit-state">
                    <h2>Project not found</h2>
                    <p>This project could not be found or you do not have permission to edit it.</p>
                    <button type="button" onClick={() => navigate(-1)}>
                        <ArrowLeft size={16} /> Go back
                    </button>
                </div>
            </main>
        );
    }

    return (
        <main className="portfolio-edit-page">
            <header className="portfolio-edit-header">
                <div>
                    <span>PORTFOLIO</span>
                    <h1>Edit project</h1>
                    <p>{project.title}</p>
                </div>
                <button type="button" onClick={() => navigate(-1)}>
                    <ArrowLeft size={17} /> Back
                </button>
            </header>

            {error && <div className="portfolio-edit-error">{error}</div>}
            {success && <div className="portfolio-edit-success">{success}</div>}

            {/* ---- Project details form ---- */}
            <form className="portfolio-edit-form" onSubmit={saveProject} noValidate>
                <div className="portfolio-edit-section">
                    <h2>Project details</h2>
                    <div className="portfolio-edit-grid">
                        <label>
                            Project title *
                            <input
                                value={form.title}
                                onChange={(event) => updateField("title", event.target.value)}
                                placeholder="Modern office renovation"
                                required
                            />
                        </label>
                        <label>
                            Category
                            <input
                                value={form.category}
                                onChange={(event) => updateField("category", event.target.value)}
                                placeholder="Renovation"
                            />
                        </label>
                        <label>
                            Location
                            <input
                                value={form.location}
                                onChange={(event) => updateField("location", event.target.value)}
                                placeholder="Kazanchis, Addis Ababa"
                            />
                        </label>
                        <label>
                            Status
                            <select
                                value={form.status}
                                onChange={(event) => updateField("status", event.target.value)}
                            >
                                {STATUS_OPTIONS.map(([value, label]) => (
                                    <option key={value} value={value}>{label}</option>
                                ))}
                            </select>
                        </label>
                        <label>
                            Start date
                            <input
                                type="date"
                                value={form.start_date}
                                onChange={(event) => updateField("start_date", event.target.value)}
                            />
                        </label>
                        <label>
                            Completion date
                            <input
                                type="date"
                                value={form.completion_date}
                                onChange={(event) => updateField("completion_date", event.target.value)}
                            />
                        </label>
                        <label>
                            Progress percentage
                            <input
                                type="number"
                                min="0"
                                max="100"
                                step="1"
                                value={form.progress_percent}
                                onChange={(event) => updateField("progress_percent", event.target.value)}
                                placeholder="40"
                            />
                        </label>
                        <label>
                            Project visibility
                            <select
                                value={form.visibility}
                                onChange={(event) => updateField("visibility", event.target.value)}
                            >
                                {VISIBILITY_OPTIONS.map(([value, label]) => (
                                    <option key={value} value={value}>{label}</option>
                                ))}
                            </select>
                        </label>
                    </div>

                    <label>
                        Project description
                        <textarea
                            rows={5}
                            value={form.description}
                            onChange={(event) => updateField("description", event.target.value)}
                            placeholder="Describe the project, goals and final outcome…"
                        />
                    </label>
                </div>

                {/* ---- New photos ---- */}
                <div className="portfolio-edit-section">
                    <h2>Add new photos</h2>

                    {/* Cover image */}
                    <div className="portfolio-edit-photo-section">
                        <div className="portfolio-edit-photo-heading">
                            <strong>Cover image</strong>
                            <span>Replaces the existing cover</span>
                        </div>
                        <label className="portfolio-edit-photo-upload">
                            <ImagePlus size={18} />
                            <span>{cover ? "Replace cover image" : "Add a cover image"}</span>
                            <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                onChange={addCover}
                            />
                        </label>
                        {cover && (
                            <div className="portfolio-edit-photo-grid">
                                <div>
                                    <img src={cover.url} alt="Cover preview" />
                                    <button
                                        type="button"
                                        onClick={() => setCover(null)}
                                        aria-label="Remove cover photo"
                                    >
                                        <Trash2 size={15} />
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>

                    {PHOTO_GROUPS.map(([group, label]) => (
                        <div className="portfolio-edit-photo-section" key={group}>
                            <div className="portfolio-edit-photo-heading">
                                <strong>{label}</strong>
                                <span>{(photos[group] || []).length} new</span>
                            </div>
                            <label className="portfolio-edit-photo-upload">
                                <ImagePlus size={18} />
                                <span>Add {label.toLowerCase()}</span>
                                <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    multiple
                                    onChange={(event) => addPhotos(group, event)}
                                />
                            </label>
                            {(photos[group] || []).length > 0 && (
                                <div className="portfolio-edit-photo-grid">
                                    {photos[group].map((photo) => (
                                        <div key={photo.id}>
                                            <img src={photo.url} alt={`${label} preview`} />
                                            <input
                                                className="portfolio-edit-photo-caption"
                                                value={photo.caption}
                                                onChange={(event) =>
                                                    setPhotoCaption(group, photo.id, event.target.value)
                                                }
                                                placeholder="Caption (optional)"
                                                aria-label={`${label} caption`}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => removePhoto(group, photo.id)}
                                                aria-label={`Remove ${label.toLowerCase()} photo`}
                                            >
                                                <Trash2 size={15} />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                </div>

                <button type="submit" className="portfolio-edit-save-button" disabled={saving}>
                    {saving ? "Saving…" : <><Save size={16} /> Save changes</>}
                </button>
            </form>

            {/* ---- Progress update section ---- */}
            <form className="portfolio-edit-form" onSubmit={postProgressUpdate} noValidate>
                <div className="portfolio-edit-section">
                    <h2>Publish a progress update</h2>

                    <label>
                        Update body *
                        <textarea
                            rows={5}
                            value={updateBody}
                            onChange={(event) => setUpdateBody(event.target.value)}
                            placeholder="Describe the progress made, challenges, next steps…"
                            required
                        />
                    </label>

                    <div className="portfolio-edit-grid">
                        <label>
                            Status after this update
                            <select
                                value={updateStatus}
                                onChange={(event) => setUpdateStatus(event.target.value)}
                            >
                                <option value="">No status change</option>
                                {STATUS_OPTIONS.map(([value, label]) => (
                                    <option key={value} value={value}>{label}</option>
                                ))}
                            </select>
                        </label>
                        <label>
                            Progress percentage
                            <input
                                type="number"
                                min="0"
                                max="100"
                                step="1"
                                value={updateProgress}
                                onChange={(event) => setUpdateProgress(event.target.value)}
                                placeholder="60"
                            />
                        </label>
                    </div>

                    {/* Update photos */}
                    <div className="portfolio-edit-photo-section">
                        <div className="portfolio-edit-photo-heading">
                            <strong>Update photos</strong>
                            <span>{updatePhotos.length} selected</span>
                        </div>
                        <label className="portfolio-edit-photo-upload">
                            <ImagePlus size={18} />
                            <span>Add update photos</span>
                            <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                multiple
                                onChange={addUpdatePhotos}
                            />
                        </label>
                        {updatePhotos.length > 0 && (
                            <div className="portfolio-edit-photo-grid">
                                {updatePhotos.map((photo) => (
                                    <div key={photo.id}>
                                        <img src={photo.url} alt="Update photo preview" />
                                        <button
                                            type="button"
                                            onClick={() => removeUpdatePhoto(photo.id)}
                                            aria-label="Remove update photo"
                                        >
                                            <Trash2 size={15} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                <button type="submit" className="portfolio-edit-save-button" disabled={saving}>
                    {saving ? "Publishing…" : <><Check size={16} /> Publish update</>}
                </button>
            </form>

            {/* ---- Archive section ---- */}
            <div className="portfolio-edit-section portfolio-edit-danger-section">
                <h2>Archive project</h2>
                <p>Archived projects are hidden from public discovery but remain accessible to you.</p>
                {!confirmArchive ? (
                    <button
                        type="button"
                        className="portfolio-edit-archive-button"
                        onClick={() => setConfirmArchive(true)}
                    >
                        <Archive size={16} /> Archive this project
                    </button>
                ) : (
                    <div className="portfolio-edit-confirm">
                        <p>Are you sure you want to archive this project?</p>
                        <div className="portfolio-edit-confirm-buttons">
                            <button
                                type="button"
                                onClick={() => setConfirmArchive(false)}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="portfolio-edit-archive-button"
                                onClick={archiveProject}
                                disabled={archiving}
                            >
                                {archiving ? "Archiving…" : <><Archive size={16} /> Confirm archive</>}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </main>
    );
}
