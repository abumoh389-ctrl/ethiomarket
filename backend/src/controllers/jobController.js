
// backend/controllers/jobController.js

// ============================================
// GET ALL PUBLIC JOBS
// ============================================
exports.getJobs = async (req, res, next) => {
    try {
        const page = Math.max(1, Number(req.query.page) || 1);
        const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));

        let query = req.supabase
            .from("jobs_feed")
            .select("*", { count: "exact" });

        if (req.query.search) {
            query = query.ilike(
                "title",
                `%${String(req.query.search).trim().slice(0, 100)}%`
            );
        }

        if (req.query.city) {
            query = query.ilike(
                "city",
                `%${String(req.query.city).trim().slice(0, 100)}%`
            );
        }

        const { data, error, count } = await query
            .order("created_at", { ascending: false })
            .range((page - 1) * limit, page * limit - 1);

        if (error) throw error;

        return res.json({
            success: true,
            data: data || [],
            pagination: {
                page,
                limit,
                total: count || 0,
                totalPages: Math.ceil((count || 0) / limit),
            },
        });
    } catch (error) {
        next(error);
    }
};


// ============================================
// GET SINGLE PUBLIC JOB
// ============================================
exports.getJob = async (req, res, next) => {
    try {
        const { data, error } = await req.supabase
            .from("jobs_feed")
            .select("*")
            .eq("id", req.params.id)
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Job not found.",
            });
        }

        return res.json({
            success: true,
            data,
        });
    } catch (error) {
        next(error);
    }
};


// ============================================
// CREATE JOB
// New jobs always require admin approval
// ============================================
exports.createJob = async (req, res, next) => {
    try {
        const {
            title,
            description,
            category_id,
            required_skills,
            region,
            zone,
            city,
            area,
            budget_etb,
            budget_unit,
            budget_negotiable,
            start_date,
            deadline,
            duration_text,
            workers_needed,
            contact_method,
        } = req.body;

        const userId = req.user.id;

        const cleanTitle = String(title || "").trim();
        const cleanDescription = String(description || "").trim();
        const cleanRegion = String(region || "").trim();
        const cleanCity = String(city || "").trim();

        // Required fields
        if (!cleanTitle || !cleanDescription || !cleanRegion || !cleanCity) {
            return res.status(400).json({
                success: false,
                message: "Title, description, region and city are required.",
            });
        }

        if (cleanDescription.length < 10 || cleanDescription.length > 4000) {
            return res.status(400).json({
                success: false,
                message: "Description must contain between 10 and 4000 characters.",
            });
        }

        // Validate budget
        let cleanBudget = null;

        if (budget_etb !== null && budget_etb !== undefined && budget_etb !== "") {
            cleanBudget = Number(budget_etb);

            if (!Number.isFinite(cleanBudget) || cleanBudget < 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid job budget.",
                });
            }
        }

        // Validate workers
        const workers = Number(workers_needed || 1);

        if (!Number.isInteger(workers) || workers < 1) {
            return res.status(400).json({
                success: false,
                message: "Workers needed must be at least 1.",
            });
        }

        // Check user profile
        const { data: profile, error: profileError } = await req.supabase
            .from("profiles")
            .select("id")
            .eq("id", userId)
            .maybeSingle();

        if (profileError) throw profileError;

        if (!profile) {
            return res.status(409).json({
                success: false,
                message: "Your user profile is missing. Please complete your profile before posting a job.",
                code: "PROFILE_NOT_FOUND",
            });
        }

        // Insert job
        const { data, error } = await req.supabase
            .from("jobs")
            .insert({
                poster_id: userId,
                title: cleanTitle,
                description: cleanDescription,
                category_id: category_id || null,
                required_skills: Array.isArray(required_skills)
                    ? required_skills
                    : [],
                region: cleanRegion,
                zone: zone || null,
                city: cleanCity,
                area: area || null,
                budget_etb: cleanBudget,
                budget_unit: budget_unit || null,
                budget_negotiable: Boolean(budget_negotiable),
                start_date: start_date || null,
                deadline: deadline || null,
                duration_text: duration_text || null,
                workers_needed: workers,
                contact_method: contact_method || "in_app",

                // Moderation fields
                job_status: "open",
                moderation_status: "approved",
                moderated_by: null,
                moderated_at: null,
                rejection_reason: null,
            })
            .select()
            .single();

        if (error) throw error;

        return res.status(201).json({
            success: true,
            message: "Job submitted for admin approval.",
            data,
        });
    } catch (error) {
        next(error);
    }
};


// ============================================
// UPDATE OWN JOB
// Edited jobs return to pending moderation
// ============================================
exports.updateJob = async (req, res, next) => {
    try {
        const allowed = [
            "title",
            "description",
            "category_id",
            "required_skills",
            "region",
            "zone",
            "city",
            "area",
            "budget_etb",
            "budget_unit",
            "budget_negotiable",
            "start_date",
            "deadline",
            "duration_text",
            "workers_needed",
        ];

        const updates = {};

        for (const key of allowed) {
            if (Object.prototype.hasOwnProperty.call(req.body, key)) {
                updates[key] = req.body[key];
            }
        }

        if (!Object.keys(updates).length) {
            return res.status(400).json({
                success: false,
                message: "No valid job fields provided.",
            });
        }

        if (updates.title !== undefined) {
            updates.title = String(updates.title).trim();

            if (!updates.title) {
                return res.status(400).json({
                    success: false,
                    message: "Job title is required.",
                });
            }
        }

        if (updates.description !== undefined) {
            updates.description = String(updates.description).trim();

            if (
                updates.description.length < 10 ||
                updates.description.length > 4000
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Description must contain between 10 and 4000 characters.",
                });
            }
        }

        if (updates.budget_etb !== undefined) {
            if (updates.budget_etb === "") {
                updates.budget_etb = null;
            } else if (updates.budget_etb !== null) {
                const budget = Number(updates.budget_etb);

                if (!Number.isFinite(budget) || budget < 0) {
                    return res.status(400).json({
                        success: false,
                        message: "Invalid job budget.",
                    });
                }

                updates.budget_etb = budget;
            }
        }

        if (updates.workers_needed !== undefined) {
            const workers = Number(updates.workers_needed);

            if (!Number.isInteger(workers) || workers < 1) {
                return res.status(400).json({
                    success: false,
                    message: "Workers needed must be at least 1.",
                });
            }

            updates.workers_needed = workers;
        }

        if (
            updates.required_skills !== undefined &&
            !Array.isArray(updates.required_skills)
        ) {
            return res.status(400).json({
                success: false,
                message: "Required skills must be an array.",
            });
        }

        // Publishing edits remain approved; expiration/status is controlled separately.
        updates.moderation_status = "approved";
        updates.moderated_by = null;
        updates.moderated_at = null;
        updates.rejection_reason = null;
        updates.updated_at = new Date().toISOString();

        const { data, error } = await req.supabase
            .from("jobs")
            .update(updates)
            .eq("id", req.params.id)
            .eq("poster_id", req.user.id)
            .select()
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Job not found or you do not own this job.",
            });
        }

        return res.json({
            success: true,
            message: "Job updated and submitted for admin review.",
            data,
        });
    } catch (error) {
        next(error);
    }
};
