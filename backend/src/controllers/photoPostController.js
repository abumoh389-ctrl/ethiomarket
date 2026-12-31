/**
 * photoPostController.js
 *
 * MIGRATION-GATED: handlers depend on migration 007_photo_posts.sql
 * (photo_posts, photo_post_images, hashtags, post_hashtags). Reads degrade
 * gracefully (200 with migrationPending); writes return 503 MIGRATION_PENDING
 * until the migration has been approved and executed.
 */

const {
    validatePostInput,
    validateCaption,
    validateCategory,
    validateVisibility,
    sanitiseCaption,
} = require("../lib/postInputValidator");
const {
    normaliseTags,
    extractHashtags,
} = require("../lib/hashtagNormaliser");
const {
    validateImageCount,
    MAX_IMAGES_PER_POST,
} = require("../lib/imageValidator");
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

const UPDATE_FIELDS = ["caption", "category", "visibility"];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function migrationPendingWrite(res) {
    return res.status(503).json({
        success: false,
        code: "MIGRATION_PENDING",
        message: "Photo posts are awaiting database migration approval.",
    });
}

function clampLimit(raw, fallback) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(50, Math.max(1, Math.trunc(n)));
}

// Normalise an incoming images payload into photo_post_images rows.
function buildImageRows(postId, rawImages) {
    const rows = [];

    for (let i = 0; i < rawImages.length; i++) {
        const entry = rawImages[i];

        let storagePath = null;
        let width = null;
        let height = null;
        let mimeType = null;

        if (typeof entry === "string") {
            storagePath = entry.trim();
        } else if (entry && typeof entry === "object") {
            storagePath = entry.storage_path
                ? String(entry.storage_path).trim()
                : "";
            width = entry.width !== undefined && entry.width !== null
                ? Number(entry.width)
                : null;
            height = entry.height !== undefined && entry.height !== null
                ? Number(entry.height)
                : null;
            mimeType = entry.mime_type ? String(entry.mime_type) : null;
        }

        if (!storagePath) {
            return { error: `images[${i}] must provide a storage path.` };
        }

        rows.push({
            post_id: postId,
            storage_path: storagePath,
            display_order: i,
            width: Number.isFinite(width) ? width : null,
            height: Number.isFinite(height) ? height : null,
            mime_type: mimeType,
        });
    }

    return { rows };
}

// Reshape a joined post row into the API item shape.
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

// ---------------------------------------------------------------------------
// POST /photoscroll  (authenticated)
// ---------------------------------------------------------------------------
exports.createPost = async (req, res, next) => {
    try {
        const {
            caption,
            category,
            visibility,
            hashtags,
            images,
            location_text,
            downloads_enabled,
        } = req.body || {};

        const rawImages = Array.isArray(images) ? images : [];

        if (rawImages.length === 0) {
            return res.status(400).json({
                success: false,
                message: "A photo post must contain at least 1 image.",
            });
        }

        if (!validateImageCount(rawImages.length)) {
            return res.status(400).json({
                success: false,
                message: `A photo post may contain between 1 and ${MAX_IMAGES_PER_POST} images.`,
            });
        }

        const validation = validatePostInput({
            caption,
            category,
            visibility,
            hashtags: Array.isArray(hashtags) ? hashtags : [],
            imageCount: rawImages.length,
        });

        if (!validation.valid) {
            return res.status(400).json({
                success: false,
                message: validation.errors.join(" "),
            });
        }

        const cleanCaption = sanitiseCaption(caption) || null;
        const cleanCategory = String(category).trim();
        const cleanVisibility = String(visibility).trim();
        const cleanLocation =
            location_text !== undefined && location_text !== null
                ? String(location_text).trim().slice(0, 200)
                : null;

        const { data: post, error: postError } = await req.supabase
            .from("photo_posts")
            .insert({
                author_id: req.user.id,
                caption: cleanCaption,
                category: cleanCategory,
                visibility: cleanVisibility,
                moderation_status: "approved",
                published_at: new Date().toISOString(),
                location_text: cleanLocation,
                downloads_enabled:
                    downloads_enabled === undefined
                        ? true
                        : Boolean(downloads_enabled),
            })
            .select()
            .single();

        if (postError) {
            if (isMissingTable(postError)) return migrationPendingWrite(res);
            throw postError;
        }

        // Image rows.
        const built = buildImageRows(post.id, rawImages);

        if (built.error) {
            // Roll the post back so a malformed request leaves no orphan row.
            await req.supabase
                .from("photo_posts")
                .delete()
                .eq("id", post.id)
                .eq("author_id", req.user.id);

            return res.status(400).json({
                success: false,
                message: built.error,
            });
        }

        const { data: imageRows, error: imageError } = await req.supabase
            .from("photo_post_images")
            .insert(built.rows)
            .select();

        if (imageError) {
            if (isMissingTable(imageError)) return migrationPendingWrite(res);
            throw imageError;
        }

        // Hashtags: body list plus tags extracted from the caption.
        const tags = normaliseTags([
            ...(Array.isArray(hashtags) ? hashtags : []),
            ...extractHashtags(String(caption || "")),
        ]);

        let tagRows = [];

        if (tags.length > 0) {
            const { data: upserted, error: upsertError } = await req.supabase
                .from("hashtags")
                .upsert(
                    tags.map((tag) => ({ tag })),
                    { onConflict: "tag" }
                )
                .select("id, tag");

            if (upsertError) {
                if (!isMissingTable(upsertError)) throw upsertError;
            } else if (upserted) {
                tagRows = upserted;
            }
        }

        if (tagRows.length > 0) {
            const byTag = new Map(tagRows.map((row) => [row.tag, row.id]));

            const links = tags
                .map((tag) => byTag.get(tag))
                .filter(Boolean)
                .map((hashtagId) => ({ post_id: post.id, hashtag_id: hashtagId }));

            if (links.length > 0) {
                const { error: linkError } = await req.supabase
                    .from("post_hashtags")
                    .upsert(links, { onConflict: "post_id,hashtag_id" });

                if (linkError && !isMissingTable(linkError)) {
                    throw linkError;
                }
            }
        }

        res.status(201).json({
            success: true,
            message: "Photo post published.",
            data: stripPhoneFields({
                ...post,
                images: imageRows || [],
                hashtags: tags,
                _type: "photo_post",
            }),
        });
    } catch (error) {
        next(error);
    }
};

// ---------------------------------------------------------------------------
// PATCH /photoscroll/:postId  (authenticated, owner-only)
// ---------------------------------------------------------------------------
exports.updatePost = async (req, res, next) => {
    try {
        const updates = {};

        for (const key of UPDATE_FIELDS) {
            if (Object.prototype.hasOwnProperty.call(req.body || {}, key)) {
                updates[key] = req.body[key];
            }
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid photo post fields provided.",
            });
        }

        if (updates.caption !== undefined) {
            const result = validateCaption(updates.caption);
            if (!result.valid) {
                return res.status(400).json({
                    success: false,
                    message: result.error,
                });
            }
            updates.caption = sanitiseCaption(updates.caption) || null;
        }

        if (updates.category !== undefined) {
            const result = validateCategory(updates.category);
            if (!result.valid) {
                return res.status(400).json({
                    success: false,
                    message: result.error,
                });
            }
            updates.category = String(updates.category).trim();
        }

        if (updates.visibility !== undefined) {
            const result = validateVisibility(updates.visibility);
            if (!result.valid) {
                return res.status(400).json({
                    success: false,
                    message: result.error,
                });
            }
            updates.visibility = String(updates.visibility).trim();
        }

        updates.updated_at = new Date().toISOString();

        const { data, error } = await req.supabase
            .from("photo_posts")
            .update(updates)
            .eq("id", req.params.postId)
            .eq("author_id", req.user.id)
            .select()
            .maybeSingle();

        if (error) {
            if (isMissingTable(error)) return migrationPendingWrite(res);
            throw error;
        }

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Photo post not found or not yours.",
            });
        }

        res.json({
            success: true,
            message: "Photo post updated.",
            data: stripPhoneFields({ ...data, _type: "photo_post" }),
        });
    } catch (error) {
        next(error);
    }
};

// ---------------------------------------------------------------------------
// DELETE /photoscroll/:postId  (authenticated, owner-only soft delete)
// ---------------------------------------------------------------------------
exports.deletePost = async (req, res, next) => {
    try {
        const { data, error } = await req.supabase
            .from("photo_posts")
            .update({
                moderation_status: "removed",
                updated_at: new Date().toISOString(),
            })
            .eq("id", req.params.postId)
            .eq("author_id", req.user.id)
            .select("id")
            .maybeSingle();

        if (error) {
            if (isMissingTable(error)) return migrationPendingWrite(res);
            throw error;
        }

        if (!data) {
            return res.status(404).json({
                success: false,
                message: "Photo post not found or not yours.",
            });
        }

        res.status(204).end();
    } catch (error) {
        next(error);
    }
};

// ---------------------------------------------------------------------------
// GET /photoscroll/:postId  (anonymous-safe)
// ---------------------------------------------------------------------------
exports.getPost = async (req, res, next) => {
    try {
        const { client, user } = await resolveViewer(req);

        const { data: post, error } = await client
            .from("photo_posts")
            .select(POST_SELECT)
            .eq("id", req.params.postId)
            .limit(1)
            .maybeSingle();

        if (error) {
            if (isMissingTable(error)) {
                return res.json({
                    success: true,
                    data: null,
                    migrationPending: true,
                });
            }
            throw error;
        }

        if (!post) {
            return res.status(404).json({
                success: false,
                message: "Photo post not found.",
            });
        }

        const isOwner = Boolean(user && user.id === post.author_id);

        if (
            !isOwner &&
            (post.visibility !== "public" ||
                post.moderation_status !== "approved")
        ) {
            return res.status(404).json({
                success: false,
                message: "Photo post not found.",
            });
        }

        // Best-effort view increment (counter maintenance may also run in
        // triggers; failures here never fail the read).
        if (!isOwner) {
            try {
                await client
                    .from("photo_posts")
                    .update({ view_count: (post.view_count || 0) + 1 })
                    .eq("id", req.params.postId);
            } catch {
                // ignore
            }
        }

        res.json({
            success: true,
            data: toPostItem({ ...post, view_count: (post.view_count || 0) + (isOwner ? 0 : 1) }),
        });
    } catch (error) {
        next(error);
    }
};

// ---------------------------------------------------------------------------
// GET /photoscroll/my/posts  (authenticated)
// ---------------------------------------------------------------------------
exports.listOwnPosts = async (req, res, next) => {
    try {
        const limit = clampLimit(req.query.limit, 20);
        const cursor = decodeCursor(req.query.cursor);

        let query = req.supabase
            .from("photo_posts")
            .select(POST_SELECT)
            .eq("author_id", req.user.id);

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

// ---------------------------------------------------------------------------
// GET /users/:userId/photoscroll  (anonymous-safe)
// Public approved posts authored by the given user.
// ---------------------------------------------------------------------------
exports.getUserPosts = async (req, res, next) => {
    try {
        const { client, user } = await resolveViewer(req);
        const limit = clampLimit(req.query.limit, 20);
        const cursor = decodeCursor(req.query.cursor);

        let query = client
            .from("photo_posts")
            .select(POST_SELECT)
            .eq("author_id", req.params.userId);

        if (!user || user.id !== req.params.userId) {
            query = query
                .eq("visibility", "public")
                .eq("moderation_status", "approved");
        }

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
