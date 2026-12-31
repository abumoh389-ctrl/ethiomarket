// Requires migration 001_social_engagement.sql

// POST /users/:userId/follow
exports.follow = async (req, res, next) => {
    try {
        const followedId = req.params.userId;

        if (!followedId) {
            return res.status(400).json({
                success: false,
                message: "Target user ID is required.",
            });
        }

        if (req.user.id === followedId) {
            return res.status(400).json({
                success: false,
                message: "You cannot follow yourself.",
            });
        }

        const { data, error } = await req.supabase
            .from("follows")
            .insert({ follower_id: req.user.id, followed_id: followedId })
            .select()
            .maybeSingle();

        if (error) {
            // Duplicate follow — treat as idempotent success
            if (error.code === "23505") {
                const { data: existing } = await req.supabase
                    .from("follows")
                    .select("*")
                    .eq("follower_id", req.user.id)
                    .eq("followed_id", followedId)
                    .maybeSingle();

                return res.json({ success: true, data: existing });
            }

            throw error;
        }

        res.status(201).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

// DELETE /users/:userId/follow
exports.unfollow = async (req, res, next) => {
    try {
        const followedId = req.params.userId;

        if (!followedId) {
            return res.status(400).json({
                success: false,
                message: "Target user ID is required.",
            });
        }

        const { error } = await req.supabase
            .from("follows")
            .delete()
            .eq("follower_id", req.user.id)
            .eq("followed_id", followedId);

        if (error) throw error;

        res.json({ success: true });
    } catch (error) {
        next(error);
    }
};

// GET /users/:userId/follow-status
exports.getFollowStatus = async (req, res, next) => {
    try {
        const followedId = req.params.userId;

        if (!followedId) {
            return res.status(400).json({
                success: false,
                message: "Target user ID is required.",
            });
        }

        const { count, error } = await req.supabase
            .from("follows")
            .select("*", { count: "exact", head: true })
            .eq("follower_id", req.user.id)
            .eq("followed_id", followedId);

        if (error) throw error;

        res.json({
            success: true,
            data: {
                following: count > 0,
                followedId,
            },
        });
    } catch (error) {
        next(error);
    }
};

// GET /users/:userId/followers
exports.getFollowers = async (req, res, next) => {
    try {
        const userId = req.params.userId;

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: "User ID is required.",
            });
        }

        // Check target profile visibility
        const { data: settings } = await req.supabase
            .from("user_settings")
            .select("profile_visibility")
            .eq("user_id", userId)
            .maybeSingle();

        if (settings && settings.profile_visibility === "private" && req.user.id !== userId) {
            return res.json({ success: true, data: [] });
        }

        const { data, error } = await req.supabase
            .from("follows")
            .select("follower_id, profiles!follows_follower_id_fkey(id, full_name, avatar_path, bio, region)")
            .eq("followed_id", userId);

        if (error) throw error;

        const followers = (data || []).map((row) => row.profiles).filter(Boolean);

        res.json({ success: true, data: followers });
    } catch (error) {
        next(error);
    }
};

// GET /users/:userId/following
exports.getFollowing = async (req, res, next) => {
    try {
        const userId = req.params.userId;

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: "User ID is required.",
            });
        }

        // Check target profile visibility
        const { data: settings } = await req.supabase
            .from("user_settings")
            .select("profile_visibility")
            .eq("user_id", userId)
            .maybeSingle();

        if (settings && settings.profile_visibility === "private" && req.user.id !== userId) {
            return res.json({ success: true, data: [] });
        }

        const { data, error } = await req.supabase
            .from("follows")
            .select("followed_id, profiles!follows_followed_id_fkey(id, full_name, avatar_path, bio, region)")
            .eq("follower_id", userId);

        if (error) throw error;

        const following = (data || []).map((row) => row.profiles).filter(Boolean);

        res.json({ success: true, data: following });
    } catch (error) {
        next(error);
    }
};

// GET /users/:userId/follow-counts
exports.getCounts = async (req, res, next) => {
    try {
        const userId = req.params.userId;

        if (!userId) {
            return res.status(400).json({
                success: false,
                message: "User ID is required.",
            });
        }

        const [followersResult, followingResult] = await Promise.all([
            req.supabase
                .from("follows")
                .select("*", { count: "exact", head: true })
                .eq("followed_id", userId),
            req.supabase
                .from("follows")
                .select("*", { count: "exact", head: true })
                .eq("follower_id", userId),
        ]);

        if (followersResult.error) throw followersResult.error;
        if (followingResult.error) throw followingResult.error;

        res.json({
            success: true,
            data: {
                followers: followersResult.count || 0,
                following: followingResult.count || 0,
            },
        });
    } catch (error) {
        next(error);
    }
};
