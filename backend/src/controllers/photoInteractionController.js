/**
 * photoInteractionController.js
 *
 * MIGRATION-GATED: handlers depend on migration 008_photo_interactions.sql
 * (photo_comments, saves, reposts, recommendation_feedback) and migration
 * 010_photo_moderation.sql (reports.photo_post_id). Reads degrade gracefully
 * (200 with migrationPending); writes return 503 MIGRATION_PENDING until the
 * migrations have been approved and executed.
 */

const { isMissingTable, stripPhoneFields, resolveViewer } = require("../lib/apiUtils");
const { encodeCursor, decodeCursor } = require("../lib/feedCursor");
const { notifyNewComment } = require("../lib/photoNotifications");

const FEEDBACK_SIGNALS = [
    "not_interested",
    "hide",
    "mute_creator",
    "unfollow",
];

function migrationPendingWrite(res) {
    return res.status(503).json({
        success: false,
        code: "MIGRATION_PENDING",
        message: "Photo interactions are awaiting database migration approval.",
    });
}

function clampLimit(raw, fallback) {
    const n = Number(raw);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(50, Math.max(1, Math.trunc(n)));
}

// ────────────────────────────────────────────────────────────────────────────
// POST /photoscroll/:postId/comments  (authenticated)
// ────────────────────────────────────────────────────────────────────────────
exports.addComment = async (req, res, next) => {
    try {
        const body =
            req.body?.body !== undefined && req.body?.body !== null
                ? String(req.body.body).trim()
                : "";

        if (body.length < 1 || body.length > 1000) {
            return res.status(400).json({
                success: false,
                message: "Comment body must be between 1 and 1000 characters.",
            });
        }

        let parentId =
            req.body?.parent_id !== undefined && req.body?.parent_id !== null
                ? String(req.body.parent_id).trim()
                : null;

        if (parentId === "") parentId = null;

        const { data: comment, error } = await req.supabase
            .from("photo_comments")
            .insert({
                post_id: req.params.postId,
                author_id: req.user.id,
                parent_id: parentId,
                body,
            })
            .select()
            .single();

        if (error) {
            if (isMissingTable(error)) return migrationPendingWrite(res);
            throw error;
        }

        // Best-effort counter maintenance on the parent post.
        let postAuthorId = null;
        {
            const { data: post, error: postError } = await req.supabase
                .from("photo_posts")
                .select("id, author_id, comment_count")
                .eq("id", req.params.postId)
                .limit(1)
                .maybeSingle();

            if (!postError && post) {
                postAuthorId = post.author_id;

                try {
                    await req.supabase
                        .from("photo_posts")
                        .update({
                            comment_count: (post.comment_count || 0) + 1,
                            updated_at: new Date().toISOString(),
                        })
                        .eq("id", req.params.postId);
                } catch {
                    // Counter maintenance is best-effort.
                }
            } else if (postError && !isMissingTable(postError)) {
                throw postError;
            }
        }

        // Notify the post author about the new comment (skips self-comments).
        await notifyNewComment(req.supabase, {
            commentId: comment.id,
            postId: req.params.postId,
            recipientId: postAuthorId,
            actorId: req.user.id,
        });

        res.status(201).json({
            success: true,
            message: "Comment added.",
            data: comment,
        });
    } catch (error) {
        next(error);
    }
};

// ────────────────────────────────────────────────────────────────────────────
// DELETE /photoscroll/comments/:commentId  (authenticated, owner-only)
// ────────────────────────────────────────────────────────────────────────────
exports.deleteComment = async (req, res, next) => {
    try {
        const { data, error } = await req.supabase
            .from("photo_comments")
            .update({
                is_deleted: true,
                updated_at: new Date().toISOString(),
            })
            .eq("id", req.params.commentId)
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
                message: "Comment not found or not yours.",
            });
        }

        res.json({
            success: true,
            message: "Comment deleted.",
        });
    } catch (error) {
        next(error);
    }
};

// ────────────────────────────────────────────────────────────────────────────
// GET /photoscroll/:postId/comments  (anonymous-safe)
// Top-level comments with reply counts.
// ────────────────────────────────────────────────────────────────────────────
exports.listComments = async (req, res, next) => {
    try {
        const { client } = await resolveViewer(req);

        const limit = clampLimit(req.query.limit, 20);
        const cursor = decodeCursor(req.query.cursor);

        // Reply counts: fetch the full non-deleted set (bounded) once.
        const { data: allRows, error: allError } = await client
            .from("photo_comments")
            .select("id, parent_id, is_deleted, created_at")
            .eq("post_id", req.params.postId)
            .limit(1000);

        if (allError) {
            if (isMissingTable(allError)) {
                return res.json({
                    success: true,
                    data: [],
                    nextCursor: null,
                    migrationPending: true,
                });
            }
            throw allError;
        }

        const live = (allRows || []).filter((row) => !row.is_deleted);
        const replyCounts = new Map();

        for (const row of live) {
            if (row.parent_id) {
                replyCounts.set(
                    row.parent_id,
                    (replyCounts.get(row.parent_id) || 0) + 1
                );
            }
        }

        let query = client
            .from("photo_comments")
            .select(
                [
                    "*",
                    "profiles ( id, full_name, avatar_path, username )",
                ].join(", ")
            )
            .eq("post_id", req.params.postId)
            .eq("is_deleted", false)
            .is("parent_id", null);

        if (cursor && cursor.created_at) {
            query = query.lt("created_at", String(cursor.created_at));
        }

        const { data, error } = await query
            .order("created_at", { ascending: false })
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

        const items = page.map((row) => {
            const author = row.profiles || null;
            const item = { ...row, author, replyCount: replyCounts.get(row.id) || 0 };
            delete item.profiles;
            return stripPhoneFields(item);
        });

        const nextCursor =
            rows.length > limit
                ? encodeCursor({ created_at: page[page.length - 1].created_at })
                : null;

        res.json({
            success: true,
            data: items,
            nextCursor,
        });
    } catch (error) {
        next(error);
    }
};

// ────────────────────────────────────────────────────────────────────────────
// POST /photoscroll/:postId/save  (authenticated)
// DELETE /photoscroll/:postId/save  (authenticated)
// ────────────────────────────────────────────────────────────────────────────
exports.savePost = async (req, res, next) => {
    try {
        const { data, error } = await req.supabase
            .from("saves")
            .upsert(
                {
                    user_id: req.user.id,
                    post_id: req.params.postId,
                },
                {
                    onConflict: "user_id,post_id",
                    ignoreDuplicates: true,
                }
            )
            .select("id")
            .maybeSingle();

        if (error) {
            if (isMissingTable(error)) return migrationPendingWrite(res);
            throw error;
        }

        // Counter maintenance only when the save was newly recorded.
        if (data) {
            const { data: post, error: postError } = await req.supabase
                .from("photo_posts")
                .select("id, save_count")
                .eq("id", req.params.postId)
                .limit(1)
                .maybeSingle();

            if (!postError && post) {
                try {
                    await req.supabase
                        .from("photo_posts")
                        .update({ save_count: (post.save_count || 0) + 1 })
                        .eq("id", req.params.postId);
                } catch {
                    // best-effort
                }
            }
        }

        res.status(201).json({
            success: true,
            message: "Post saved.",
            data: { saved: true },
        });
    } catch (error) {
        next(error);
    }
};

exports.unsavePost = async (req, res, next) => {
    try {
        const { data, error } = await req.supabase
            .from("saves")
            .delete()
            .eq("user_id", req.user.id)
            .eq("post_id", req.params.postId)
            .select("id");

        if (error) {
            if (isMissingTable(error)) return migrationPendingWrite(res);
            throw error;
        }

        if (Array.isArray(data) && data.length > 0) {
            const { data: post, error: postError } = await req.supabase
                .from("photo_posts")
                .select("id, save_count")
                .eq("id", req.params.postId)
                .limit(1)
                .maybeSingle();

            if (!postError && post) {
                try {
                    await req.supabase
                        .from("photo_posts")
                        .update({
                            save_count: Math.max(0, (post.save_count || 0) - 1),
                        })
                        .eq("id", req.params.postId);
                } catch {
                    // best-effort
                }
            }
        }

        res.json({
            success: true,
            message: "Post unsaved.",
            data: { saved: false },
        });
    } catch (error) {
        next(error);
    }
};

// ────────────────────────────────────────────────────────────────────────────
// POST /photoscroll/:postId/repost  (authenticated)
// DELETE /photoscroll/:postId/repost  (authenticated)
// ────────────────────────────────────────────────────────────────────────────
exports.repostPost = async (req, res, next) => {
    try {
        const caption =
            req.body?.caption !== undefined && req.body?.caption !== null
                ? String(req.body.caption).slice(0, 2200)
                : null;

        const { data, error } = await req.supabase
            .from("reposts")
            .upsert(
                {
                    user_id: req.user.id,
                    original_post_id: req.params.postId,
                    caption,
                },
                {
                    onConflict: "user_id,original_post_id",
                    ignoreDuplicates: true,
                }
            )
            .select("id, user_id, original_post_id, created_at")
            .maybeSingle();

        if (error) {
            if (isMissingTable(error)) return migrationPendingWrite(res);
            throw error;
        }

        let postAuthorId = null;

        if (data) {
            const { data: post, error: postError } = await req.supabase
                .from("photo_posts")
                .select("id, author_id, repost_count")
                .eq("id", req.params.postId)
                .limit(1)
                .maybeSingle();

            if (!postError && post) {
                postAuthorId = post.author_id;

                try {
                    await req.supabase
                        .from("photo_posts")
                        .update({ repost_count: (post.repost_count || 0) + 1 })
                        .eq("id", req.params.postId);
                } catch {
                    // best-effort
                }
            }
        }

        res.status(201).json({
            success: true,
            message: "Post reposted.",
            data: { reposted: true },
        });
    } catch (error) {
        next(error);
    }
};

exports.unrepostPost = async (req, res, next) => {
    try {
        const { data, error } = await req.supabase
            .from("reposts")
            .delete()
            .eq("user_id", req.user.id)
            .eq("original_post_id", req.params.postId)
            .select("id");

        if (error) {
            if (isMissingTable(error)) return migrationPendingWrite(res);
            throw error;
        }

        if (Array.isArray(data) && data.length > 0) {
            const { data: post, error: postError } = await req.supabase
                .from("photo_posts")
                .select("id, repost_count")
                .eq("id", req.params.postId)
                .limit(1)
                .maybeSingle();

            if (!postError && post) {
                try {
                    await req.supabase
                        .from("photo_posts")
                        .update({
                            repost_count: Math.max(
                                0,
                                (post.repost_count || 0) - 1
                            ),
                        })
                        .eq("id", req.params.postId);
                } catch {
                    // best-effort
                }
            }
        }

        res.json({
            success: true,
            message: "Repost removed.",
            data: { reposted: false },
        });
    } catch (error) {
        next(error);
    }
};

// ────────────────────────────────────────────────────────────────────────────
// POST /photoscroll/:postId/report  (authenticated)
// ────────────────────────────────────────────────────────────────────────────
exports.reportPost = async (req, res, next) => {
    try {
        const reason =
            req.body?.reason !== undefined && req.body?.reason !== null
                ? String(req.body.reason).trim().slice(0, 1000)
                : "";

        if (!reason) {
            return res.status(400).json({
                success: false,
                message: "A report reason is required.",
            });
        }

        const { data, error } = await req.supabase
            .from("reports")
            .insert({
                reporter_id: req.user.id,
                item_type: "photo_post",
                item_id: req.params.postId,
                photo_post_id: req.params.postId,
                reason,
            })
            .select("id")
            .maybeSingle();

        if (error) {
            if (isMissingTable(error)) return migrationPendingWrite(res);
            throw error;
        }

        res.status(201).json({
            success: true,
            message: "Report submitted.",
            data: data || {},
        });
    } catch (error) {
        next(error);
    }
};

// ────────────────────────────────────────────────────────────────────────────
// POST /photoscroll/:postId/feedback  (authenticated)
// ────────────────────────────────────────────────────────────────────────────
exports.submitFeedback = async (req, res, next) => {
    try {
        const signal =
            req.body?.signal !== undefined && req.body?.signal !== null
                ? String(req.body.signal).trim()
                : "";

        if (!FEEDBACK_SIGNALS.includes(signal)) {
            return res.status(400).json({
                success: false,
                message:
                    "signal must be one of: not_interested, hide, mute_creator, unfollow.",
            });
        }

        const { data, error } = await req.supabase
            .from("recommendation_feedback")
            .upsert(
                {
                    user_id: req.user.id,
                    post_id: req.params.postId,
                    signal,
                },
                {
                    onConflict: "user_id,post_id,signal",
                    ignoreDuplicates: true,
                }
            )
            .select("id")
            .maybeSingle();

        if (error) {
            if (isMissingTable(error)) return migrationPendingWrite(res);
            throw error;
        }

        res.status(201).json({
            success: true,
            message: "Feedback recorded.",
            data: { recorded: true },
        });
    } catch (error) {
        next(error);
    }
};
