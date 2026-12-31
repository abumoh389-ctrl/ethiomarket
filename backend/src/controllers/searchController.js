// backend/src/controllers/searchController.js
// Public endpoint — uses publicSupabase so unauthenticated users can search.

const { publicSupabase } = require("../config/supabase");
const { isMissingTable, stripPhoneFields } = require("../lib/apiUtils");

const VALID_TYPES = new Set([
    "all",
    "product",
    "worker",
    "service",
    "daily_job",
    "organization_job",
    "portfolio",
    "seller",
    "organization",
    "photo_post",
    "user",
    "hashtag",
]);

// Clamp and sanitise a free-text search term
function sanitiseQ(raw) {
    if (!raw) return null;
    const q = String(raw).trim().slice(0, 120);
    return q.length >= 2 ? q : null;
}

// GET /search
// Query params: q, type, location, profession, minPrice, maxPrice, category, page, limit
exports.search = async (req, res, next) => {
    try {
        const q = sanitiseQ(req.query.q);
        const rawType = String(req.query.type || "all").toLowerCase();
        const type = VALID_TYPES.has(rawType) ? rawType : "all";

        const page = Math.max(1, Number(req.query.page) || 1);
        const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
        const from = (page - 1) * limit;
        const to = from + limit - 1;

        const location = req.query.location
            ? String(req.query.location).trim().slice(0, 80)
            : null;
        const profession = req.query.profession
            ? String(req.query.profession).trim().slice(0, 80)
            : null;
        const category = req.query.category
            ? String(req.query.category).trim().slice(0, 80)
            : null;
        const minPrice =
            req.query.minPrice !== undefined ? Number(req.query.minPrice) : null;
        const maxPrice =
            req.query.maxPrice !== undefined ? Number(req.query.maxPrice) : null;

        // ── Per-type query builder ────────────────────────────────────────────

        async function queryProducts() {
            let qb = publicSupabase
                .from("products_feed")
                .select("*", { count: "exact" });
            if (q) qb = qb.ilike("title", `%${q}%`);
            if (location) qb = qb.ilike("city", `%${location}%`);
            if (category) qb = qb.ilike("category_name", `%${category}%`);
            if (minPrice !== null && Number.isFinite(minPrice))
                qb = qb.gte("price_etb", minPrice);
            if (maxPrice !== null && Number.isFinite(maxPrice))
                qb = qb.lte("price_etb", maxPrice);
            const { data, error, count } = await qb
                .order("created_at", { ascending: false })
                .range(from, to);
            if (error) throw error;
            return {
                items: (data || []).map((r) => ({ ...r, type: "product" })),
                total: count || 0,
            };
        }

        async function queryWorkers() {
            let qb = publicSupabase
                .from("worker_profiles")
                .select("*", { count: "exact" });
            if (q) qb = qb.ilike("bio", `%${q}%`);
            if (location) qb = qb.ilike("region", `%${location}%`);
            if (profession) qb = qb.ilike("profession", `%${profession}%`);
            const { data, error, count } = await qb
                .order("created_at", { ascending: false })
                .range(from, to);
            if (error) throw error;
            return {
                items: (data || []).map((r) => ({ ...r, type: "worker" })),
                total: count || 0,
            };
        }

        async function queryServices() {
            let qb = publicSupabase
                .from("worker_services_feed")
                .select("*", { count: "exact" });
            if (q) qb = qb.ilike("title", `%${q}%`);
            if (location) qb = qb.ilike("city", `%${location}%`);
            if (profession) qb = qb.ilike("profession", `%${profession}%`);
            if (minPrice !== null && Number.isFinite(minPrice))
                qb = qb.gte("price_etb", minPrice);
            if (maxPrice !== null && Number.isFinite(maxPrice))
                qb = qb.lte("price_etb", maxPrice);
            const { data, error, count } = await qb
                .order("created_at", { ascending: false })
                .range(from, to);
            if (error) throw error;
            return {
                items: (data || []).map((r) => ({ ...r, type: "service" })),
                total: count || 0,
            };
        }

        async function queryDailyJobs() {
            let qb = publicSupabase
                .from("daily_jobs_feed")
                .select("*", { count: "exact" });
            if (q) qb = qb.ilike("title", `%${q}%`);
            if (location) qb = qb.ilike("city", `%${location}%`);
            const { data, error, count } = await qb
                .order("created_at", { ascending: false })
                .range(from, to);
            if (error) throw error;
            return {
                items: (data || []).map((r) => ({ ...r, type: "daily_job" })),
                total: count || 0,
            };
        }

        async function queryOrgJobs() {
            let qb = publicSupabase
                .from("job_posts")
                .select("*", { count: "exact" })
                .eq("status", "approved");
            if (q) qb = qb.ilike("title", `%${q}%`);
            if (location) qb = qb.ilike("city", `%${location}%`);
            const { data, error, count } = await qb
                .order("created_at", { ascending: false })
                .range(from, to);
            if (error) throw error;
            return {
                items: (data || []).map((r) => ({ ...r, type: "organization_job" })),
                total: count || 0,
            };
        }

        async function queryPortfolio() {
            let qb = publicSupabase
                .from("portfolio_projects")
                .select("*", { count: "exact" });
            if (q) qb = qb.ilike("title", `%${q}%`);
            if (location) qb = qb.ilike("region", `%${location}%`);
            const { data, error, count } = await qb
                .order("created_at", { ascending: false })
                .range(from, to);
            if (error) throw error;
            return {
                items: (data || []).map((r) => ({ ...r, type: "portfolio" })),
                total: count || 0,
            };
        }

        async function querySellers() {
            let qb = publicSupabase
                .from("profiles")
                .select("*", { count: "exact" })
                .eq("account_type", "seller");
            if (q) qb = qb.ilike("full_name", `%${q}%`);
            if (location) qb = qb.ilike("region", `%${location}%`);
            const { data, error, count } = await qb
                .order("created_at", { ascending: false })
                .range(from, to);
            if (error) throw error;
            return {
                items: (data || []).map((r) => ({ ...r, type: "seller" })),
                total: count || 0,
            };
        }

        async function queryOrganizations() {
            let qb = publicSupabase
                .from("organizations")
                .select("*", { count: "exact" });
            if (q) qb = qb.ilike("name", `%${q}%`);
            if (location) qb = qb.ilike("region", `%${location}%`);
            const { data, error, count } = await qb
                .order("created_at", { ascending: false })
                .range(from, to);
            if (error) throw error;
            return {
                items: (data || []).map((r) => ({ ...r, type: "organization" })),
                total: count || 0,
            };
        }

        // ── PhotoScroll sections (anonymous-safe, migration-gated) ───────

        async function queryPhotoPosts() {
            const PHOTO_SELECT = [
                "*",
                "profiles ( id, full_name, avatar_path, username )",
                "photo_post_images ( id, storage_path, display_order )",
            ].join(", ");

            if (!q) return { items: [], total: 0 };

            const { data, error, count } = await publicSupabase
                .from("photo_posts")
                .select(PHOTO_SELECT, { count: "exact" })
                .ilike("caption", `%${q}%`)
                .eq("visibility", "public")
                .eq("moderation_status", "approved")
                .order("published_at", { ascending: false })
                .range(from, to);

            if (error) {
                // Silently skip until migration 007 has been executed.
                if (isMissingTable(error)) return { items: [], total: 0 };
                throw error;
            }

            return {
                items: (data || []).map((row) => {
                    const images = Array.isArray(row.photo_post_images)
                        ? row.photo_post_images
                        : [];

                    const item = {
                        ...row,
                        author: row.profiles || null,
                        images,
                        type: "photo_post",
                        _type: "photo_post",
                    };

                    delete item.profiles;
                    delete item.photo_post_images;

                    return stripPhoneFields(item);
                }),
                total: count || 0,
            };
        }

        async function queryUsernames() {
            if (!q) return { items: [], total: 0 };

            const { data, error, count } = await publicSupabase
                .from("profiles")
                .select("id, full_name, username, avatar_path", { count: "exact" })
                .not("username", "is", null)
                .ilike("username", `${q}%`)
                .order("created_at", { ascending: false })
                .range(from, to);

            if (error) {
                // Silently skip until migration 006 has been executed.
                if (isMissingTable(error)) return { items: [], total: 0 };
                throw error;
            }

            return {
                items: (data || []).map((r) => ({
                    ...r,
                    type: "user",
                    _type: "user",
                })),
                total: count || 0,
            };
        }

        async function queryHashtags() {
            if (!q) return { items: [], total: 0 };

            const { data, error, count } = await publicSupabase
                .from("hashtags")
                .select("tag, post_count", { count: "exact" })
                .ilike("tag", `%${q}%`)
                .order("post_count", { ascending: false })
                .range(from, to);

            if (error) {
                // Silently skip until migration 007 has been executed.
                if (isMissingTable(error)) return { items: [], total: 0 };
                throw error;
            }

            return {
                items: (data || []).map((r) => ({
                    ...r,
                    type: "hashtag",
                    _type: "hashtag",
                })),
                total: count || 0,
            };
        }

        // ── Dispatch ──────────────────────────────────────────────────────────

        const typeMap = {
            product: queryProducts,
            worker: queryWorkers,
            service: queryServices,
            daily_job: queryDailyJobs,
            organization_job: queryOrgJobs,
            portfolio: queryPortfolio,
            seller: querySellers,
            organization: queryOrganizations,
            photo_post: queryPhotoPosts,
            user: queryUsernames,
            hashtag: queryHashtags,
        };

        let results = [];
        let total = 0;

        if (type === "all") {
            const settled = await Promise.allSettled(
                Object.values(typeMap).map((fn) => fn())
            );

            for (const outcome of settled) {
                if (outcome.status === "fulfilled") {
                    results.push(...outcome.value.items);
                    total += outcome.value.total;
                }
                // Silently skip tables that don't exist yet (migration-gated)
            }

            // Sort merged results by created_at descending
            results.sort(
                (a, b) => new Date(b.created_at) - new Date(a.created_at)
            );
        } else {
            const fn = typeMap[type];
            if (fn) {
                const { items, total: t } = await fn();
                results = items;
                total = t;
            }
        }

        return res.json({
            success: true,
            data: {
                results,
                total,
                page,
            },
        });
    } catch (error) {
        next(error);
    }
};
