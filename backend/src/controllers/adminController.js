
// backend/controllers/adminController.js

// ============================================
// GET PENDING JOBS
// ============================================
exports.getPendingJobs = async (req, res, next) => {
    try {
        const page = Math.max(1, Number(req.query.page) || 1);
        const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));

        let query = req.supabase
            .from("jobs")
            .select("*", { count: "exact" })
            .eq("moderation_status", "pending");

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
// GET ALL JOBS FOR ADMIN
// ============================================
exports.getAllJobs = async (req, res, next) => {
    try {
        const page = Math.max(1, Number(req.query.page) || 1);
        const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 12));

        let query = req.supabase
            .from("jobs")
            .select("*", { count: "exact" });

        const allowedStatuses = [
            "pending",
            "approved",
            "rejected",
            "removed",
        ];

        if (req.query.status) {
            if (!allowedStatuses.includes(req.query.status)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid moderation status.",
                });
            }

            query = query.eq("moderation_status", req.query.status);
        }

        if (req.query.search) {
            query = query.ilike(
                "title",
                `%${String(req.query.search).trim().slice(0, 100)}%`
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
// APPROVE JOB
// ============================================
exports.approveJob = async (req, res, next) => {
    try {
        const jobId = req.params.id;

        const { data, error } = await req.supabase
            .from("jobs")
            .update({
                moderation_status: "approved",
                moderated_by: req.user.id,
                moderated_at: new Date().toISOString(),
                rejection_reason: null,
                updated_at: new Date().toISOString(),
            })
            .eq("id", jobId)
            .eq("moderation_status", "pending")
            .select()
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Pending job not found or it has already been reviewed.",
            });
        }

        return res.json({
            success: true,
            message: "Job approved successfully.",
            data,
        });
    } catch (error) {
        next(error);
    }
};


// ============================================
// REJECT JOB
// ============================================
exports.getDashboard = async (req, res, next) => {
    try {
        const tables = [
            ["profiles", "profiles"],
            ["products", "products"],
            ["worker_profiles", "workerProfiles"],
            ["worker_services", "workerServices"],
            ["jobs", "dailyJobs"],
            ["job_posts", "organizationJobs"],
            ["admin_logs", "adminLogs"],
        ];

        const counts = {};

        await Promise.all(tables.map(async ([table, key]) => {
            const { count, error } = await req.supabase
                .from(table)
                .select("id", { count: "exact", head: true });

            if (error) throw error;
            counts[key] = count || 0;
        }));

        const [{ count: activeProducts, error: activeError },
            { count: soldProducts, error: soldError },
            { count: pausedProducts, error: pausedError }] = await Promise.all([
                req.supabase.from("products").select("id", { count: "exact", head: true }).eq("availability", "active").eq("moderation_status", "approved"),
                req.supabase.from("products").select("id", { count: "exact", head: true }).eq("availability", "sold"),
                req.supabase.from("products").select("id", { count: "exact", head: true }).eq("availability", "paused"),
            ]);

        if (activeError) throw activeError;
        if (soldError) throw soldError;
        if (pausedError) throw pausedError;

        return res.json({
            success: true,
            data: {
                ...counts,
                activeProducts: activeProducts || 0,
                soldProducts: soldProducts || 0,
                pausedProducts: pausedProducts || 0,
            },
        });
    } catch (error) {
        next(error);
    }
};

exports.getPendingItems = async (req, res, next) => {
    return exports.getPendingJobs(req, res, next);
};

exports.getReports = async (req, res, next) => {
    try {
        const { data, error } = await req.supabase
            .from("reports")
            .select("*")
            .order("created_at", { ascending: false });

        if (error) {
            if (error.code === "42P01") {
                return res.status(404).json({
                    success: false,
                    message: "The reports table is not configured.",
                    code: "REPORTS_TABLE_MISSING",
                });
            }
            throw error;
        }

        return res.json({ success: true, data: data || [] });
    } catch (error) {
        next(error);
    }
};

exports.moderateItem = async (req, res, next) => {
    try {
        const targetType = String(req.body.target_type || "").trim();
        const action = String(req.body.action || "").trim().toLower();

        if (!targetType || !["approve", "reject", "hide", "restore", "remove"].includes(action)) {
            return res.status(400).json({
                success: false,
                message: "A valid target type and moderation action are required.",
            });
        }

        const targets = {
            product: ["products", "moderation_status", "approved", "rejected", "removed"],
            worker: ["worker_services", "moderation_status", "approved", "rejected", "removed"],
            daily_job: ["jobs", "moderation_status", "approved", "rejected", "removed"],
            organization_job: ["job_posts", "status", "approved", "rejected", "removed"],
        };

        const target = targets[targetType];

        if (!target) {
            return res.status(400).json({
                success: false,
                message: "Unsupported moderation target type.",
            });
        }

        const [table, statusColumn, approvedStatus, rejectedStatus, removedStatus] = target;
        const nextStatus = action === "approve" || action === "restore"
            ? approvedStatus
            : action === "reject"
                ? rejectedStatus
                : removedStatus;

        const { data: existing, error: existingError } = await req.supabase
            .from(table)
            .select(`id,${statusColumn}`)
            .eq("id", req.params.id)
            .maybeSingle();

        if (existingError) throw existingError;

        if (!existing) {
            return res.status(404).json({
                success: false,
                message: "Target record not found.",
            });
        }

        const previousStatus = existing[statusColumn];

        const updates = {
            [statusColumn]: nextStatus,
            updated_at: new Date().toISOString(),
        };

        const { data, error } = await req.supabase
            .from(table)
            .update(updates)
            .eq("id", req.params.id)
            .select()
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Target record not found.",
            });
        }

        await req.supabase.from("admin_logs").insert({
            admin_id: req.user.id,
            action: `moderate_${targetType}_${action}`,
            target_type: targetType,
            target_id: String(req.params.id),
            details: { previous_status: previousStatus, new_status: nextStatus },
        });

        return res.json({ success: true, data, message: "Moderation action applied." });
    } catch (error) {
        next(error);
    }
};

exports.rejectJob = async (req, res, next) => {
    try {
        const jobId = req.params.id;
        const reason = String(req.body.rejection_reason || "").trim();

        if (!reason) {
            return res.status(400).json({
                success: false,
                message: "Please provide a rejection reason.",
            });
        }

        if (reason.length > 1000) {
            return res.status(400).json({
                success: false,
                message: "Rejection reason cannot exceed 1000 characters.",
            });
        }

        const { data, error } = await req.supabase
            .from("jobs")
            .update({
                moderation_status: "rejected",
                moderated_by: req.user.id,
                moderated_at: new Date().toISOString(),
                rejection_reason: reason,
                updated_at: new Date().toISOString(),
            })
            .eq("id", jobId)
            .eq("moderation_status", "pending")
            .select()
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Pending job not found or it has already been reviewed.",
            });
        }

        return res.json({
            success: true,
            message: "Job rejected successfully.",
            data,
        });
    } catch (error) {
        next(error);
    }
};
