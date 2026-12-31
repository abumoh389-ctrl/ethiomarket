// backend/src/controllers/analyticsController.js
// MIGRATION-GATED: Requires migration 002_view_tracking.sql that provides
// view_counts and content_likes tables. Falls back gracefully if those tables
// are absent (error code 42P01 / PGRST200).
//
// Photo creator analytics additionally requires migration 007_photo_posts.sql
// (photo_posts). When that table is absent the endpoint returns an empty
// aggregate object with migrationPending: true.

const {
    computeEngagement,
    computeEngagementRate,
    computeEngagementTier,
} = require("../lib/engagementRate");


// ── Helper: check whether an error signals a missing table ───────────────────
function isMissingTable(error) {
    return (
        error &&
        (error.code === "42P01" ||
            error.code === "PGRST200" ||
            error.code === "PGRST204" ||
            error.code === "PGRST205" ||
            error.code === "42703" ||
            (error.message &&
                (error.message.includes("does not exist") ||
                    error.message.includes("schema cache") ||
                    error.message.includes("Could not find the table"))))
    );
}

// ── Item ownership table map ─────────────────────────────────────────────────
// Maps itemType → { table, ownerColumn }
const ITEM_TYPES = {
    product: { table: "products", ownerColumn: "seller_id" },
    service: { table: "worker_services", ownerColumn: "worker_id" },
    daily_job: { table: "jobs", ownerColumn: "poster_id" },
    organization_job: { table: "job_posts", ownerColumn: "posted_by" },
    portfolio_project: { table: "portfolio_projects", ownerColumn: "owner_id" },
};

// ────────────────────────────────────────────────────────────────────────────
// GET /analytics/summary
// Returns aggregate engagement stats for the authenticated user's content.
// ────────────────────────────────────────────────────────────────────────────
exports.getSummary = async (req, res, next) => {
    try {
        const userId = req.user.id;

        // Follower count (from follows table — always available after migration 001)
        let totalFollowers = 0;
        {
            const { count, error } = await req.supabase
                .from("follows")
                .select("*", { count: "exact", head: true })
                .eq("followed_id", userId);

            if (error && !isMissingTable(error)) throw error;
            totalFollowers = count || 0;
        }

        // View & like counts — migration-gated
        let totalViews = 0;
        let totalLikes = 0;
        let profileVisits = 0;

        {
            const { data: viewData, error: viewErr } = await req.supabase
                .from("view_counts")
                .select("view_count, item_type, item_id")
                .eq("owner_id", userId);

            if (viewErr && !isMissingTable(viewErr)) throw viewErr;

            if (!viewErr && viewData) {
                for (const row of viewData) {
                    if (row.item_type === "profile") {
                        profileVisits += row.view_count || 0;
                    } else {
                        totalViews += row.view_count || 0;
                    }
                }
            }
        }

        {
            const { data: likeData, error: likeErr } = await req.supabase
                .from("content_likes")
                .select("item_type, item_id", { count: "exact" })
                .eq("owner_id", userId);

            if (likeErr && !isMissingTable(likeErr)) throw likeErr;
            if (!likeErr && likeData) {
                totalLikes = likeData.length;
            }
        }

        // Content breakdown: count owned items per type
        const breakdownTargets = [
            { label: "products", table: "products", ownerCol: "seller_id" },
            { label: "services", table: "worker_services", ownerCol: "worker_id" },
            { label: "daily_jobs", table: "jobs", ownerCol: "poster_id" },
            { label: "organization_jobs", table: "job_posts", ownerCol: "posted_by" },
            {
                label: "portfolio_projects",
                table: "portfolio_projects",
                ownerCol: "owner_id",
            },
        ];

        const contentBreakdown = await Promise.all(
            breakdownTargets.map(async ({ label, table, ownerCol }) => {
                const { count, error } = await req.supabase
                    .from(table)
                    .select("*", { count: "exact", head: true })
                    .eq(ownerCol, userId);

                if (error && !isMissingTable(error)) throw error;
                return { type: label, count: count || 0 };
            })
        );

        return res.json({
            success: true,
            data: {
                totalViews,
                totalLikes,
                totalFollowers,
                profileVisits,
                contentBreakdown,
            },
        });
    } catch (error) {
        next(error);
    }
};

// ────────────────────────────────────────────────────────────────────────────
// GET /analytics/items/:itemType/:itemId
// Returns per-item engagement stats. 403 if the caller doesn't own the item.
// ────────────────────────────────────────────────────────────────────────────
exports.getItemAnalytics = async (req, res, next) => {
    try {
        const { itemType, itemId } = req.params;
        const userId = req.user.id;

        const mapping = ITEM_TYPES[itemType];

        if (!mapping) {
            return res.status(400).json({
                success: false,
                message: `Unknown item type. Valid types: ${Object.keys(ITEM_TYPES).join(", ")}.`,
            });
        }

        // ── Ownership check ───────────────────────────────────────────────────
        const { data: ownerRow, error: ownerErr } = await req.supabase
            .from(mapping.table)
            .select(`id, ${mapping.ownerColumn}`)
            .eq("id", itemId)
            .maybeSingle();

        if (ownerErr) throw ownerErr;

        if (!ownerRow) {
            return res.status(404).json({
                success: false,
                message: "Item not found.",
            });
        }

        if (ownerRow[mapping.ownerColumn] !== userId) {
            return res.status(403).json({
                success: false,
                message: "You do not own this item.",
            });
        }

        // ── View stats (migration-gated) ──────────────────────────────────────
        let views = 0;
        let uniqueViewers = 0;
        let publishedAt = ownerRow.created_at || null;

        {
            const { data: viewRow, error: viewErr } = await req.supabase
                .from("view_counts")
                .select("view_count, unique_viewers, created_at")
                .eq("item_type", itemType)
                .eq("item_id", itemId)
                .maybeSingle();

            if (viewErr && !isMissingTable(viewErr)) throw viewErr;

            if (!viewErr && viewRow) {
                views = viewRow.view_count || 0;
                uniqueViewers = viewRow.unique_viewers || 0;
                if (viewRow.created_at) publishedAt = viewRow.created_at;
            }
        }

        // ── Like count (migration-gated) ──────────────────────────────────────
        let likes = 0;
        {
            const { count, error: likeErr } = await req.supabase
                .from("content_likes")
                .select("*", { count: "exact", head: true })
                .eq("item_type", itemType)
                .eq("item_id", itemId);

            if (likeErr && !isMissingTable(likeErr)) throw likeErr;
            if (!likeErr) likes = count || 0;
        }

        // ── Engagement rate ───────────────────────────────────────────────────
        // Defined as: likes / views (0 when views = 0)
        const engagementRate = views > 0 ? +(likes / views).toFixed(4) : 0;

        return res.json({
            success: true,
            data: {
                views,
                uniqueViewers,
                likes,
                publishedAt,
                engagementRate,
            },
        });
    } catch (error) {
        next(error);
    }
};

// ────────────────────────────────────────────────────────────────────────────
// GET /analytics/photo-creator  (authenticated, owner-scoped)
// Aggregates over the caller's own photo posts: view/like/comment/save/share
// totals, an overall engagement rate, and the top posts by weighted
// engagement. Optional date-range filters come from query.from / query.to.
// ────────────────────────────────────────────────────────────────────────────
exports.getPhotoCreatorAnalytics = async (req, res, next) => {
    try {
        const userId = req.user.id;

        const isValidDate = (value) => {
            if (!value) return false;
            const parsed = new Date(String(value));
            return !Number.isNaN(parsed.getTime());
        };

        let query = req.supabase
            .from("photo_posts")
            .select(
                [
                    "id",
                    "caption",
                    "category",
                    "published_at",
                    "view_count",
                    "like_count",
                    "comment_count",
                    "save_count",
                    "share_count",
                    "repost_count",
                ].join(", ")
            )
            .eq("author_id", userId)
            .order("published_at", { ascending: false })
            .limit(500);

        if (isValidDate(req.query.from)) {
            query = query.gte("published_at", String(req.query.from));
        }

        if (isValidDate(req.query.to)) {
            query = query.lte("published_at", String(req.query.to));
        }

        const { data, error } = await query;

        if (error) {
            if (isMissingTable(error)) {
                return res.json({
                    success: true,
                    data: { migrationPending: true },
                });
            }
            throw error;
        }

        const posts = data || [];

        const totals = posts.reduce(
            (acc, post) => {
                acc.views += post.view_count || 0;
                acc.likes += post.like_count || 0;
                acc.comments += post.comment_count || 0;
                acc.saves += post.save_count || 0;
                acc.shares += post.share_count || 0;
                acc.reposts += post.repost_count || 0;
                return acc;
            },
            { views: 0, likes: 0, comments: 0, saves: 0, shares: 0, reposts: 0 }
        );

        totals.postCount = posts.length;

        const engagementRate = +computeEngagementRate({
            likes: totals.likes,
            comments: totals.comments,
            saves: totals.saves,
            shares: totals.shares,
            reposts: totals.reposts,
            impressions: totals.views,
        }).toFixed(4);

        const perPost = posts.map((post) => {
            const interactions = {
                likes: post.like_count || 0,
                comments: post.comment_count || 0,
                saves: post.save_count || 0,
                shares: post.share_count || 0,
                reposts: post.repost_count || 0,
            };

            const impressions = post.view_count || 0;

            return {
                id: post.id,
                caption: post.caption,
                category: post.category,
                publishedAt: post.published_at,
                views: impressions,
                ...interactions,
                engagement: computeEngagement(interactions),
                engagementRate: +computeEngagementRate({
                    ...interactions,
                    impressions,
                }).toFixed(4),
                engagementTier: computeEngagementTier(
                    computeEngagementRate({ ...interactions, impressions })
                ),
            };
        });

        const topPosts = perPost
            .slice()
            .sort((a, b) => b.engagement - a.engagement)
            .slice(0, 5);

        return res.json({
            success: true,
            data: {
                totals,
                engagementRate,
                engagementTier: computeEngagementTier(engagementRate),
                topPosts,
            },
        });
    } catch (error) {
        next(error);
    }
};
