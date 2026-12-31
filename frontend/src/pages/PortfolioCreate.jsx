import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
    ArrowLeft,
    ArrowRight,
    Check,
    ImagePlus,
    Trash2,
} from "lucide-react";

import useAuth from "../hooks/useAuth";
import { apiGet, apiPatch, apiPost } from "../services/api";
import {
    uploadPortfolioImage,
    uploadPortfolioImages,
} from "../services/supabase";
import {
    isMigrationPendingError,
    isNotFoundError,
} from "../lib/migrationGate";
import MigrationPendingState from "../components/MigrationPendingState";
import "./PortfolioCreate.css";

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

const AVAILABILITY_OPTIONS = [
    ["available", "Available for new work"],
    ["busy", "Currently busy"],
    ["unavailable", "Not taking work"],
];

const PHONE_VISIBILITY_OPTIONS = [
    ["private", "Keep my phone private"],
    ["public", "Show my phone publicly"],
];

const PHOTO_GROUPS = [
    ["gallery", "Gallery photos", "gallery"],
    ["before", "Before work photos", "before"],
    ["after", "Completed result photos", "after"],
];

function splitList(value) {
    return String(value || "")
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean);
}

function toDateInput(value) {
    return String(value || "").slice(0, 10) || "";
}

const emptyProfile = {
    profession: "",
    professional_title: "",
    biography: "",
    skills: "",
    experience_years: "",
    region: "",
    city: "",
    working_location: "",
    availability: "available",
    visibility: "public",
    phone_visibility: "private",
};

const emptyProject = {
    title: "",
    description: "",
    category: "",
    status: "planning",
    start_date: "",
    completion_date: "",
    progress_percent: "",
    location: "",
    visibility: "public",
};

/**
 * PortfolioCreate — three-step portfolio publishing wizard.
 *
 * Step 1 creates (or updates, when a profile already exists) the caller's
 * portfolio profile through POST/PATCH /portfolio/profile.
 * Step 2 creates the portfolio project through POST /portfolio/projects with
 * status, visibility, dates, and progress percentage.
 * Step 3 uploads the cover image plus gallery/before/after photo sets into the
 * public "worker-portfolio" bucket and registers them through
 * POST /portfolio/projects/:id/images with their kinds and captions.
 *
 * On completion the worker is routed to their own portfolio listing page.
 * Guests never reach this route: it is mounted inside the authenticated route
 * block and additionally redirects to login preserving the intended path.
 *
 * Validating: Requirements 5.1, 6.1, 6.2
 */
export default function PortfolioCreate() {
    const navigate = useNavigate();
    const { user, isGuest, loading: authLoading } = useAuth();

    const [step, setStep] = useState(1);
    const [profileState, setProfileState] = useState("loading"); // loading | missing | exists
    const [profile, setProfile] = useState(emptyProfile);
    const [project, setProject] = useState(emptyProject);
    const [cover, setCover] = useState(null); // { id, file, url }
    const [photos, setPhotos] = useState({ gallery: [], before: [], after: [] });
    const [projectId, setProjectId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [migrationPending, setMigrationPending] = useState(false);

    // ------------------------------------------------------------------
    // Load an existing portfolio profile so the wizard starts in edit mode.
    // ------------------------------------------------------------------
    useEffect(() => {
        if (authLoading || !user || isGuest) return;

        let cancelled = false;

        async function loadProfile() {
            try {
                const response = await apiGet("/portfolio/profile");

                if (cancelled) return;

                const data = response?.data || null;

                if (data) {
                    setProfileState("exists");
                    setProfile((current) => ({
                        ...current,
                        ...data,
                        skills: Array.isArray(data.skills)
                            ? data.skills.join(", ")
                            : String(data.skills || ""),
                        experience_years:
                            data.experience_years == null
                                ? ""
                                : String(data.experience_years),
                        availability: data.availability || "available",
                        visibility: data.visibility || "public",
                        phone_visibility: data.phone_visibility || "private",
                    }));
                } else {
                    setProfileState("missing");
                }
            } catch (loadError) {
                if (cancelled) return;

                if (isNotFoundError(loadError)) {
                    setProfileState("missing");
                    return;
                }

                if (isMigrationPendingError(loadError)) {
                    setMigrationPending(true);
                    return;
                }

                setError(loadError?.message || "Unable to load your portfolio profile.");
            }
        }

        loadProfile();

        return () => {
            cancelled = true;
        };
    }, [authLoading, user, isGuest]);

    const photoCount = useMemo(
        () =>
            (cover ? 1 : 0) +
            Object.values(photos).reduce(
                (total, items) => total + (items?.length || 0),
                0
            ),
        [cover, photos]
    );

    // ------------------------------------------------------------------
    // Field helpers
    // ------------------------------------------------------------------
    function updateProfile(field, value) {
        setProfile((current) => ({ ...current, [field]: value }));
    }

    function updateProject(field, value) {
        setProject((current) => ({ ...current, [field]: value }));
    }

    function addPhotos(group, event) {
        const files = Array.from(event.target.files || []);
        const valid = files.filter(
            (file) =>
                ["image/jpeg", "image/png", "image/webp"].includes(file.type) &&
                file.size <= 5 * 1024 * 1024
        );

        setPhotos((current) => ({
            ...current,
            [group]: [
                ...current[group],
                ...valid.map((file) => ({
                    id: `${file.name}-${file.lastModified}-${file.size}`,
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

    function addCover(event) {
        const file = event.target.files?.[0];

        if (!file) return;

        if (
            !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
            file.size > 5 * 1024 * 1024
        ) {
            setError("Cover image must be a JPG, PNG or WebP file under 5 MB.");
            return;
        }

        setError("");
        setCover({ id: `cover-${file.name}`, file, url: URL.createObjectURL(file) });
        event.target.value = "";
    }

    // ------------------------------------------------------------------
    // Step submissions
    // ------------------------------------------------------------------
    async function submitProfile(event) {
        event.preventDefault();

        setError("");

        if (!String(profile.profession || "").trim()) {
            setError("Profession is required for a portfolio profile.");
            return;
        }

        setSaving(true);

        try {
            const payload = {
                profession: String(profile.profession).trim(),
                professional_title: profile.professional_title || null,
                biography: profile.biography || null,
                skills: splitList(profile.skills),
                experience_years:
                    profile.experience_years === "" ? null : Number(profile.experience_years),
                region: profile.region || null,
                city: profile.city || null,
                working_location: profile.working_location || null,
                availability: profile.availability || "available",
                visibility: profile.visibility || "public",
                phone_visibility: profile.phone_visibility || "private",
            };

            if (payload.experience_years != null && !Number.isInteger(payload.experience_years)) {
                throw new Error("Experience must be a whole number of years.");
            }

            if (profileState === "exists") {
                await apiPatch("/portfolio/profile", payload);
            } else {
                await apiPost("/portfolio/profile", payload);
                setProfileState("exists");
            }

            setStep(2);
        } catch (submitError) {
            if (isMigrationPendingError(submitError)) {
                setMigrationPending(true);
            } else {
                setError(submitError?.message || "Unable to save your portfolio profile.");
            }
        } finally {
            setSaving(false);
        }
    }

    async function submitProject(event) {
        event.preventDefault();

        setError("");

        if (!String(project.title || "").trim()) {
            setError("Project title is required.");
            return;
        }

        setSaving(true);

        try {
            const payload = {
                title: String(project.title).trim(),
                description: project.description || null,
                category: project.category || null,
                status: project.status || "planning",
                start_date: project.start_date || null,
                completion_date: project.completion_date || null,
                progress_percent:
                    project.progress_percent === ""
                        ? null
                        : Number(project.progress_percent),
                location: project.location || null,
                visibility: project.visibility || "public",
                published_at:
                    (project.visibility || "public") === "public"
                        ? new Date().toISOString()
                        : null,
            };

            if (
                payload.progress_percent != null &&
                (!Number.isFinite(payload.progress_percent) ||
                    payload.progress_percent < 0 ||
                    payload.progress_percent > 100)
            ) {
                throw new Error("Progress must be between 0 and 100.");
            }

            const response = await apiPost("/portfolio/projects", payload);

            setProjectId(response?.data?.id || null);
            setStep(3);
        } catch (submitError) {
            if (isMigrationPendingError(submitError)) {
                setMigrationPending(true);
            } else {
                setError(submitError?.message || "Unable to create the portfolio project.");
            }
        } finally {
            setSaving(false);
        }
    }

    async function submitImages(event) {
        event.preventDefault();

        if (!projectId) {
            setStep(2);
            return;
        }

        setError("");
        setSaving(true);

        try {
            // Cover image: upload, then store the path on the project row.
            if (cover?.file) {
                const coverPath = await uploadPortfolioImage(
                    cover.file,
                    user.id,
                    projectId
                );

                await apiPatch(`/portfolio/projects/${projectId}`, {
                    cover_image_path: coverPath,
                });
            }

            // Photo sets: upload in bulk, then register every path with its
            // kind (gallery | before | after), caption, and display order.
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
                await apiPost(`/portfolio/projects/${projectId}/images`, {
                    images: registrations,
                });
            }

            navigate(`/workers/${user.id}/portfolio`);
        } catch (submitError) {
            if (isMigrationPendingError(submitError)) {
                setMigrationPending(true);
            } else {
                setError(
                    submitError?.message ||
                        "Some portfolio images could not be uploaded or registered."
                );
            }
        } finally {
            setSaving(false);
        }
    }

    // ------------------------------------------------------------------
    // Guards and states
    // ------------------------------------------------------------------
    if (!authLoading && (!user || isGuest)) {
        return (
            <Navigate
                to="/login"
                replace
                state={{
                    from: "/portfolio/create",
                    message:
                        "Please sign in or create an account to publish portfolio work.",
                }}
            />
        );
    }

    if (authLoading || profileState === "loading") {
        return (
            <main className="portfolio-create-page">
                <div className="portfolio-create-state">Loading your portfolio…</div>
            </main>
        );
    }

    if (migrationPending) {
        return (
            <main className="portfolio-create-page">
                <MigrationPendingState context="Portfolio publishing" />
            </main>
        );
    }

    return (
        <main className="portfolio-create-page">
            <header className="portfolio-create-header">
                <div>
                    <span>WORKER PORTFOLIO</span>
                    <h1>{profileState === "exists" ? "Publish a new project" : "Create your portfolio"}</h1>
                    <p>
                        Build a professional portfolio profile, then add projects with
                        before-and-after photos and progress updates.
                    </p>
                </div>
                <button type="button" onClick={() => navigate(-1)}>
                    <ArrowLeft size={17} /> Back
                </button>
            </header>

            <ol className="portfolio-create-steps" aria-label="Publishing steps">
                {[
                    [1, "Portfolio profile"],
                    [2, "Project details"],
                    [3, "Project photos"],
                ].map(([number, label]) => (
                    <li
                        key={number}
                        className={step === number ? "active" : step > number ? "done" : ""}
                    >
                        <span>{step > number ? <Check size={13} /> : number}</span>
                        {label}
                    </li>
                ))}
            </ol>

            {error && <div className="portfolio-create-error">{error}</div>}

            {step === 1 && (
                <form className="portfolio-create-form" onSubmit={submitProfile} noValidate>
                    <div className="portfolio-form-section">
                        <h2>Portfolio profile</h2>
                        <div className="portfolio-form-grid">
                            <label>
                                Profession *
                                <input
                                    value={profile.profession}
                                    onChange={(event) => updateProfile("profession", event.target.value)}
                                    placeholder="Painter, carpenter, electrician…"
                                    required
                                />
                            </label>
                            <label>
                                Professional title
                                <input
                                    value={profile.professional_title || ""}
                                    onChange={(event) => updateProfile("professional_title", event.target.value)}
                                    placeholder="Senior interior painter"
                                />
                            </label>
                            <label>
                                Region
                                <input
                                    value={profile.region || ""}
                                    onChange={(event) => updateProfile("region", event.target.value)}
                                    placeholder="Addis Ababa"
                                />
                            </label>
                            <label>
                                City
                                <input
                                    value={profile.city || ""}
                                    onChange={(event) => updateProfile("city", event.target.value)}
                                    placeholder="Bole"
                                />
                            </label>
                            <label>
                                Working location
                                <input
                                    value={profile.working_location || ""}
                                    onChange={(event) => updateProfile("working_location", event.target.value)}
                                    placeholder="Areas you serve"
                                />
                            </label>
                            <label>
                                Years of experience
                                <input
                                    type="number"
                                    min="0"
                                    step="1"
                                    value={profile.experience_years}
                                    onChange={(event) => updateProfile("experience_years", event.target.value)}
                                    placeholder="6"
                                />
                            </label>
                            <label>
                                Availability
                                <select
                                    value={profile.availability}
                                    onChange={(event) => updateProfile("availability", event.target.value)}
                                >
                                    {AVAILABILITY_OPTIONS.map(([value, label]) => (
                                        <option key={value} value={value}>{label}</option>
                                    ))}
                                </select>
                            </label>
                            <label>
                                Portfolio visibility
                                <select
                                    value={profile.visibility}
                                    onChange={(event) => updateProfile("visibility", event.target.value)}
                                >
                                    {VISIBILITY_OPTIONS.map(([value, label]) => (
                                        <option key={value} value={value}>{label}</option>
                                    ))}
                                </select>
                            </label>
                            <label>
                                Phone visibility
                                <select
                                    value={profile.phone_visibility}
                                    onChange={(event) => updateProfile("phone_visibility", event.target.value)}
                                >
                                    {PHONE_VISIBILITY_OPTIONS.map(([value, label]) => (
                                        <option key={value} value={value}>{label}</option>
                                    ))}
                                </select>
                            </label>
                        </div>

                        <label>
                            Skills (comma separated)
                            <input
                                value={profile.skills}
                                onChange={(event) => updateProfile("skills", event.target.value)}
                                placeholder="Painting, finish coating, color consulting"
                            />
                        </label>

                        <label>
                            Biography
                            <textarea
                                rows={5}
                                value={profile.biography || ""}
                                onChange={(event) => updateProfile("biography", event.target.value)}
                                placeholder="Describe your professional background and the work you take on…"
                            />
                        </label>
                    </div>

                    <button type="submit" className="portfolio-publish-button" disabled={saving}>
                        {saving ? "Saving…" : <>Save profile and continue <ArrowRight size={16} /></>}
                    </button>
                </form>
            )}

            {step === 2 && (
                <form className="portfolio-create-form" onSubmit={submitProject} noValidate>
                    <div className="portfolio-form-section">
                        <h2>Project details</h2>
                        <div className="portfolio-form-grid">
                            <label>
                                Project title *
                                <input
                                    value={project.title}
                                    onChange={(event) => updateProject("title", event.target.value)}
                                    placeholder="Modern office renovation"
                                    required
                                />
                            </label>
                            <label>
                                Category
                                <input
                                    value={project.category}
                                    onChange={(event) => updateProject("category", event.target.value)}
                                    placeholder="Renovation"
                                />
                            </label>
                            <label>
                                Location
                                <input
                                    value={project.location}
                                    onChange={(event) => updateProject("location", event.target.value)}
                                    placeholder="Kazanchis, Addis Ababa"
                                />
                            </label>
                            <label>
                                Status
                                <select
                                    value={project.status}
                                    onChange={(event) => updateProject("status", event.target.value)}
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
                                    value={toDateInput(project.start_date)}
                                    onChange={(event) => updateProject("start_date", event.target.value)}
                                />
                            </label>
                            <label>
                                Completion date
                                <input
                                    type="date"
                                    value={toDateInput(project.completion_date)}
                                    onChange={(event) => updateProject("completion_date", event.target.value)}
                                />
                            </label>
                            <label>
                                Progress percentage
                                <input
                                    type="number"
                                    min="0"
                                    max="100"
                                    step="1"
                                    value={project.progress_percent}
                                    onChange={(event) => updateProject("progress_percent", event.target.value)}
                                    placeholder="40"
                                />
                            </label>
                            <label>
                                Project visibility
                                <select
                                    value={project.visibility}
                                    onChange={(event) => updateProject("visibility", event.target.value)}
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
                                value={project.description}
                                onChange={(event) => updateProject("description", event.target.value)}
                                placeholder="Describe the project, goals and final outcome…"
                            />
                        </label>
                    </div>

                    <div className="portfolio-create-actions">
                        <button type="button" onClick={() => setStep(1)}>
                            <ArrowLeft size={16} /> Back to profile
                        </button>
                        <button type="submit" className="portfolio-publish-button" disabled={saving}>
                            {saving ? "Creating…" : <>Create project <ArrowRight size={16} /></>}
                        </button>
                    </div>
                </form>
            )}

            {step === 3 && (
                <form className="portfolio-create-form" onSubmit={submitImages} noValidate>
                    <div className="portfolio-form-section">
                        <h2>Project photos <span>{photoCount} selected</span></h2>

                        <div className="portfolio-photo-section">
                            <div className="portfolio-photo-heading">
                                <strong>Cover image</strong>
                                <span>Sets the project card cover</span>
                            </div>
                            <label className="portfolio-photo-upload">
                                <ImagePlus size={18} />
                                <span>{cover ? "Replace cover image" : "Add a cover image"}</span>
                                <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={addCover}
                                />
                            </label>
                            {cover && (
                                <div className="portfolio-photo-grid">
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
                            <div className="portfolio-photo-section" key={group}>
                                <div className="portfolio-photo-heading">
                                    <strong>{label}</strong>
                                    <span>{(photos[group] || []).length} photos</span>
                                </div>
                                <label className="portfolio-photo-upload">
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
                                    <div className="portfolio-photo-grid">
                                        {photos[group].map((photo) => (
                                            <div key={photo.id}>
                                                <img src={photo.url} alt={`${label} preview`} />
                                                <input
                                                    className="portfolio-photo-caption"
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

                    <div className="portfolio-create-actions">
                        <button type="button" onClick={() => setStep(2)}>
                            <ArrowLeft size={16} /> Back to project details
                        </button>
                        <button type="submit" className="portfolio-publish-button" disabled={saving}>
                            {saving ? "Publishing…" : <><Check size={18} /> Publish portfolio project</>}
                        </button>
                    </div>
                </form>
            )}
        </main>
    );
}
