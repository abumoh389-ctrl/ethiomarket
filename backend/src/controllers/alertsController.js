// backend/src/controllers/alertsController.js
// Standard owner-scoped CRUD against the job_alerts table.
// All operations are scoped to req.user.id — users can only see/manage their own alerts.

const ALLOWED_ALERT_FIELDS = [
    "keywords",
    "location",
    "profession",
    "category",
    "min_salary",
    "max_salary",
    "alert_type",
    "is_active",
    "notify_email",
    "notify_push",
];

// GET /alerts
exports.getAlerts = async (req, res, next) => {
    try {
        const { data, error } = await req.supabase
            .from("job_alerts")
            .select("*")
            .eq("user_id", req.user.id)
            .order("created_at", { ascending: false });

        if (error) throw error;

        return res.json({ success: true, data: data || [] });
    } catch (error) {
        next(error);
    }
};

// POST /alerts
exports.createAlert = async (req, res, next) => {
    try {
        const payload = { user_id: req.user.id };

        for (const field of ALLOWED_ALERT_FIELDS) {
            if (Object.prototype.hasOwnProperty.call(req.body, field)) {
                payload[field] = req.body[field];
            }
        }

        // keywords is the minimum required field
        if (!payload.keywords) {
            return res.status(400).json({
                success: false,
                message: "keywords is required to create an alert.",
            });
        }

        const { data, error } = await req.supabase
            .from("job_alerts")
            .insert(payload)
            .select()
            .single();

        if (error) throw error;

        return res.status(201).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

// PATCH /alerts/:id
exports.updateAlert = async (req, res, next) => {
    try {
        const updates = {};

        for (const field of ALLOWED_ALERT_FIELDS) {
            if (Object.prototype.hasOwnProperty.call(req.body, field)) {
                updates[field] = req.body[field];
            }
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid alert fields provided.",
            });
        }

        updates.updated_at = new Date().toISOString();

        const { data, error } = await req.supabase
            .from("job_alerts")
            .update(updates)
            .eq("id", req.params.id)
            .eq("user_id", req.user.id)
            .select()
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Alert not found or not yours.",
            });
        }

        return res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

// DELETE /alerts/:id
exports.deleteAlert = async (req, res, next) => {
    try {
        const { data, error } = await req.supabase
            .from("job_alerts")
            .delete()
            .eq("id", req.params.id)
            .eq("user_id", req.user.id)
            .select()
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Alert not found or not yours.",
            });
        }

        return res.json({ success: true, message: "Alert deleted." });
    } catch (error) {
        next(error);
    }
};
