/*
 * portfolioController.js
 *
 * MIGRATION NOTE: All handlers in this file depend on tables introduced in
 *   backend/migrations/002_portfolio.sql
 * That migration is PREPARED but awaiting explicit approval and has NOT been
 * executed against any production database.  Until the migration runs, every
 * handler below will return a Supabase "relation does not exist" error, which
 * the caller should surface as "awaiting database migration approval".
 *
 * Affected tables:
 *   portfolio_profiles, portfolio_projects,
 *   portfolio_project_images, portfolio_progress_updates
 */

// ---------------------------------------------------------------------------
// Allow-lists
// ---------------------------------------------------------------------------

const PROFILE_FIELDS = [
    "profession",
    "professional_title",
    "biography",
    "experience_years",
    "skills",
    "qualifications",
    "certificates",
    "languages",
    "services_offered",
    "availability",
    "region",
    "city",
    "working_location",
    "contact_preference",
    "visibility",
    "phone_visibility",
];

const PROJECT_FIELDS = [
    "title",
    "description",
    "category",
    "cover_image_path",
    "location",
    "start_date",
    "completion_date",
    "status",
    "progress_percent",
    "visibility",
    "published_at",
];

const VALID_STATUSES = ["planning", "in_progress", "completed", "archived"];
const VALID_VISIBILITY = ["public", "followers", "private"];
const VALID_IMAGE_KINDS = ["gallery", "before", "after", "progress"];

// ---------------------------------------------------------------------------
// Helper: extract only allow-listed fields present in the source object
// ---------------------------------------------------------------------------
function pickFields(source, fields) {
    const result = {};
    for (const key of fields) {
        if (Object.prototype.hasOwnProperty.call(source, key)) {
            result[key] = source[key];
        }
    }
    return result;
}

// ---------------------------------------------------------------------------
// Portfolio profile - owner
// ---------------------------------------------------------------------------

/**
 * GET /api/portfolio/profile
 * Returns the caller's portfolio profile.
 */
exports.getMyPortfolioProfile = async (req, res, next) => {
    try {
        const { data, error } = await req.supabase
            .from("portfolio_profiles")
            .select("*")
            .eq("user_id", req.user.id)
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Portfolio profile not found.",
            });
        }

        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

/**
 * POST /api/portfolio/profile
 * Creates the caller's portfolio profile.  profession is required.
 */
exports.createPortfolioProfile = async (req, res, next) => {
    try {
        const payload = pickFields(req.body, PROFILE_FIELDS);

        if (!payload.profession || !String(payload.profession).trim()) {
            return res.status(400).json({
                success: false,
                message: "profession is required.",
            });
        }

        payload.profession = String(payload.profession).trim();
        payload.user_id = req.user.id;

        if (
            payload.visibility !== undefined &&
            !VALID_VISIBILITY.includes(payload.visibility)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid visibility value. Use public, followers, or private.",
            });
        }

        if (
            payload.experience_years !== undefined &&
            payload.experience_years !== null
        ) {
            const years = Number(payload.experience_years);
            if (!Number.isInteger(years) || years < 0) {
                return res.status(400).json({
                    success: false,
                    message: "experience_years must be a non-negative integer.",
                });
            }
            payload.experience_years = years;
        }

        const { data, error } = await req.supabase
            .from("portfolio_profiles")
            .insert(payload)
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: "Portfolio profile created.",
            data,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * PATCH /api/portfolio/profile
 * Updates the caller's portfolio profile.
 */
exports.updatePortfolioProfile = async (req, res, next) => {
    try {
        const updates = pickFields(req.body, PROFILE_FIELDS);

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid portfolio profile fields provided.",
            });
        }

        if (
            updates.visibility !== undefined &&
            !VALID_VISIBILITY.includes(updates.visibility)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid visibility value. Use public, followers, or private.",
            });
        }

        if (updates.profession !== undefined) {
            updates.profession = String(updates.profession).trim();
            if (!updates.profession) {
                return res.status(400).json({
                    success: false,
                    message: "profession cannot be empty.",
                });
            }
        }

        if (
            updates.experience_years !== undefined &&
            updates.experience_years !== null
        ) {
            const years = Number(updates.experience_years);
            if (!Number.isInteger(years) || years < 0) {
                return res.status(400).json({
                    success: false,
                    message: "experience_years must be a non-negative integer.",
                });
            }
            updates.experience_years = years;
        }

        updates.updated_at = new Date().toISOString();

        const { data, error } = await req.supabase
            .from("portfolio_profiles")
            .update(updates)
            .eq("user_id", req.user.id)
            .select()
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Portfolio profile not found or not yours.",
            });
        }

        res.json({
            success: true,
            message: "Portfolio profile updated.",
            data,
        });
    } catch (error) {
        next(error);
    }
};

// ---------------------------------------------------------------------------
// Portfolio profile - public read
// ---------------------------------------------------------------------------

/**
 * GET /api/portfolios/:userId
 * Public read of a portfolio profile.
 * Anonymous callers see only public profiles.
 * The profile owner always sees their own profile regardless of visibility.
 */
exports.getPortfolioProfile = async (req, res, next) => {
    try {
        const { userId } = req.params;

        const { data, error } = await req.supabase
            .from("portfolio_profiles")
            .select("*")
            .eq("user_id", userId)
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Portfolio profile not found.",
            });
        }

        // Owner always has access.
        const isOwner = req.user && req.user.id === data.user_id;

        if (!isOwner && data.visibility !== "public") {
            return res.status(404).json({
                success: false,
                message: "Portfolio profile not found.",
            });
        }

        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

// ---------------------------------------------------------------------------
// Projects - listing
// ---------------------------------------------------------------------------

/**
 * GET /api/portfolio/projects
 * Returns projects for the caller's portfolio profile.
 */
exports.getProjects = async (req, res, next) => {
    try {
        const { data: profile, error: profileError } = await req.supabase
            .from("portfolio_profiles")
            .select("id")
            .eq("user_id", req.user.id)
            .maybeSingle();

        if (profileError) throw profileError;

        if (!profile) {
            return res.status(404).json({
                success: false,
                message: "Portfolio profile not found. Create one first.",
            });
        }

        const { data, error } = await req.supabase
            .from("portfolio_projects")
            .select("*")
            .eq("portfolio_profile_id", profile.id)
            .order("created_at", { ascending: false });

        if (error) throw error;

        res.json({ success: true, data: data || [] });
    } catch (error) {
        next(error);
    }
};

/**
 * GET /api/portfolio-projects/:projectId
 * Public read of a single project (with images).
 * Both the project and its parent portfolio profile must be public,
 * unless the caller is the owner.
 */
exports.getProject = async (req, res, next) => {
    try {
        const { projectId } = req.params;

        const { data: project, error } = await req.supabase
            .from("portfolio_projects")
            .select(
                "*, portfolio_profiles ( id, user_id, profession, professional_title, visibility )"
            )
            .eq("id", projectId)
            .maybeSingle();

        if (error) throw error;

        if (!project) {
            return res.status(404).json({
                success: false,
                message: "Project not found.",
            });
        }

        const parentProfile = project.portfolio_profiles;
        const isOwner =
            req.user &&
            parentProfile &&
            req.user.id === parentProfile.user_id;

        if (!isOwner) {
            if (project.visibility !== "public") {
                return res.status(404).json({
                    success: false,
                    message: "Project not found.",
                });
            }
            if (parentProfile && parentProfile.visibility !== "public") {
                return res.status(404).json({
                    success: false,
                    message: "Project not found.",
                });
            }
        }

        const { data: images, error: imgError } = await req.supabase
            .from("portfolio_project_images")
            .select("*")
            .eq("project_id", projectId)
            .order("display_order", { ascending: true });

        if (imgError) throw imgError;

        res.json({
            success: true,
            data: { ...project, images: images || [] },
        });
    } catch (error) {
        next(error);
    }
};

// ---------------------------------------------------------------------------
// Projects - owner CRUD
// ---------------------------------------------------------------------------

/**
 * POST /api/portfolio/projects
 * Creates a project under the caller's portfolio profile.  title is required.
 */
exports.createProject = async (req, res, next) => {
    try {
        const { data: profile, error: profileError } = await req.supabase
            .from("portfolio_profiles")
            .select("id")
            .eq("user_id", req.user.id)
            .maybeSingle();

        if (profileError) throw profileError;

        if (!profile) {
            return res.status(404).json({
                success: false,
                message: "Portfolio profile not found. Create one first.",
            });
        }

        const payload = pickFields(req.body, PROJECT_FIELDS);

        if (!payload.title || !String(payload.title).trim()) {
            return res.status(400).json({
                success: false,
                message: "title is required.",
            });
        }

        payload.title = String(payload.title).trim();

        if (
            payload.status !== undefined &&
            !VALID_STATUSES.includes(payload.status)
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Invalid status. Use planning, in_progress, completed, or archived.",
            });
        }

        if (
            payload.visibility !== undefined &&
            !VALID_VISIBILITY.includes(payload.visibility)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid visibility value. Use public, followers, or private.",
            });
        }

        if (
            payload.progress_percent !== undefined &&
            payload.progress_percent !== null
        ) {
            const pct = Number(payload.progress_percent);
            if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
                return res.status(400).json({
                    success: false,
                    message: "progress_percent must be between 0 and 100.",
                });
            }
            payload.progress_percent = pct;
        }

        // Auto-capture completion_date when status is set to completed.
        if (payload.status === "completed" && !payload.completion_date) {
            payload.completion_date = new Date().toISOString().slice(0, 10);
        }

        payload.portfolio_profile_id = profile.id;

        const { data, error } = await req.supabase
            .from("portfolio_projects")
            .insert(payload)
            .select()
            .single();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: "Project created.",
            data,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * PATCH /api/portfolio/projects/:projectId
 * Updates a project.  Enforces ownership via the portfolio_profile join.
 * When status changes to 'completed' and completion_date is not in the body,
 * completion_date is set to today's date.
 */
exports.updateProject = async (req, res, next) => {
    try {
        const { projectId } = req.params;

        // Verify ownership.
        const { data: existing, error: fetchError } = await req.supabase
            .from("portfolio_projects")
            .select(
                "id, status, completion_date, portfolio_profiles!inner ( user_id )"
            )
            .eq("id", projectId)
            .maybeSingle();

        if (fetchError) throw fetchError;

        if (
            !existing ||
            !existing.portfolio_profiles ||
            existing.portfolio_profiles.user_id !== req.user.id
        ) {
            return res.status(404).json({
                success: false,
                message: "Project not found or not yours.",
            });
        }

        const updates = pickFields(req.body, PROJECT_FIELDS);

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid project fields provided.",
            });
        }

        if (
            updates.status !== undefined &&
            !VALID_STATUSES.includes(updates.status)
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "Invalid status. Use planning, in_progress, completed, or archived.",
            });
        }

        if (
            updates.visibility !== undefined &&
            !VALID_VISIBILITY.includes(updates.visibility)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid visibility value. Use public, followers, or private.",
            });
        }

        if (
            updates.progress_percent !== undefined &&
            updates.progress_percent !== null
        ) {
            const pct = Number(updates.progress_percent);
            if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
                return res.status(400).json({
                    success: false,
                    message: "progress_percent must be between 0 and 100.",
                });
            }
            updates.progress_percent = pct;
        }

        // Auto-capture completion_date when transitioning to completed.
        const statusChangingToCompleted =
            updates.status === "completed" && existing.status !== "completed";

        if (statusChangingToCompleted && !updates.completion_date) {
            updates.completion_date = new Date().toISOString().slice(0, 10);
        }

        updates.updated_at = new Date().toISOString();

        const { data, error } = await req.supabase
            .from("portfolio_projects")
            .update(updates)
            .eq("id", projectId)
            .select()
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Project not found or not yours.",
            });
        }

        res.json({
            success: true,
            message: "Project updated.",
            data,
        });
    } catch (error) {
        next(error);
    }
};

/**
 * PATCH /api/portfolio/projects/:projectId/archive
 * Sets status to 'archived'.
 */
exports.archiveProject = async (req, res, next) => {
    try {
        const { projectId } = req.params;

        // Verify ownership.
        const { data: existing, error: fetchError } = await req.supabase
            .from("portfolio_projects")
            .select("id, portfolio_profiles!inner ( user_id )")
            .eq("id", projectId)
            .maybeSingle();

        if (fetchError) throw fetchError;

        if (
            !existing ||
            !existing.portfolio_profiles ||
            existing.portfolio_profiles.user_id !== req.user.id
        ) {
            return res.status(404).json({
                success: false,
                message: "Project not found or not yours.",
            });
        }

        const { data, error } = await req.supabase
            .from("portfolio_projects")
            .update({
                status: "archived",
                updated_at: new Date().toISOString(),
            })
            .eq("id", projectId)
            .select()
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Project not found or not yours.",
            });
        }

        res.json({
            success: true,
            message: "Project archived.",
            data,
        });
    } catch (error) {
        next(error);
    }
};

// ---------------------------------------------------------------------------
// Project images
// ---------------------------------------------------------------------------

/**
 * POST /api/portfolio/projects/:projectId/images
 * Registers an array of already-uploaded images for a project.
 *
 * Body: { images: [ { image_path, caption?, kind?, display_order? }, ... ] }
 *
 * image_path is required for every entry.
 * kind must be one of: gallery | before | after | progress (default: gallery).
 */
exports.addProjectImages = async (req, res, next) => {
    try {
        const { projectId } = req.params;

        // Verify ownership.
        const { data: project, error: projectError } = await req.supabase
            .from("portfolio_projects")
            .select("id, portfolio_profiles!inner ( user_id )")
            .eq("id", projectId)
            .maybeSingle();

        if (projectError) throw projectError;

        if (
            !project ||
            !project.portfolio_profiles ||
            project.portfolio_profiles.user_id !== req.user.id
        ) {
            return res.status(404).json({
                success: false,
                message: "Project not found or not yours.",
            });
        }

        const rawImages = req.body.images;

        if (!Array.isArray(rawImages) || rawImages.length === 0) {
            return res.status(400).json({
                success: false,
                message: "images must be a non-empty array.",
            });
        }

        const rows = [];

        for (let i = 0; i < rawImages.length; i++) {
            const img = rawImages[i];

            if (!img || typeof img !== "object") {
                return res.status(400).json({
                    success: false,
                    message: `images[${i}] is not an object.`,
                });
            }

            const imagePath = img.image_path
                ? String(img.image_path).trim()
                : "";

            if (!imagePath) {
                return res.status(400).json({
                    success: false,
                    message: `images[${i}].image_path is required.`,
                });
            }

            const kind =
                img.kind !== undefined ? String(img.kind).trim() : "gallery";

            if (!VALID_IMAGE_KINDS.includes(kind)) {
                return res.status(400).json({
                    success: false,
                    message: `images[${i}].kind must be one of: gallery, before, after, progress.`,
                });
            }

            const caption =
                img.caption !== undefined && img.caption !== null
                    ? String(img.caption).trim()
                    : null;

            const rawOrder = img.display_order;
            const displayOrder = rawOrder !== undefined
                ? Number(rawOrder)
                : 0;

            rows.push({
                project_id: projectId,
                image_path: imagePath,
                caption,
                kind,
                display_order: Number.isFinite(displayOrder) ? displayOrder : 0,
            });
        }

        const { data, error } = await req.supabase
            .from("portfolio_project_images")
            .insert(rows)
            .select();

        if (error) throw error;

        res.status(201).json({
            success: true,
            message: "Images registered.",
            data: data || [],
        });
    } catch (error) {
        next(error);
    }
};

// ---------------------------------------------------------------------------
// Project - owner admin view (includes non-public projects)
// ---------------------------------------------------------------------------

/**
 * GET /api/portfolio/projects/:projectId/admin
 * Returns a project owned by the caller regardless of visibility.
 */
exports.getProjectAdmin = async (req, res, next) => {
    try {
        const { projectId } = req.params;

        const { data: project, error } = await req.supabase
            .from("portfolio_projects")
            .select(
                "*, portfolio_profiles!inner ( user_id )"
            )
            .eq("id", projectId)
            .maybeSingle();

        if (error) throw error;

        if (
            !project ||
            !project.portfolio_profiles ||
            project.portfolio_profiles.user_id !== req.user.id
        ) {
            return res.status(404).json({
                success: false,
                message: "Project not found or not yours.",
            });
        }

        res.json({ success: true, data: project });
    } catch (error) {
        next(error);
    }
};

// ---------------------------------------------------------------------------
// Progress updates
// ---------------------------------------------------------------------------

/**
 * POST /api/portfolio/projects/:projectId/updates
 * Publishes a progress update.  Also updates the parent project's status and
 * progress_percent when status_after is provided.
 *
 * Body: {
 *   body:              string (required),
 *   photos?:           string[],
 *   status_after?:     "planning" | "in_progress" | "completed" | "archived",
 *   progress_percent?: 0-100
 * }
 */
exports.createProgressUpdate = async (req, res, next) => {
    try {
        const { projectId } = req.params;

        // Verify project ownership.
        const { data: project, error: projectError } = await req.supabase
            .from("portfolio_projects")
            .select(
                "id, status, completion_date, portfolio_profiles!inner ( user_id )"
            )
            .eq("id", projectId)
            .maybeSingle();

        if (projectError) throw projectError;

        if (
            !project ||
            !project.portfolio_profiles ||
            project.portfolio_profiles.user_id !== req.user.id
        ) {
            return res.status(404).json({
                success: false,
                message: "Project not found or not yours.",
            });
        }

        // Validate body.
        const body =
            req.body.body !== undefined
                ? String(req.body.body).trim()
                : "";

        if (!body) {
            return res.status(400).json({
                success: false,
                message: "body is required.",
            });
        }

        // Validate status_after.
        const statusAfter =
            req.body.status_after !== undefined &&
            req.body.status_after !== null
                ? String(req.body.status_after).trim()
                : null;

        if (statusAfter !== null && !VALID_STATUSES.includes(statusAfter)) {
            return res.status(400).json({
                success: false,
                message:
                    "Invalid status_after. Use planning, in_progress, completed, or archived.",
            });
        }

        // Validate progress_percent.
        let progressPercent = null;

        if (
            req.body.progress_percent !== undefined &&
            req.body.progress_percent !== null
        ) {
            progressPercent = Number(req.body.progress_percent);
            if (
                !Number.isFinite(progressPercent) ||
                progressPercent < 0 ||
                progressPercent > 100
            ) {
                return res.status(400).json({
                    success: false,
                    message: "progress_percent must be between 0 and 100.",
                });
            }
        }

        // Validate photos.
        const rawPhotos = req.body.photos;
        let cleanPhotos = null;

        if (rawPhotos !== undefined && rawPhotos !== null) {
            if (!Array.isArray(rawPhotos)) {
                return res.status(400).json({
                    success: false,
                    message: "photos must be an array of strings.",
                });
            }
            cleanPhotos = rawPhotos
                .map((p) => String(p).trim())
                .filter(Boolean);
        }

        // Insert progress update.
        const { data: update, error: insertError } = await req.supabase
            .from("portfolio_progress_updates")
            .insert({
                project_id: projectId,
                author_id: req.user.id,
                body,
                photos: cleanPhotos,
                status_after: statusAfter,
                progress_percent: progressPercent,
            })
            .select()
            .single();

        if (insertError) throw insertError;

        // When status_after is provided, propagate it to the project row.
        if (statusAfter !== null) {
            const projectUpdates = { status: statusAfter };

            if (progressPercent !== null) {
                projectUpdates.progress_percent = progressPercent;
            }

            // Auto-capture completion_date when moving to completed.
            if (
                statusAfter === "completed" &&
                project.status !== "completed"
            ) {
                projectUpdates.completion_date =
                    project.completion_date ||
                    new Date().toISOString().slice(0, 10);
            }

            projectUpdates.updated_at = new Date().toISOString();

            const { error: projectUpdateError } = await req.supabase
                .from("portfolio_projects")
                .update(projectUpdates)
                .eq("id", projectId);

            if (projectUpdateError) throw projectUpdateError;
        }

        res.status(201).json({
            success: true,
            message: "Progress update published.",
            data: update,
        });
    } catch (error) {
        next(error);
    }
};
