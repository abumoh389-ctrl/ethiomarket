
exports.getMyProfile = async (req, res, next) => {
    try {
        const { data, error } = await req.supabase
            .from("profiles")
            .select("*")
            .eq("id", req.user.id)
            .maybeSingle();

        if (error) throw error;

        res.json({
            success: true,
            data,
        });
    } catch (error) {
        next(error);
    }
};

exports.updateMyProfile = async (req, res, next) => {
    try {
        const allowed = [
            "full_name",
            "avatar_path",
            "bio",
            "language",
            "region",
            "city",
        ];

        const updates = {};

        for (const key of allowed) {
            if (Object.prototype.hasOwnProperty.call(req.body, key)) {
                updates[key] = req.body[key];
            }
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid profile fields provided.",
            });
        }

        updates.updated_at = new Date().toISOString();

        const { data, error } = await req.supabase
            .from("profiles")
            .update(updates)
            .eq("id", req.user.id)
            .select()
            .single();

        if (error) throw error;

        res.json({
            success: true,
            message: "Profile updated.",
            data,
        });
    } catch (error) {
        next(error);
    }
};

exports.getNotifications = async (req, res, next) => {
    try {
        const { data, error } = await req.supabase
            .from("notifications")
            .select("*")
            .eq("user_id", req.user.id)
            .order("created_at", { ascending: false })
            .limit(50);

        if (error) throw error;

        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
};
