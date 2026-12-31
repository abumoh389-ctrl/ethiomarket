
const MAX_MESSAGE_LENGTH = 5000;

exports.getConversations = async (req, res, next) => {
    try {
        const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
        const { data, error } = await req.supabase
            .from("conversations")
            .select("*")
            .or(`user_one.eq.${req.user.id},user_two.eq.${req.user.id}`)
            .order("last_message_at", { ascending: false, nullsFirst: false })
            .limit(limit);

        if (error) throw error;

        res.json({ success: true, data });
    } catch (error) {
        next(error);
    }
};

exports.getMessages = async (req, res, next) => {
    try {
        const conversationId = req.params.conversationId;
        const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 40));
        const before = req.query.before ? String(req.query.before).trim() : null;

        const { data: conversation, error: conversationError } =
            await req.supabase
                .from("conversations")
                .select("id")
                .eq("id", conversationId)
                .or(`user_one.eq.${req.user.id},user_two.eq.${req.user.id}`)
                .maybeSingle();

        if (conversationError) throw conversationError;

        if (!conversation) {
            return res.status(403).json({
                success: false,
                message: "You are not a member of this conversation.",
            });
        }

        let query = req.supabase
            .from("messages")
            .select("*")
            .eq("conversation_id", conversationId)
            .order("created_at", { ascending: false })
            .limit(limit);

        if (before) {
            query = query.lt("created_at", before);
        }

        const { data, error } = await query;

        if (error) throw error;

        // Return oldest-to-newest for display while paginating from newest
        const ordered = (data || []).slice().reverse();

        res.json({ success: true, data: ordered });
    } catch (error) {
        next(error);
    }
};

exports.sendMessage = async (req, res, next) => {
    try {
        const { body, image_path, reply_to_id } = req.body;
        const cleanBody = body ? String(body).trim() : "";

        if (!cleanBody && !image_path) {
            return res.status(400).json({
                success: false,
                message: "Message text or attachment is required.",
            });
        }

        if (cleanBody.length > MAX_MESSAGE_LENGTH) {
            return res.status(400).json({
                success: false,
                message: `Message text must not exceed ${MAX_MESSAGE_LENGTH} characters.`,
            });
        }

        const conversationId = req.params.conversationId;

        if (image_path) {
            const normalizedPath = String(image_path).trim();
            if (
                normalizedPath.includes("..") ||
                !normalizedPath.startsWith(`${conversationId}/`)
            ) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid attachment path for this conversation.",
                });
            }
        }

        const { data: conversation, error: conversationError } =
            await req.supabase
                .from("conversations")
                .select("id, user_one, user_two")
                .eq("id", conversationId)
                .or(`user_one.eq.${req.user.id},user_two.eq.${req.user.id}`)
                .maybeSingle();

        if (conversationError) throw conversationError;

        if (!conversation) {
            return res.status(403).json({
                success: false,
                message: "You are not a member of this conversation.",
            });
        }

        const otherUserId =
            conversation.user_one === req.user.id
                ? conversation.user_two
                : conversation.user_one;

        const { data: isBlocked, error: blockErr } = await req.supabase.rpc(
            "is_blocked_between",
            { _a: req.user.id, _b: otherUserId }
        );

        if (!blockErr && isBlocked) {
            return res.status(403).json({
                success: false,
                message: "Messaging is blocked between these users.",
            });
        }

        const insertPayload = {
            conversation_id: conversationId,
            sender_id: req.user.id,
            body: cleanBody || null,
            image_path: image_path ? String(image_path).trim() : null,
        };

        if (reply_to_id) {
            insertPayload.reply_to_id = reply_to_id;
        }

        const { data, error } = await req.supabase
            .from("messages")
            .insert(insertPayload)
            .select()
            .single();

        if (error) throw error;

        // Best-effort sync (DB trigger may already handle this).
        const { error: updateError } = await req.supabase
            .from("conversations")
            .update({
                last_message_at: data.created_at || new Date().toISOString(),
                last_message_body: cleanBody
                    ? cleanBody.slice(0, 100)
                    : "Photo attachment",
            })
            .eq("id", conversationId);

        if (updateError) {
            console.warn(
                "Conversation preview update skipped:",
                updateError.message
            );
        }

        res.status(201).json({ success: true, data });
    } catch (error) {
        next(error);
    }
};
