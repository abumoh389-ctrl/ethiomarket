// backend/src/controllers/feedController.js
// MIGRATION-GATED: Requires migration 001_social_engagement.sql (follows table) and
// feed views: products_feed, worker_services_feed, daily_jobs_feed, job_posts,
// portfolio_projects. The RPC get_following_feed is optional — if absent the
// controller falls back to a manual multi-table query.
//
// PhotoScroll feeds additionally require migrations 007_photo_posts.sql
// (photo_posts/photo_post_images), 008_photo_interactions.sql (saves),
// and 009_photo_recommendation.sql (post_scores). Anonymous reads degrade
// gracefully with a migrationPending flag; authenticated-only feed types
// return 401 when no valid viewer is present.

const { publicSupabase } = require("../config/supabase");
const { encodeCursor, decodeCursor } = require("../lib/feedCursor");
const {
    isMissingTable,
    stripPhoneFields,
    resolveViewer,
} = require("../lib/apiUtils");

const FEED_TYPES = new Set([
    "foryou",
    "following",
    "latest",
    "popular",
    "nearby",
    "saved",
]);

const PHOTO_POST_SELECT = [
    "*",
    "profiles ( id, full_name, avatar_path, username )",
    "photo_post_images ( id, storage_path, display_order, width, height, mime_type )",
].join(", ");

function clampPhotoLimit(raw) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return 20;
    return Math.min(50, Math.max(1, Math.trunc(n)));
}

function toPhotoFeedItem(row) {
    const images = Array.isArray(row.photo_post_images)
        ? row.photo_post_images
        : [];

    const item = {
        ...row,
        author: row.profiles || null,
        images: images.slice().sort(
            (a, b) => (a.display_order || 0) - (b.display_order || 0)
        ),
        _type: "photo_post",
    };

    delete item.profiles;
    delete item.photo_post_images;

    return stripPhoneFields(item);
}

// Base query for public approved photo posts with author/image enrichment.
function basePhotoQuery(client) {
    return client
        .from("photo_posts")
        .select(PHOTO_POST_SELECT)
        .eq("visibility", "public")
        .eq("moderation_status", "approved");
}

// Latest-baseline page with keyset pagination on published_at.
async function fetchLatestPage(client, { limit, cursor, location }) {
    let query = basePhotoQuery(client);

    if (location) {
        query = query.ilike("location_text", `%${location}%`);
    }

    if (cursor && cursor.published_at) {
        query = query.lt("published_at", String(cursor.published_at));
    }

    const { data, error } = await query
        .order("published_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(limit + 1);

    if (error) return { error };

    return { rows: data || [] };
}

function cursorFromRow(row) {
    return encodeCursor({ published_at: row.published_at, id: row.id });
}

// GET /feed/following
// Query params: cursor (timestamptz ISO string), limit (1–100, default 50)
exports.getFollowingFeed = async (req, res, next) => {
    try {
        const userId = req.user.id;
        const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
        const cursor = req.query.cursor ? String(req.query.cursor).trim() : null;

        // ── Attempt RPC first ─────────────────────────────────────────────────
        const { data: rpcData, error: rpcError } = await req.supabase.rpc(
            "get_following_feed",
            {
                p_user_id: userId,
                p_limit: limit,
                p_cursor: cursor || null,
            }
        );

        // If the RPC function doesn't exist (error code 42883 = undefined_function)
        // fall through to manual query; otherwise surface real errors.
        if (!rpcError) {
            const items = (rpcData || []).map((item) => ({
                ...item,
                type: item.type || "unknown",
            }));

            const nextCursor =
                items.length === limit
                    ? items[items.length - 1].created_at || null
                    : null;

            return res.json({ success: true, data: items, nextCursor });
        }

        if (rpcError.code !== "42883" && rpcError.code !== "PGRST202") {
            throw rpcError;
        }

        // ── Manual fallback ───────────────────────────────────────────────────
        // Fetch the list of user IDs the caller follows
        const { data: followRows, error: followErr } = await req.supabase
            .from("follows")
            .select("followed_id")
            .eq("follower_id", userId);

        if (followErr) throw followErr;

        if (!followRows || followRows.length === 0) {
            return res.json({ success: true, data: [], nextCursor: null });
        }

        const followedIds = followRows.map((r) => r.followed_id);

        // Helper to build a typed query with cursor filtering (tolerates missing tables/views)
        const buildQuery = (table, ownerCol, typeTag, ids = followedIds, extraFilter = null) => {
            if (!ids || ids.length === 0) return Promise.resolve([]);
            let q = req.supabase
                .from(table)
                .select("*")
                .in(ownerCol, ids);

            if (extraFilter) q = extraFilter(q);
            if (cursor) q = q.lt("created_at", cursor);

            return q
                .order("created_at", { ascending: false })
                .limit(limit)
                .then(({ data, error }) => {
                    if (error) {
                        if (isMissingTable(error)) return [];
                        throw error;
                    }
                    return (data || []).map((item) => ({ ...item, type: typeTag }));
                });
        };

        // Resolve portfolio_profile IDs for followed users (portfolio_projects keys by portfolio_profile_id)
        const portfolioProfileIds = await req.supabase
            .from("portfolio_profiles")
            .select("id")
            .in("user_id", followedIds)
            .then(({ data, error }) => {
                if (error && !isMissingTable(error)) throw error;
                return (data || []).map((r) => r.id);
            });

        const [products, services, dailyJobs, orgJobs, projects] =
            await Promise.all([
                buildQuery("products_feed", "seller_id", "product"),
                buildQuery("worker_services_feed", "user_id", "service"),
                buildQuery("daily_jobs_feed", "poster_id", "daily_job"),
                buildQuery("job_posts", "publisher_id", "organization_job", followedIds, (q) =>
                    q.eq("status", "approved")
                ),
                buildQuery("portfolio_projects", "portfolio_profile_id", "portfolio", portfolioProfileIds, (q) =>
                    q.eq("visibility", "public")
                ),
            ]);

        // Merge and sort by created_at descending, then slice to limit
        const merged = [
            ...products,
            ...services,
            ...dailyJobs,
            ...orgJobs,
            ...projects,
        ]
            .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
            .slice(0, limit);

        const nextCursor =
            merged.length === limit
                ? merged[merged.length - 1].created_at || null
                : null;

        return res.json({ success: true, data: merged, nextCursor });
    } catch (error) {
        next(error);
    }
};

// ────────────────────────────────────────────────────────────────────────────
// GET /photoscroll/feed  (anonymous-safe)
// Query params: feedType (foryou|following|latest|popular|nearby|saved,
// default latest), limit (1–50, default 20), cursor (opaque token),
// location (nearby filter).
// ────────────────────────────────────────────────────────────────────────────
exports.getPhotoScrollFeed = async (req, res, next) => {
    try {
        const rawType = String(req.query.feedType || req.query.type || "latest")
            .trim()
            .toLowerCase();

        const feedType = FEED_TYPES.has(rawType) ? rawType : "latest";
        const limit = clampPhotoLimit(req.query.limit);
        const cursor = decodeCursor(req.query.cursor);

        const requiresAuth = feedType === "following" || feedType === "saved";

        const { client, user } = await resolveViewer(req);

        if (requiresAuth && !user) {
            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
        }

        const migrationPending = { value: false };
        const location = req.query.location
            ? String(req.query.location).trim().slice(0, 80)
            : null;

        // ── following: posts from accounts the viewer follows ──────────────
        if (feedType === "following") {
            const { data: followRows, error: followError } = await client
                .from("follows")
                .select("followed_id")
                .eq("follower_id", user.id)
                .limit(2000);

            if (followError) {
                if (isMissingTable(followError)) {
                    return res.json({
                        success: true,
                        data: [],
                        nextCursor: null,
                        migrationPending: true,
                    });
                }
                throw followError;
            }

            const followedIds = (followRows || []).map((row) => row.followed_id);

            if (followedIds.length === 0) {
                return res.json({
                    success: true,
                    data: [],
                    nextCursor: null,
                });
            }

            let query = client
                .from("photo_posts")
                .select(PHOTO_POST_SELECT)
                .in("author_id", followedIds)
                .eq("visibility", "public")
                .eq("moderation_status", "approved");

            if (cursor && cursor.published_at) {
                query = query.lt("published_at", String(cursor.published_at));
            }

            const { data, error } = await query
                .order("published_at", { ascending: false })
                .order("id", { ascending: false })
                .limit(limit + 1);

            if (error) {
                if (isMissingTable(error)) {
                    return res.json({
                        success: true,
                        data: [],
                        nextCursor: null,
                        migrationPending: true,
                    });
                }
                throw error;
            }

            const rows = data || [];
            const page = rows.slice(0, limit);

            return res.json({
                success: true,
                data: page.map(toPhotoFeedItem),
                nextCursor:
                    rows.length > limit
                        ? cursorFromRow(page[page.length - 1])
                        : null,
            });
        }

        // ── saved: posts the viewer saved ─────────────────────────────────
        if (feedType === "saved") {
            const { data: saveRows, error: saveError } = await client
                .from("saves")
                .select("post_id")
                .eq("user_id", user.id)
                .order("created_at", { ascending: false })
                .limit(500);

            if (saveError) {
                if (isMissingTable(saveError)) {
                    return res.json({
                        success: true,
                        data: [],
                        nextCursor: null,
                        migrationPending: true,
                    });
                }
                throw saveError;
            }

            const savedIds = (saveRows || []).map((row) => row.post_id);

            if (savedIds.length === 0) {
                return res.json({
                    success: true,
                    data: [],
                    nextCursor: null,
                });
            }

            let query = client
                .from("photo_posts")
                .select(PHOTO_POST_SELECT)
                .in("id", savedIds)
                .eq("visibility", "public")
                .eq("moderation_status", "approved");

            if (cursor && cursor.published_at) {
                query = query.lt("published_at", String(cursor.published_at));
            }

            const { data, error } = await query
                .order("published_at", { ascending: false })
                .order("id", { ascending: false })
                .limit(limit + 1);

            if (error) {
                if (isMissingTable(error)) {
                    return res.json({
                        success: true,
                        data: [],
                        nextCursor: null,
                        migrationPending: true,
                    });
                }
                throw error;
            }

            const rows = data || [];
            const page = rows.slice(0, limit);

            return res.json({
                success: true,
                data: page.map(toPhotoFeedItem),
                nextCursor:
                    rows.length > limit
                        ? cursorFromRow(page[page.length - 1])
                        : null,
            });
        }

        // ── Shared latest baseline for latest / nearby / popular / foryou ──
        const windowSize =
            feedType === "latest" || feedType === "nearby"
                ? limit
                : Math.min(200, limit * 5);

        let baselineRows = [];

        if (feedType === "popular") {
            const sevenDaysAgo = new Date(
                Date.now() - 7 * 24 * 60 * 60 * 1000
            ).toISOString();

            let query = basePhotoQuery(client).gte(
                "published_at",
                sevenDaysAgo
            );

            if (cursor && cursor.published_at) {
                query = query.lt("published_at", String(cursor.published_at));
            }

            const { data, error } = await query
                .order("published_at", { ascending: false })
                .order("id", { ascending: false })
                .limit(windowSize + 1);

            if (error) {
                if (isMissingTable(error)) {
                    return res.json({
                        success: true,
                        data: [],
                        nextCursor: null,
                        migrationPending: true,
                    });
                }
                throw error;
            }

            baselineRows = data || [];
        } else {
            const result = await fetchLatestPage(client, {
                limit: windowSize,
                cursor,
                location: feedType === "nearby" ? location : null,
            });

            if (result.error) {
                if (isMissingTable(result.error)) {
                    return res.json({
                        success: true,
                        data: [],
                        nextCursor: null,
                        migrationPending: true,
                    });
                }
                throw result.error;
            }

            baselineRows = result.rows;
        }

        let nextCursor =
            baselineRows.length > windowSize
                ? cursorFromRow(baselineRows[windowSize - 1])
                : null;

        let page = baselineRows.slice(0, limit);

        // ── popular: order by engagement expression ────────────────────────
        if (feedType === "popular" && page.length > 0) {
            page = baselineRows
                .slice(0, windowSize)
                .sort(
                    (a, b) =>
                        (b.like_count || 0) +
                        2 * (b.comment_count || 0) +
                        3 * (b.save_count || 0) -
                        ((a.like_count || 0) +
                            2 * (a.comment_count || 0) +
                            3 * (a.save_count || 0))
                )
                .slice(0, limit);

            // Keep chronological continuation semantics for the cursor.
            nextCursor =
                baselineRows.length > windowSize
                    ? cursorFromRow(baselineRows[windowSize - 1])
                    : null;
        }

        // ── foryou: join post_scores when available, order by score ────────
        if (feedType === "foryou" && page.length > 0) {
            const candidates = baselineRows.slice(0, windowSize);

            const { data: scoreRows, error: scoreError } = await client
                .from("post_scores")
                .select("post_id, score")
                .limit(1000);

            if (scoreError) {
                if (!isMissingTable(scoreError)) throw scoreError;
                migrationPending.value = true;
            }

            const scores = new Map(
                (scoreRows || []).map((row) => [row.post_id, Number(row.score)])
            );

            page = candidates
                .slice()
                .sort((a, b) => {
                    const sa = scores.get(a.id) || 0;
                    const sb = scores.get(b.id) || 0;

                    if (sb !== sa) return sb - sa;

                    return (
                        new Date(b.published_at) - new Date(a.published_at)
                    );
                })
                .slice(0, limit);
        }

        const payload = {
            success: true,
            data: page.map(toPhotoFeedItem),
            nextCursor,
        };

        if (migrationPending.value) {
            payload.migrationPending = true;
        }

        return res.json(payload);
    } catch (error) {
        next(error);
    }
};
