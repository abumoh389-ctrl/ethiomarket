/**
 * hashtagController.js
 *
 * MIGRATION-GATED: handlers depend on migration 007_photo_posts.sql
 * (hashtags, post_hashtags, photo_posts). Reads degrade gracefully
 * (200 with migrationPending); there are no writes in this controller.
 */

const { normaliseTag } = require("../lib/hashtagNormaliser");
const { encodeCursor, decodeCursor } = require("../lib/feedCursor");
const {
    isMissingTable,
    stripPhoneFields,
    resolveViewer,
} = require("../lib/apiUtils");

const POST_SELECT = [
    "*",
    "profiles ( id, full_name, avatar_path, username )",
    "photo_post_images ( id, storage_path, display_order, width, height, mime_type )",
].join(", ");

function clampLimit(raw, fallback) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(50, Math.max(1, Math.trunc(n)));
}

function toPostItem(row) {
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

// ────────────────────────────────────────────────────────────────────────────
// GET /hashtag/:tag/feed  (anonymous-safe)
// ────────────────────────────────────────────────────────────────────────────
exports.getHashtagFeed = async (req, res, next) => {
    try {
        const { client } = await resolveViewer(req);

        const tag = normaliseTag(req.params.tag);

        if (!tag) {
            return res.status(400).json({
                success: false,
                message: "A valid hashtag is required.",
            });
        }

        const limit = clampLimit(req.query.limit, 20);
        const cursor = decodeCursor(req.query.cursor);

        // Resolve the hashtag row.
        const { data: hashtag, error: hashtagError } = await client
            .from("hashtags")
            .select("id, tag, post_count")
            .eq("tag", tag)
            .limit(1)
            .maybeSingle();

        if (hashtagError) {
            if (isMissingTable(hashtagError)) {
                return res.json({
                    success: true,
                    data: [],
                    nextCursor: null,
                    migrationPending: true,
                });
            }
            throw hashtagError;
        }

        if (!hashtag) {
            return res.json({
                success: true,
                data: [],
                nextCursor: null,
            });
        }

        // Collect the post ids linked to this hashtag.
        const { data: linkRows, error: linkError } = await client
            .from("post_hashtags")
            .select("post_id")
            .eq("hashtag_id", hashtag.id)
            .limit(500);

        if (linkError) {
            if (isMissingTable(linkError)) {
                return res.json({
                    success: true,
                    data: [],
                    nextCursor: null,
                    migrationPending: true,
                });
            }
            throw linkError;
        }

        const postIds = (linkRows || []).map((row) => row.post_id);

        if (postIds.length === 0) {
            return res.json({
                success: true,
                data: [],
                nextCursor: null,
            });
        }

        let query = client
            .from("photo_posts")
            .select(POST_SELECT)
            .in("id", postIds)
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

        const nextCursor =
            rows.length > limit
                ? encodeCursor({
                      published_at: page[page.length - 1].published_at,
                      id: page[page.length - 1].id,
                  })
                : null;

        res.json({
            success: true,
            data: page.map(toPostItem),
            nextCursor,
        });
    } catch (error) {
        next(error);
    }
};

// ────────────────────────────────────────────────────────────────────────────
// GET /hashtags/popular  (anonymous-safe)
// ────────────────────────────────────────────────────────────────────────────
exports.getPopularHashtags = async (req, res, next) => {
    try {
        const { client } = await resolveViewer(req);

        const { data, error } = await client
            .from("hashtags")
            .select("tag, post_count")
            .order("post_count", { ascending: false })
            .order("tag", { ascending: true })
            .limit(20);

        if (error) {
            if (isMissingTable(error)) {
                return res.json({
                    success: true,
                    data: [],
                    migrationPending: true,
                });
            }
            throw error;
        }

        res.json({
            success: true,
            data: (data || []).map((row) => ({
                tag: row.tag,
                post_count: row.post_count || 0,
            })),
        });
    } catch (error) {
        next(error);
    }
};
