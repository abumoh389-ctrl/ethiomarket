
const { createUserClient } = require("../config/supabase");

async function requireAuth(req, res, next) {
    try {
        const header = req.headers.authorization || "";

        if (!header.startsWith("Bearer ")) {
            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
        }

        const token = header.slice(7).trim();

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Access token is missing.",
            });
        }

        const supabase = createUserClient(token);

        const {
            data: { user },
            error,
        } = await supabase.auth.getUser(token);

        if (error || !user) {
            return res.status(401).json({
                success: false,
                message: "Invalid or expired access token.",
            });
        }

        req.supabase = supabase;
        req.user = user;

        next();
    } catch (error) {
        next(error);
    }
}

async function requireAdmin(req, res, next) {
    try {
        const { data, error } = await req.supabase
            .from("user_roles")
            .select("role")
            .eq("user_id", req.user.id);

        if (error) {
            return res.status(403).json({
                success: false,
                message: "Could not verify administrator permissions.",
            });
        }

        const isAdmin = (data || []).some(
            (item) => String(item.role).toLowerCase() === "admin"
        );

        if (!isAdmin) {
            return res.status(403).json({
                success: false,
                message: "Administrator access required.",
            });
        }

        next();
    } catch (error) {
        next(error);
    }
}

module.exports = {
    requireAuth,
    requireAdmin,
};
