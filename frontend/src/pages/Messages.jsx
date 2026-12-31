import "./Messages.css";

import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from "react";

import {
    useSearchParams,
    useNavigate,
} from "react-router-dom";

import {
    Send,
    MessageCircle,
    ImagePlus,
    ArrowLeft,
    RefreshCw,
    User,
    Bell,
    X,
    MoreVertical,
    Pencil,
    Trash2,
    Ban,
    Check,
    ShieldCheck,
    Reply,
    Copy,
    ChevronDown,
    Search,
    Archive,
    BellOff,
    CheckCheck,
    Flag,
    Package,
    Briefcase,
    CalendarDays,
    Building2,
    Pin,
    PinOff,
    Volume2,
    VolumeX,
    ExternalLink,
    Download,
    RotateCcw,
} from "lucide-react";

import ImageViewer from "../components/ImageViewer";

import {
    supabase,
    uploadPrivateFile,
    getSignedImage,
} from "../services/supabase";

import useAuth from "../hooks/useAuth";

// ─────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────

function formatTime(isoString) {
    if (!isoString) return "";
    return new Date(isoString).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
    });
}

function formatDate(isoString) {
    if (!isoString) return "";
    const d = new Date(isoString);
    const now = new Date();
    const diffDays = Math.floor((now - d) / 86400000);
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    return d.toLocaleDateString([], {
        weekday: "long",
        month: "short",
        day: "numeric",
    });
}

function formatRelativeTime(isoString) {
    if (!isoString) return "";
    const diff = Date.now() - new Date(isoString).getTime();
    if (diff < 60000) return "now";
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h`;
    return new Date(isoString).toLocaleDateString([], {
        month: "short",
        day: "numeric",
    });
}

/** Returns true if two dates are on different calendar days */
function isDifferentDay(isoA, isoB) {
    if (!isoA || !isoB) return false;
    const a = new Date(isoA);
    const b = new Date(isoB);
    return (
        a.getFullYear() !== b.getFullYear() ||
        a.getMonth() !== b.getMonth() ||
        a.getDate() !== b.getDate()
    );
}

// Quick reactions
const QUICK_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

// Listing type icons
const LISTING_ICONS = {
    product: Package,
    worker: Briefcase,
    worker_service: Briefcase,
    daily_job: CalendarDays,
    org_job: Building2,
    organization_job: Building2,
};

const MESSAGE_PAGE_SIZE = 40;
const URL_REGEX = /(https?:\/\/[^\s<>"']+)/gi;

function renderTextWithLinks(text) {
    if (!text) return null;
    const parts = String(text).split(URL_REGEX);
    return parts.map((part, idx) => {
        if (/^https?:\/\//i.test(part)) {
            try {
                const parsed = new URL(part);
                if (parsed.protocol === "http:" || parsed.protocol === "https:") {
                    return (
                        <a
                            key={idx}
                            href={parsed.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="message-link"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {part}
                        </a>
                    );
                }
            } catch {
                return part;
            }
        }
        return part;
    });
}

function playNotificationSound() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        gain.gain.setValueAtTime(0.06, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.18);
    } catch {
        // Ignore autoplay restrictions
    }
}

function loadStoredPrefs(userId) {
    if (!userId) return { pinned: [], archived: [], muted: [], unread: [] };
    try {
        const raw = localStorage.getItem(`em_conv_prefs_${userId}`);
        if (!raw) return { pinned: [], archived: [], muted: [], unread: [] };
        const parsed = JSON.parse(raw);
        return {
            pinned: Array.isArray(parsed.pinned) ? parsed.pinned : [],
            archived: Array.isArray(parsed.archived) ? parsed.archived : [],
            muted: Array.isArray(parsed.muted) ? parsed.muted : [],
            unread: Array.isArray(parsed.unread) ? parsed.unread : [],
        };
    } catch {
        return { pinned: [], archived: [], muted: [], unread: [] };
    }
}

// ─────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────

export default function Messages() {
    const { user } = useAuth();
    const [searchParams] = useSearchParams();
    const navigate = useNavigate();

    // ── State ──
    const [conversations, setConversations] = useState([]);
    const [selectedConversation, setSelectedConversation] = useState(null);
    const [messages, setMessages] = useState([]);
    const [messageText, setMessageText] = useState("");

    const [loading, setLoading] = useState(true);
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");

    const [attachment, setAttachment] = useState(null);
    const [attachmentPreview, setAttachmentPreview] = useState(null);

    const [onlineUsers, setOnlineUsers] = useState([]);
    const [typingUsers, setTypingUsers] = useState({});   // { userId: timestamp }
    const [unreadCounts, setUnreadCounts] = useState({});

    const [notification, setNotification] = useState(null);

    const [editingMessageId, setEditingMessageId] = useState(null);
    const [editText, setEditText] = useState("");

    const [replyingTo, setReplyingTo] = useState(null); // { id, body, sender_id }

    const [activeMessageMenu, setActiveMessageMenu] = useState(null);
    const [conversationMenuOpen, setConversationMenuOpen] = useState(false);

    const [blockedByMe, setBlockedByMe] = useState(false);
    const [blockedByOther, setBlockedByOther] = useState(false);
    const [blockLoading, setBlockLoading] = useState(false);

    // Search / filter
    const [convSearch, setConvSearch] = useState("");
    const [convFilter, setConvFilter] = useState("all"); // all | unread | archived

    // Per-user inbox preferences (pin, archive, mute, manual unread)
    const [convPrefs, setConvPrefs] = useState(() => loadStoredPrefs(user?.id));
    const [soundEnabled, setSoundEnabled] = useState(() => {
        try {
            return localStorage.getItem(`em_msg_sound_${user?.id || "anon"}`) !== "false";
        } catch {
            return true;
        }
    });
    const [onlineVisibility, setOnlineVisibility] = useState(true);

    // Pagination & viewer
    const [hasMoreMessages, setHasMoreMessages] = useState(false);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [viewerImages, setViewerImages] = useState([]);
    const [viewerIndex, setViewerIndex] = useState(0);
    const [listingContext, setListingContext] = useState(null);

    // Scroll-to-bottom visibility
    const [showScrollBtn, setShowScrollBtn] = useState(false);

    // Track if user has scrolled up (suppress auto-scroll)
    const userScrolledUp = useRef(false);

    // Refs
    const bottomRef = useRef(null);
    const chatMessagesRef = useRef(null);
    const notificationTimerRef = useRef(null);
    const typingChannelRef = useRef(null);
    const typingTimerRef = useRef(null);
    const preparedProductRef = useRef(null);
    const fileInputRef = useRef(null);

    // ─────────────────────────────────────
    // NAVIGATE TO PUBLIC PROFILE
    // ─────────────────────────────────────

    function openPublicProfile(userId) {
        if (!userId || userId === user?.id) return;
        navigate(`/profile/${userId}`);
    }

    // ─────────────────────────────────────
    // NOTIFICATION TOAST
    // ─────────────────────────────────────

    const showNotification = useCallback((name, body) => {
        setNotification({
            name,
            body: body || "Sent you a new message.",
            time: formatTime(new Date().toISOString()),
        });
        if (notificationTimerRef.current) clearTimeout(notificationTimerRef.current);
        notificationTimerRef.current = setTimeout(() => setNotification(null), 6000);
    }, []);

    function closeNotification() {
        setNotification(null);
        if (notificationTimerRef.current) clearTimeout(notificationTimerRef.current);
    }

    // ─────────────────────────────────────
    // SCROLL MANAGEMENT
    // ─────────────────────────────────────

    function scrollToBottom(behavior = "smooth") {
        bottomRef.current?.scrollIntoView({ behavior });
        userScrolledUp.current = false;
        setShowScrollBtn(false);
    }

    function handleMessagesScroll(event) {
        const el = event.currentTarget;
        const isNearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        userScrolledUp.current = !isNearBottom;
        setShowScrollBtn(!isNearBottom);
    }

    // ─────────────────────────────────────
    // LOAD CONVERSATIONS
    // ─────────────────────────────────────

    const loadConversations = useCallback(async () => {
        if (!user?.id) { setLoading(false); return; }
        setLoading(true);
        setError("");

        try {
            const { data, error: qErr } = await supabase
                .from("conversations")
                .select("*")
                .or(`user_one.eq.${user.id},user_two.eq.${user.id}`)
                .order("last_message_at", { ascending: false });

            if (qErr) throw qErr;

            const allRows = data || [];
            const seenOthers = new Set();
            const rows = allRows.filter((c) => {
                const otherId = c.user_one === user.id ? c.user_two : c.user_one;
                if (seenOthers.has(otherId)) return false;
                seenOthers.add(otherId);
                return true;
            });

            const otherIds = [...new Set(rows.map((c) =>
                c.user_one === user.id ? c.user_two : c.user_one
            ))];

            let profiles = [];
            if (otherIds.length > 0) {
                const { data: pd, error: pe } = await supabase
                    .from("profiles")
                    .select("id,full_name,avatar_path,is_verified")
                    .in("id", otherIds);
                if (pe) throw pe;
                profiles = pd || [];
            }

            const profileMap = Object.fromEntries(profiles.map((p) => [p.id, p]));

            const enriched = await Promise.all(rows.map(async (c) => {
                const otherId = c.user_one === user.id ? c.user_two : c.user_one;
                const profile = profileMap[otherId] || null;
                let avatarUrl = null;
                if (profile?.avatar_path) {
                    avatarUrl = await getSignedImage("avatars", profile.avatar_path);
                }
                return { ...c, otherUserId: otherId, otherProfile: profile, avatarUrl };
            }));

            setConversations(enriched);

            // Unread counts
            if (rows.length > 0) {
                const { data: unread } = await supabase
                    .from("messages")
                    .select("conversation_id")
                    .in("conversation_id", rows.map((c) => c.id))
                    .neq("sender_id", user.id)
                    .is("read_at", null);

                const counts = {};
                (unread || []).forEach((m) => {
                    counts[m.conversation_id] = (counts[m.conversation_id] || 0) + 1;
                });
                setUnreadCounts(counts);
            } else {
                setUnreadCounts({});
            }

            // Auto-open from URL param
            const reqId = searchParams.get("conversation") || searchParams.get("id");
            if (reqId) {
                const orig = allRows.find((c) => c.id === reqId);
                const otherId = orig
                    ? orig.user_one === user.id ? orig.user_two : orig.user_one
                    : null;
                const found = enriched.find(
                    (c) => c.id === reqId || (otherId && c.otherUserId === otherId)
                );
                if (found) setSelectedConversation(found);
            }
        } catch (err) {
            setError(err.message || "Could not load conversations.");
        } finally {
            setLoading(false);
        }
    }, [user?.id, searchParams]);

    // Sync preferences when user changes
    useEffect(() => {
        setConvPrefs(loadStoredPrefs(user?.id));
    }, [user?.id]);

    const updateConvPref = useCallback((key, conversationId) => {
        if (!user?.id || !conversationId) return;
        setConvPrefs((prev) => {
            const list = prev[key] || [];
            const exists = list.includes(conversationId);
            const next = {
                ...prev,
                [key]: exists
                    ? list.filter((id) => id !== conversationId)
                    : [...list, conversationId],
            };
            try {
                localStorage.setItem(`em_conv_prefs_${user.id}`, JSON.stringify(next));
            } catch {
                // ignore storage quota errors
            }
            return next;
        });
    }, [user?.id]);

    const toggleSound = useCallback(() => {
        setSoundEnabled((prev) => {
            const next = !prev;
            try {
                localStorage.setItem(`em_msg_sound_${user?.id || "anon"}`, String(next));
            } catch {
                // ignore
            }
            return next;
        });
    }, [user?.id]);

    useEffect(() => {
        if (!user?.id) return;
        supabase
            .from("user_settings")
            .select("online_status_visibility")
            .eq("user_id", user.id)
            .maybeSingle()
            .then(({ data }) => {
                if (data && typeof data.online_status_visibility === "boolean") {
                    setOnlineVisibility(data.online_status_visibility);
                }
            })
            .catch(() => {});
    }, [user?.id]);

    // ─────────────────────────────────────
    // LOAD MESSAGES (PAGINATED)
    // ─────────────────────────────────────

    const loadMessages = useCallback(async (conversationId) => {
        if (!conversationId || !user?.id) return;

        const { data, error: qErr } = await supabase
            .from("messages")
            .select("*")
            .eq("conversation_id", conversationId)
            .order("created_at", { ascending: false })
            .limit(MESSAGE_PAGE_SIZE);

        if (qErr) throw qErr;

        const raw = data || [];
        setHasMoreMessages(raw.length === MESSAGE_PAGE_SIZE);

        const rows = raw.slice().reverse();
        const signed = await Promise.all(rows.map(async (m) => ({
            ...m,
            status: "sent",
            signedImage: m.image_path
                ? await getSignedImage("message-attachments", m.image_path)
                : null,
        })));

        setMessages(signed);

        // Mark received as read
        const unreadIds = rows
            .filter((m) => m.sender_id !== user.id && !m.read_at)
            .map((m) => m.id);

        if (unreadIds.length > 0) {
            await supabase
                .from("messages")
                .update({ read_at: new Date().toISOString() })
                .in("id", unreadIds)
                .is("read_at", null);
        }

        setUnreadCounts((c) => ({ ...c, [conversationId]: 0 }));
    }, [user?.id]);

    const loadOlderMessages = useCallback(async () => {
        if (!selectedConversation?.id || !user?.id || loadingOlder || !hasMoreMessages) return;
        const oldest = messages.find((m) => !String(m.id).startsWith("temp-"));
        if (!oldest?.created_at) return;

        setLoadingOlder(true);
        const container = chatMessagesRef.current;
        const prevHeight = container?.scrollHeight || 0;

        try {
            const { data, error: qErr } = await supabase
                .from("messages")
                .select("*")
                .eq("conversation_id", selectedConversation.id)
                .lt("created_at", oldest.created_at)
                .order("created_at", { ascending: false })
                .limit(MESSAGE_PAGE_SIZE);

            if (qErr) throw qErr;

            const raw = data || [];
            setHasMoreMessages(raw.length === MESSAGE_PAGE_SIZE);

            const older = await Promise.all(raw.slice().reverse().map(async (m) => ({
                ...m,
                status: "sent",
                signedImage: m.image_path
                    ? await getSignedImage("message-attachments", m.image_path)
                    : null,
            })));

            setMessages((cur) => {
                const existingIds = new Set(cur.map((m) => m.id));
                const deduped = older.filter((m) => !existingIds.has(m.id));
                return [...deduped, ...cur];
            });

            requestAnimationFrame(() => {
                if (container) {
                    container.scrollTop = container.scrollHeight - prevHeight;
                }
            });
        } catch (err) {
            setError(err.message || "Could not load older messages.");
        } finally {
            setLoadingOlder(false);
        }
    }, [selectedConversation?.id, user?.id, loadingOlder, hasMoreMessages, messages]);

    // ─────────────────────────────────────
    // MARK NOTIFICATIONS READ
    // ─────────────────────────────────────

    const markConversationNotificationsAsRead = useCallback(async (conversation) => {
        if (!user?.id || !conversation?.otherUserId) return;
        await supabase
            .from("notifications")
            .update({ is_read: true })
            .eq("user_id", user.id)
            .eq("type", "message")
            .eq("is_read", false)
            .or([
                `sender_id.eq.${conversation.otherUserId}`,
                `data->>sender_id.eq.${conversation.otherUserId}`,
                `data->>senderId.eq.${conversation.otherUserId}`,
                `data->>conversation_id.eq.${conversation.id}`,
            ].join(","));
    }, [user?.id]);

    // ─────────────────────────────────────
    // INITIAL LOAD
    // ─────────────────────────────────────

    useEffect(() => { loadConversations(); }, [loadConversations]);

    // ─────────────────────────────────────
    // PREPARE PRODUCT MESSAGE
    // ─────────────────────────────────────

    useEffect(() => {
        const productId = searchParams.get("productId");
        if (!productId || !selectedConversation || preparedProductRef.current === productId) return;

        let active = true;
        async function prepare() {
            try {
                const { data } = await supabase
                    .from("products_feed")
                    .select("title")
                    .eq("id", productId)
                    .maybeSingle();
                if (!active) return;
                const name = data?.title || "your product";
                setMessageText((cur) => cur.trim()
                    ? cur
                    : `Hi, I'm interested in buying your ${name}. Is it still available?`);
                preparedProductRef.current = productId;
            } catch (err) {
                if (active) setError(err.message || "Could not prepare product message.");
            }
        }
        prepare();
        return () => { active = false; };
    }, [searchParams, selectedConversation?.id]);

    // ─────────────────────────────────────
    // GLOBAL REALTIME — NEW MESSAGES (FOR NOTIFICATIONS)
    // ─────────────────────────────────────

    useEffect(() => {
        if (!user?.id) return;

        const channel = supabase
            .channel(`all-user-messages-${user.id}`)
            .on("postgres_changes", {
                event: "INSERT",
                schema: "public",
                table: "messages",
            }, (payload) => {
                const incoming = payload.new;
                if (incoming.sender_id === user.id) return;
                const conversation = conversations.find((c) => c.id === incoming.conversation_id);
                if (!conversation) return;
                if (selectedConversation?.id === incoming.conversation_id) return;

                setUnreadCounts((c) => ({
                    ...c,
                    [incoming.conversation_id]: (c[incoming.conversation_id] || 0) + 1,
                }));

                // Bump conversation to top
                setConversations((prev) => {
                    const idx = prev.findIndex((c) => c.id === incoming.conversation_id);
                    if (idx <= 0) return prev;
                    const updated = [...prev];
                    const [item] = updated.splice(idx, 1);
                    return [
                        { ...item, last_message_at: incoming.created_at, last_message_body: incoming.body },
                        ...updated,
                    ];
                });

                if (!convPrefs.muted.includes(incoming.conversation_id)) {
                    if (soundEnabled) {
                        playNotificationSound();
                    }
                    showNotification(
                        conversation.otherProfile?.full_name || "Marketplace member",
                        incoming.body || "Sent you an image."
                    );
                    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
                        try {
                            new Notification(conversation.otherProfile?.full_name || "New message", {
                                body: incoming.body || "Sent you an image.",
                            });
                        } catch {
                            // ignore browser notification error
                        }
                    }
                }
            })
            .subscribe();

        return () => { supabase.removeChannel(channel); };
    }, [user?.id, conversations, selectedConversation?.id, showNotification, convPrefs.muted, soundEnabled]);

    // ─────────────────────────────────────
    // PRESENCE — ONLINE USERS
    // ─────────────────────────────────────

    useEffect(() => {
        if (!user?.id || !onlineVisibility) {
            setOnlineUsers([]);
            return;
        }

        const channel = supabase.channel("marketplace-online-users", {
            config: { presence: { key: user.id } },
        });

        channel
            .on("presence", { event: "sync" }, () => {
                const state = channel.presenceState();
                setOnlineUsers(Object.keys(state));
            })
            .subscribe(async (status) => {
                if (status === "SUBSCRIBED") {
                    await channel.track({ user_id: user.id, online_at: new Date().toISOString() });
                }
            });

        return () => { supabase.removeChannel(channel); };
    }, [user?.id, onlineVisibility]);

    // ─────────────────────────────────────
    // TYPING CHANNEL
    // ─────────────────────────────────────

    useEffect(() => {
        if (!user?.id || !selectedConversation?.id) return;

        const channelName = `typing-${selectedConversation.id}`;
        const channel = supabase.channel(channelName);
        typingChannelRef.current = channel;

        channel
            .on("broadcast", { event: "typing" }, ({ payload }) => {
                if (!payload?.userId || payload.userId === user.id) return;
                setTypingUsers((prev) => ({ ...prev, [payload.userId]: Date.now() }));

                // Auto-clear after 3 seconds of no updates
                setTimeout(() => {
                    setTypingUsers((prev) => {
                        const next = { ...prev };
                        if (next[payload.userId] && Date.now() - next[payload.userId] > 2800) {
                            delete next[payload.userId];
                        }
                        return next;
                    });
                }, 3200);
            })
            .on("broadcast", { event: "stop_typing" }, ({ payload }) => {
                if (!payload?.userId || payload.userId === user.id) return;
                setTypingUsers((prev) => {
                    const next = { ...prev };
                    delete next[payload.userId];
                    return next;
                });
            })
            .subscribe();

        return () => {
            if (typingChannelRef.current) {
                typingChannelRef.current.send({
                    type: "broadcast",
                    event: "stop_typing",
                    payload: { userId: user.id },
                }).catch(() => {});
            }
            supabase.removeChannel(channel);
            typingChannelRef.current = null;
        };
    }, [user?.id, selectedConversation?.id]);

    function broadcastTyping() {
        if (!typingChannelRef.current || !user?.id) return;
        typingChannelRef.current.send({
            type: "broadcast",
            event: "typing",
            payload: { userId: user.id },
        });
    }

    function broadcastStopTyping() {
        if (!typingChannelRef.current || !user?.id) return;
        typingChannelRef.current.send({
            type: "broadcast",
            event: "stop_typing",
            payload: { userId: user.id },
        });
    }

    function handleInputChange(e) {
        const val = e.target.value;
        setMessageText(val);
        if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
        if (val.trim()) {
            broadcastTyping();
            typingTimerRef.current = setTimeout(() => {
                broadcastStopTyping();
            }, 2500);
        } else {
            broadcastStopTyping();
        }
    }

    // ─────────────────────────────────────
    // BLOCK STATUS
    // ─────────────────────────────────────

    const loadBlockStatus = useCallback(async (otherUserId) => {
        if (!user?.id || !otherUserId) return;
        try {
            const { data: ownBlock } = await supabase
                .from("blocks")
                .select("blocker_id")
                .eq("blocker_id", user.id)
                .eq("blocked_id", otherUserId)
                .maybeSingle();

            setBlockedByMe(!!ownBlock);

            const { data: blockedResult } = await supabase.rpc(
                "is_blocked_between",
                { _a: user.id, _b: otherUserId }
            );
            setBlockedByOther(!!blockedResult && !ownBlock);
        } catch (err) {
            console.error("Block status check failed:", err);
            setBlockedByOther(false);
        }
    }, [user?.id]);

    // ─────────────────────────────────────
    // SELECT CONVERSATION
    // ─────────────────────────────────────

    useEffect(() => {
        if (!selectedConversation?.id || !user?.id) {
            setMessages([]);
            setBlockedByMe(false);
            setBlockedByOther(false);
            return;
        }

        const conversationId = selectedConversation.id;
        let active = true;

        loadMessages(conversationId).catch((err) => {
            if (active) setError(err.message);
        });

        markConversationNotificationsAsRead(selectedConversation);
        loadBlockStatus(selectedConversation.otherUserId);

        const channel = supabase
            .channel(`messages-${conversationId}`)
            // New message
            .on("postgres_changes", {
                event: "INSERT",
                schema: "public",
                table: "messages",
                filter: `conversation_id=eq.${conversationId}`,
            }, async (payload) => {
                const incoming = payload.new;
                let signedImage = null;
                if (incoming.image_path) {
                    try { signedImage = await getSignedImage("message-attachments", incoming.image_path); }
                    catch {}
                }
                if (!active) return;

                setMessages((cur) => {
                    if (cur.some((m) => m.id === incoming.id)) return cur;
                    return [...cur, { ...incoming, signedImage }];
                });

                // Clear typing indicator for the sender
                if (incoming.sender_id !== user.id) {
                    setTypingUsers((prev) => {
                        const next = { ...prev };
                        delete next[incoming.sender_id];
                        return next;
                    });

                    // Mark as read
                    supabase
                        .from("messages")
                        .update({ read_at: new Date().toISOString() })
                        .eq("id", incoming.id)
                        .is("read_at", null);

                    markConversationNotificationsAsRead(selectedConversation);

                    // Auto-scroll only if not reading old messages
                    if (!userScrolledUp.current) {
                        setTimeout(() => scrollToBottom("smooth"), 60);
                    }
                } else {
                    // Own message — always scroll
                    setTimeout(() => scrollToBottom("smooth"), 60);
                }

                // Update conversation last_message in sidebar
                setConversations((prev) => prev.map((c) =>
                    c.id === conversationId
                        ? { ...c, last_message_at: incoming.created_at, last_message_body: incoming.body }
                        : c
                ));
            })
            // Edits / read receipts / deletes
            .on("postgres_changes", {
                event: "UPDATE",
                schema: "public",
                table: "messages",
                filter: `conversation_id=eq.${conversationId}`,
            }, (payload) => {
                if (!active) return;
                setMessages((cur) => cur.map((m) =>
                    m.id === payload.new.id
                        ? { ...m, ...payload.new, signedImage: payload.new.image_path ? m.signedImage : null }
                        : m
                ));
            })
            .subscribe();

        return () => {
            active = false;
            supabase.removeChannel(channel);
        };
    }, [
        selectedConversation?.id,
        selectedConversation?.otherUserId,
        loadMessages,
        loadBlockStatus,
        markConversationNotificationsAsRead,
        user?.id,
    ]);

    // Initial scroll when messages load
    useEffect(() => {
        if (messages.length > 0) {
            setTimeout(() => scrollToBottom("auto"), 50);
        }
    }, [selectedConversation?.id]);

    // Cleanup
    useEffect(() => () => {
        if (notificationTimerRef.current) clearTimeout(notificationTimerRef.current);
        if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    }, []);

    // ─────────────────────────────────────
    // SEND MESSAGE (OPTIMISTIC + RETRY)
    // ─────────────────────────────────────

    async function performSend({ text, file, replyTo, tempId }) {
        if (!selectedConversation || !user?.id) return;

        try {
            let imagePath = null;
            if (file) {
                imagePath = await uploadPrivateFile(
                    "message-attachments",
                    file,
                    selectedConversation.id
                );
            }

            const payload = {
                conversation_id: selectedConversation.id,
                sender_id: user.id,
                body: text || null,
                image_path: imagePath,
            };

            if (replyTo) {
                payload.reply_to_id = replyTo.id;
            }

            const { data: inserted, error: insertErr } = await supabase
                .from("messages")
                .insert(payload)
                .select()
                .single();

            if (insertErr) throw insertErr;

            let signedImage = null;
            if (inserted?.image_path) {
                try {
                    signedImage = await getSignedImage("message-attachments", inserted.image_path);
                } catch {
                    signedImage = null;
                }
            }

            setMessages((cur) => {
                const withoutDup = cur.filter((m) => m.id !== inserted.id);
                return withoutDup.map((m) =>
                    m.id === tempId ? { ...inserted, status: "sent", signedImage } : m
                );
            });

            setConversations((prev) => {
                const idx = prev.findIndex((c) => c.id === selectedConversation.id);
                if (idx < 0) return prev;
                const updated = [...prev];
                const [item] = updated.splice(idx, 1);
                return [
                    {
                        ...item,
                        last_message_at: inserted.created_at,
                        last_message_body: text ? text.slice(0, 100) : "Photo attachment",
                    },
                    ...updated,
                ];
            });
        } catch (err) {
            setMessages((cur) =>
                cur.map((m) =>
                    m.id === tempId
                        ? { ...m, status: "failed", errorMessage: err.message || "Failed to send" }
                        : m
                )
            );
            setError(err.message || "Could not send message.");
        }
    }

    async function sendMessage(event) {
        event.preventDefault();
        if (!selectedConversation || !user?.id || sending) return;
        if (blockedByMe || blockedByOther) {
            setError("Messaging is unavailable because one user has blocked the other.");
            return;
        }
        const trimmed = messageText.trim();
        if (!trimmed && !attachment) return;

        setSending(true);
        setError("");
        broadcastStopTyping();

        const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const currentFile = attachment;
        const currentPreview = attachmentPreview;
        const currentReply = replyingTo;

        const optimisticMsg = {
            id: tempId,
            conversation_id: selectedConversation.id,
            sender_id: user.id,
            body: trimmed || null,
            image_path: null,
            signedImage: currentPreview || null,
            reply_to_id: currentReply?.id || null,
            created_at: new Date().toISOString(),
            status: "sending",
            _retryFile: currentFile || null,
            _retryReply: currentReply || null,
        };

        setMessages((cur) => [...cur, optimisticMsg]);
        setMessageText("");
        setAttachment(null);
        setAttachmentPreview(null);
        setReplyingTo(null);
        setTimeout(() => scrollToBottom("smooth"), 40);

        await performSend({
            text: trimmed,
            file: currentFile,
            replyTo: currentReply,
            tempId,
        });

        setSending(false);
    }

    async function retryMessage(failedMsg) {
        if (!failedMsg || sending) return;
        setError("");
        setMessages((cur) =>
            cur.map((m) => (m.id === failedMsg.id ? { ...m, status: "sending" } : m))
        );
        await performSend({
            text: failedMsg.body || "",
            file: failedMsg._retryFile || null,
            replyTo: failedMsg._retryReply || null,
            tempId: failedMsg.id,
        });
    }

    // ─────────────────────────────────────
    // ATTACHMENT SELECTION
    // ─────────────────────────────────────

    function selectAttachment(event) {
        const file = event.target.files?.[0];
        if (!file) return;

        const validTypes = ["image/jpeg", "image/png", "image/webp"];
        if (!validTypes.includes(file.type)) {
            setError("Choose a JPEG, PNG, or WebP image.");
            event.target.value = "";
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setError("Image size must be 5 MB or less.");
            event.target.value = "";
            return;
        }

        setError("");
        setAttachment(file);

        // Local preview
        const reader = new FileReader();
        reader.onload = (e) => setAttachmentPreview(e.target.result);
        reader.readAsDataURL(file);

        event.target.value = "";
    }

    // ─────────────────────────────────────
    // OPEN CONVERSATION
    // ─────────────────────────────────────

    function openConversation(conversation) {
        setSelectedConversation(conversation);
        setError("");
        setReplyingTo(null);
        setActiveMessageMenu(null);
        setConversationMenuOpen(false);
        setTypingUsers({});
        setUnreadCounts((c) => ({ ...c, [conversation.id]: 0 }));
        if (convPrefs.unread.includes(conversation.id)) {
            updateConvPref("unread", conversation.id);
        }
    }

    // ─────────────────────────────────────
    // STATUS HELPERS
    // ─────────────────────────────────────

    function isUserOnline(userId) {
        return onlineUsers.includes(userId);
    }

    function isUserTyping(userId) {
        const ts = typingUsers[userId];
        if (!ts) return false;
        return Date.now() - ts < 3200;
    }

    const selectedUserTyping = selectedConversation
        ? isUserTyping(selectedConversation.otherUserId)
        : false;

    // ─────────────────────────────────────
    // EDIT MESSAGE
    // ─────────────────────────────────────

    function startEditing(message) {
        if (message.sender_id !== user?.id || message.deleted_for_everyone_at) return;
        setEditingMessageId(message.id);
        setEditText(message.body || "");
        setActiveMessageMenu(null);
    }

    function cancelEditing() {
        setEditingMessageId(null);
        setEditText("");
    }

    async function saveEditedMessage(messageId) {
        if (!editText.trim()) { setError("Message cannot be empty."); return; }
        try {
            setError("");
            const { error: editErr } = await supabase.rpc("edit_own_message", {
                _message_id: messageId,
                _new_body: editText.trim(),
            });
            if (editErr) throw editErr;
            setMessages((cur) => cur.map((m) =>
                m.id === messageId
                    ? { ...m, body: editText.trim(), edited_at: new Date().toISOString() }
                    : m
            ));
            cancelEditing();
        } catch (err) {
            setError(err.message || "Could not edit message.");
        }
    }

    // ─────────────────────────────────────
    // DELETE
    // ─────────────────────────────────────

    async function deleteForEveryone(message) {
        if (message.sender_id !== user?.id) return;
        if (!window.confirm("Delete this message for everyone? This cannot be undone.")) return;
        try {
            setError("");
            const { error: delErr } = await supabase.rpc("delete_message_for_everyone", {
                _message_id: message.id,
            });
            if (delErr) throw delErr;
            setMessages((cur) => cur.map((m) =>
                m.id === message.id
                    ? { ...m, body: "This message was deleted", image_path: null, signedImage: null, deleted_for_everyone_at: new Date().toISOString() }
                    : m
            ));
            setActiveMessageMenu(null);
        } catch (err) {
            setError(err.message || "Could not delete message.");
        }
    }

    async function deleteForMe(message) {
        if (!window.confirm("Delete this message only from your chat?")) return;
        try {
            setError("");
            const { error: delErr } = await supabase.rpc("hide_message_for_me", {
                _message_id: message.id,
            });
            if (delErr) throw delErr;
            setMessages((cur) => cur.filter((m) => m.id !== message.id));
            setActiveMessageMenu(null);
        } catch (err) {
            setError(err.message || "Could not delete message.");
        }
    }

    // ─────────────────────────────────────
    // REACT TO MESSAGE
    // ─────────────────────────────────────

    async function reactToMessage(messageId, emoji) {
        try {
            // Store as a quick JSON patch on the message — real implementation
            // should use a separate reactions table, but we update metadata here
            // for immediate feedback. Silently fail if the RPC doesn't exist.
            await supabase.rpc("react_to_message", {
                _message_id: messageId,
                _emoji: emoji,
                _user_id: user.id,
            });
        } catch {
            // Graceful degradation — reaction feature may not be migrated yet
        }
        setActiveMessageMenu(null);
    }

    // ─────────────────────────────────────
    // COPY MESSAGE
    // ─────────────────────────────────────

    function copyMessage(text) {
        if (!text) return;
        navigator.clipboard?.writeText(text).catch(() => {});
        setActiveMessageMenu(null);
    }

    // ─────────────────────────────────────
    // CONVERSATION MANAGEMENT
    // ─────────────────────────────────────

    async function clearChat() {
        if (!selectedConversation) return;
        if (!window.confirm("Clear all chat history from your account? The other user will still see their messages.")) return;
        try {
            setError("");
            const { error: clearErr } = await supabase.rpc("clear_conversation_for_me", {
                _conversation_id: selectedConversation.id,
            });
            if (clearErr) throw clearErr;
            setMessages([]);
            setConversationMenuOpen(false);
            await loadConversations();
        } catch (err) {
            setError(err.message || "Could not clear chat history.");
        }
    }

    async function deleteConversation() {
        if (!selectedConversation || !user?.id) return;
        const conversationId = selectedConversation.id;
        if (!window.confirm("Remove this conversation from your Messages list?")) return;
        try {
            setError("");
            const { error: delErr } = await supabase.rpc("delete_conversation_for_me", {
                _conversation_id: conversationId,
            });
            if (delErr) throw delErr;
            setConversations((cur) => cur.filter((c) => c.id !== conversationId));
            setUnreadCounts((cur) => { const next = { ...cur }; delete next[conversationId]; return next; });
            setMessages([]);
            setSelectedConversation(null);
            setConversationMenuOpen(false);
            setAttachment(null);
            setAttachmentPreview(null);
            setMessageText("");
            setActiveMessageMenu(null);
            await loadConversations();
        } catch (err) {
            setError(err.message || "Could not remove this conversation.");
        }
    }

    // ─────────────────────────────────────
    // BLOCK / UNBLOCK
    // ─────────────────────────────────────

    async function toggleBlockUser() {
        if (!selectedConversation || blockLoading) return;
        const otherUserId = selectedConversation.otherUserId;
        if (!window.confirm(
            blockedByMe ? "Unblock this user?" : "Block this user? You will not be able to exchange messages."
        )) return;

        setBlockLoading(true);
        setError("");
        try {
            if (blockedByMe) {
                const { error: unblockErr } = await supabase
                    .from("blocks")
                    .delete()
                    .eq("blocker_id", user.id)
                    .eq("blocked_id", otherUserId);
                if (unblockErr) throw unblockErr;
            } else {
                const { error: blockErr } = await supabase
                    .from("blocks")
                    .insert({ blocker_id: user.id, blocked_id: otherUserId });
                if (blockErr) throw blockErr;
            }
            await loadBlockStatus(otherUserId);
        } catch (err) {
            setError(err.message || "Could not update block status.");
        } finally {
            setBlockLoading(false);
            setConversationMenuOpen(false);
        }
    }

    async function reportConversation() {
        if (!selectedConversation || !user?.id) return;
        const reason = window.prompt("Please describe why you are reporting this conversation:");
        if (!reason || !reason.trim()) return;
        try {
            setError("");
            const { error: repErr } = await supabase.from("reports").insert({
                reporter_id: user.id,
                item_type: "conversation",
                item_id: selectedConversation.id,
                reason: reason.trim().slice(0, 500),
            });
            if (repErr) throw repErr;
            setConversationMenuOpen(false);
            showNotification("Report submitted", "Thank you. Our moderation team will review this conversation.");
        } catch (err) {
            setError(err.message || "Could not submit report.");
        }
    }

    // ─────────────────────────────────────
    // FILTER / SEARCH CONVERSATIONS
    // ─────────────────────────────────────

    const getUnreadCount = (conv) => {
        const base = unreadCounts[conv.id] || 0;
        const manual = convPrefs.unread.includes(conv.id) ? 1 : 0;
        return Math.max(base, manual);
    };

    const filteredConversations = conversations
        .filter((c) => {
            const name = (c.otherProfile?.full_name || "").toLowerCase();
            const lastMsg = (c.last_message_body || "").toLowerCase();
            const keyword = convSearch.trim().toLowerCase();
            const matchSearch = !keyword || name.includes(keyword) || lastMsg.includes(keyword);
            const isArchived = convPrefs.archived.includes(c.id);

            if (convFilter === "archived") return matchSearch && isArchived;
            if (isArchived) return false;
            if (convFilter === "unread") return matchSearch && getUnreadCount(c) > 0;
            return matchSearch;
        })
        .sort((a, b) => {
            const aPinned = convPrefs.pinned.includes(a.id) ? 1 : 0;
            const bPinned = convPrefs.pinned.includes(b.id) ? 1 : 0;
            if (aPinned !== bPinned) return bPinned - aPinned;
            return new Date(b.last_message_at || 0).getTime() - new Date(a.last_message_at || 0).getTime();
        });

    // ─────────────────────────────────────
    // TOTAL UNREAD
    // ─────────────────────────────────────

    const totalUnread = conversations.reduce((t, c) => t + getUnreadCount(c), 0);

    // ─────────────────────────────────────
    // FIND REPLY ORIGINAL MESSAGE
    // ─────────────────────────────────────

    function findMessage(id) {
        return messages.find((m) => m.id === id);
    }

    function scrollToMessage(id) {
        const el = document.getElementById(`msg-${id}`);
        if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    // ─────────────────────────────────────
    // BUILD MESSAGE LIST WITH DATE SEPARATORS
    // ─────────────────────────────────────

    function buildMessageList() {
        const result = [];
        let lastDateStr = null;

        messages.forEach((msg, idx) => {
            const dateStr = formatDate(msg.created_at);
            if (dateStr !== lastDateStr) {
                result.push({ type: "separator", key: `sep-${idx}`, label: dateStr });
                lastDateStr = dateStr;
            }
            result.push({ type: "message", key: msg.id, msg });
        });
        return result;
    }

    // ─────────────────────────────────────
    // RENDER MESSAGE BUBBLE
    // ─────────────────────────────────────

    function renderMessage(message) {
        const mine = message.sender_id === user.id;
        const deleted = !!message.deleted_for_everyone_at;
        const editing = editingMessageId === message.id;
        const hasReply = message.reply_to_id;
        const replyMsg = hasReply ? findMessage(message.reply_to_id) : null;

        return (
            <div
                id={`msg-${message.id}`}
                key={message.id}
                className={`message-row ${mine ? "own-message" : ""}`}
            >
                {/* Avatar for received messages */}
                {!mine && (
                    <div
                        className="msg-sender-avatar profile-clickable"
                        onClick={() => openPublicProfile(selectedConversation?.otherUserId)}
                        title="View profile"
                    >
                        {selectedConversation?.avatarUrl
                            ? <img src={selectedConversation.avatarUrl} alt="" />
                            : <User size={14} />
                        }
                    </div>
                )}

                {mine && <div className="msg-sender-avatar-spacer" />}

                <div className="message-bubble">

                    {/* Reply preview */}
                    {hasReply && (
                        <div
                            className="reply-preview"
                            onClick={() => replyMsg && scrollToMessage(replyMsg.id)}
                        >
                            <div className="reply-preview-content">
                                <span className="reply-preview-sender">
                                    {replyMsg
                                        ? (replyMsg.sender_id === user.id ? "You" : selectedConversation?.otherProfile?.full_name || "Them")
                                        : "Message"}
                                </span>
                                <span className="reply-preview-text">
                                    {replyMsg?.body || (replyMsg?.image_path ? "📷 Image" : "Original message")}
                                </span>
                            </div>
                        </div>
                    )}

                    {editing ? (
                        <div className="message-edit-form">
                            <textarea
                                value={editText}
                                onChange={(e) => setEditText(e.target.value)}
                                maxLength={4000}
                                autoFocus
                            />
                            <div className="message-edit-actions">
                                <button type="button" onClick={() => saveEditedMessage(message.id)}>
                                    <Check size={14} /> Save
                                </button>
                                <button type="button" onClick={cancelEditing}>
                                    <X size={14} /> Cancel
                                </button>
                            </div>
                        </div>
                    ) : (
                        <>
                            {message.body && (
                                <p className={deleted ? "deleted-message-text" : ""}>
                                    {deleted ? message.body : renderTextWithLinks(message.body)}
                                </p>
                            )}

                            {message.signedImage && !deleted && (
                                <div className="message-image-wrapper">
                                    <img
                                        src={message.signedImage}
                                        alt="Message attachment"
                                        className="message-image"
                                        loading="lazy"
                                        onClick={() => {
                                            const allImgs = messages
                                                .filter((m) => m.signedImage && !m.deleted_for_everyone_at)
                                                .map((m) => ({
                                                    url: m.signedImage,
                                                    alt: "Chat attachment",
                                                    caption: m.body || "",
                                                }));
                                            const idx = allImgs.findIndex((i) => i.url === message.signedImage);
                                            setViewerImages(allImgs);
                                            setViewerIndex(idx >= 0 ? idx : 0);
                                        }}
                                    />
                                    {!String(message.id).startsWith("temp-") && (
                                        <a
                                            href={message.signedImage}
                                            download="attachment"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="icon-button"
                                            title="Open or download attachment"
                                            style={{ width: 26, height: 26, marginTop: 4 }}
                                            onClick={(e) => e.stopPropagation()}
                                        >
                                            <Download size={13} />
                                        </a>
                                    )}
                                </div>
                            )}

                            {/* Reactions */}
                            {message.reactions && Object.keys(message.reactions).length > 0 && (
                                <div className="message-reactions">
                                    {Object.entries(message.reactions).map(([emoji, count]) => (
                                        <span key={emoji} className="reaction-pill">
                                            {emoji} <span>{count}</span>
                                        </span>
                                    ))}
                                </div>
                            )}

                            {/* Action menu button */}
                            {!deleted && (
                                <div className="message-actions-wrapper">
                                    <button
                                        type="button"
                                        className="message-menu-button"
                                        aria-label="Message options"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setActiveMessageMenu(
                                                activeMessageMenu === message.id ? null : message.id
                                            );
                                        }}
                                    >
                                        <MoreVertical size={14} />
                                    </button>

                                    {activeMessageMenu === message.id && (
                                        <div className="message-action-menu">
                                            {/* Emoji reactions */}
                                            <div className="emoji-quick-row">
                                                {QUICK_EMOJIS.map((emoji) => (
                                                    <button
                                                        key={emoji}
                                                        type="button"
                                                        onClick={() => reactToMessage(message.id, emoji)}
                                                        title={`React with ${emoji}`}
                                                    >
                                                        {emoji}
                                                    </button>
                                                ))}
                                            </div>

                                            <button type="button" onClick={() => { setReplyingTo(message); setActiveMessageMenu(null); }}>
                                                <Reply size={14} /> Reply
                                            </button>

                                            {message.body && (
                                                <button type="button" onClick={() => copyMessage(message.body)}>
                                                    <Copy size={14} /> Copy text
                                                </button>
                                            )}

                                            {mine && message.body && (
                                                <button type="button" onClick={() => startEditing(message)}>
                                                    <Pencil size={14} /> Edit message
                                                </button>
                                            )}

                                            {mine && (
                                                <button type="button" className="danger" onClick={() => deleteForEveryone(message)}>
                                                    <X size={14} /> Delete for everyone
                                                </button>
                                            )}

                                            <button type="button" className="danger" onClick={() => deleteForMe(message)}>
                                                <Trash2 size={14} /> Delete for me
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}
                        </>
                    )}

                    {/* Status */}
                    <div className="message-status">
                        <span className="message-time">{formatTime(message.created_at)}</span>

                        {message.edited_at && !deleted && (
                            <span className="message-edited-label">Edited</span>
                        )}

                        {mine && (
                            message.status === "sending" ? (
                                <span className="sending-status">Sending…</span>
                            ) : message.status === "failed" ? (
                                <span className="failed-status">
                                    Failed
                                    <button
                                        type="button"
                                        className="retry-msg-btn"
                                        onClick={() => retryMessage(message)}
                                    >
                                        <RotateCcw size={10} style={{ display: "inline", marginRight: 2 }} />
                                        Retry
                                    </button>
                                </span>
                            ) : message.read_at ? (
                                <span className="seen-status"><CheckCheck size={12} /> Read</span>
                            ) : (
                                <span className="sent-status">Sent</span>
                            )
                        )}
                    </div>
                </div>
            </div>
        );
    }

    // ─────────────────────────────────────
    // RESOLVE MARKETPLACE LISTING CONTEXT
    // Keeps Products, Worker Services, Daily Work, and Org Jobs separate
    // ─────────────────────────────────────

    useEffect(() => {
        if (!selectedConversation) {
            setListingContext(null);
            return;
        }

        const paramType = searchParams.get("listingType");
        const paramTitle = searchParams.get("listingTitle");
        const paramId = searchParams.get("listingId") || searchParams.get("productId");

        const rawType = selectedConversation.listing_type || paramType;
        const rawId = selectedConversation.listing_id || paramId;

        if (!rawType && !paramTitle) {
            setListingContext(null);
            return;
        }

        if (paramTitle && !rawId) {
            setListingContext({
                type: rawType || "product",
                title: decodeURIComponent(paramTitle),
                route: null,
            });
            return;
        }

        let active = true;
        async function fetchListing() {
            try {
                if (rawType === "product" && rawId) {
                    const { data } = await supabase
                        .from("products")
                        .select("id, title, price, currency, is_available")
                        .eq("id", rawId)
                        .maybeSingle();
                    if (active && data) {
                        setListingContext({
                            type: "product",
                            title: data.title,
                            subtitle: data.price ? `${Number(data.price).toLocaleString()} ${data.currency || "ETB"}` : "",
                            route: `/products/${data.id}`,
                        });
                        return;
                    }
                } else if ((rawType === "worker_service" || rawType === "worker") && rawId) {
                    const { data } = await supabase
                        .from("worker_services")
                        .select("id, title, price, city, region")
                        .eq("id", rawId)
                        .maybeSingle();
                    if (active && data) {
                        setListingContext({
                            type: "worker_service",
                            title: data.title,
                            subtitle: [data.city, data.region].filter(Boolean).join(", "),
                            route: `/workers/${data.id}`,
                        });
                        return;
                    }
                } else if (rawType === "daily_job" && rawId) {
                    const { data } = await supabase
                        .from("daily_jobs")
                        .select("id, title, city, region, pay_amount")
                        .eq("id", rawId)
                        .maybeSingle();
                    if (active && data) {
                        setListingContext({
                            type: "daily_job",
                            title: data.title,
                            subtitle: [data.city, data.region].filter(Boolean).join(", "),
                            route: `/jobs/${data.id}`,
                        });
                        return;
                    }
                } else if ((rawType === "organization_job" || rawType === "org_job") && rawId) {
                    const { data } = await supabase
                        .from("job_posts")
                        .select("id, title, organization_name, city, region")
                        .eq("id", rawId)
                        .maybeSingle();
                    if (active && data) {
                        setListingContext({
                            type: "organization_job",
                            title: data.title,
                            subtitle: data.organization_name || "",
                            route: `/job-opportunities/${data.id}`,
                        });
                        return;
                    }
                }

                if (active && paramTitle) {
                    setListingContext({
                        type: rawType || "product",
                        title: decodeURIComponent(paramTitle),
                        route: null,
                    });
                }
            } catch {
                // Keep graceful fallback
            }
        }
        fetchListing();
        return () => { active = false; };
    }, [selectedConversation?.id, selectedConversation?.listing_type, selectedConversation?.listing_id, searchParams]);

    // ─────────────────────────────────────
    // RENDER LISTING CONTEXT CHIP
    // ─────────────────────────────────────

    function renderListingChip() {
        if (!listingContext?.title) return null;

        const IconComponent = LISTING_ICONS[listingContext.type] || Package;
        const labels = {
            product: "PRODUCT",
            worker: "SERVICE",
            worker_service: "SERVICE",
            daily_job: "DAILY WORK",
            org_job: "ORG JOB",
            organization_job: "ORG JOB",
        };

        return (
            <div
                className="chat-listing-chip"
                title={`About: ${listingContext.title}`}
                onClick={() => listingContext.route && navigate(listingContext.route)}
            >
                <IconComponent size={16} style={{ flexShrink: 0, color: "#087f5b" }} />
                <div className="chat-listing-info">
                    <span>{labels[listingContext.type] || "LISTING"}</span>
                    <strong>{listingContext.title.slice(0, 28)}</strong>
                </div>
                {listingContext.route && <ExternalLink size={12} style={{ color: "#087f5b", flexShrink: 0 }} />}
            </div>
        );
    }

    // ─────────────────────────────────────
    // PAGE RENDER
    // ─────────────────────────────────────

    return (
        <div className="page-container messages-page" onClick={() => {
            if (activeMessageMenu) setActiveMessageMenu(null);
            if (conversationMenuOpen) setConversationMenuOpen(false);
        }}>

            {/* PAGE HEADING */}
            <section className="page-heading">
                <span className="section-eyebrow">COMMUNICATION</span>
                <h1>
                    Messages
                    {totalUnread > 0 && (
                        <span className="messages-total-badge">{totalUnread}</span>
                    )}
                </h1>
                <p>Communicate with customers, sellers, and workers.</p>
            </section>

            {/* NOTIFICATION TOAST */}
            {notification && (
                <div className="new-message-notification">
                    <div className="notification-icon"><Bell size={20} /></div>
                    <div className="notification-content">
                        <strong>New message from {notification.name}</strong>
                        <p>{notification.body}</p>
                        <span>{notification.time}</span>
                    </div>
                    <button type="button" onClick={closeNotification} aria-label="Close" className="notification-close">
                        <X size={16} />
                    </button>
                </div>
            )}

            {error && <div className="error-message">{error}</div>}

            <div className="messages-layout">

                {/* ═══════════════════════════════
                    CONVERSATION SIDEBAR
                ═══════════════════════════════ */}

                <aside className={`conversation-sidebar ${selectedConversation ? "mobile-hidden" : ""}`}>

                    {/* Heading */}
                    <div className="conversation-heading">
                        <h2>
                            Conversations
                            {totalUnread > 0 && <span className="unread-total">{totalUnread}</span>}
                        </h2>
                        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
                            <button
                                type="button"
                                className="icon-button"
                                onClick={toggleSound}
                                title={soundEnabled ? "Mute message sounds" : "Enable message sounds"}
                                aria-label={soundEnabled ? "Mute message sounds" : "Enable message sounds"}
                            >
                                {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                            </button>
                            <button
                                type="button"
                                className="icon-button"
                                onClick={loadConversations}
                                aria-label="Refresh conversations"
                            >
                                <RefreshCw size={16} />
                            </button>
                        </div>
                    </div>

                    {/* Search */}
                    <div className="conversation-search">
                        <div className="conversation-search-inner">
                            <Search size={14} />
                            <input
                                type="text"
                                placeholder="Search conversations..."
                                value={convSearch}
                                onChange={(e) => setConvSearch(e.target.value)}
                                aria-label="Search conversations"
                            />
                            {convSearch && (
                                <button
                                    type="button"
                                    onClick={() => setConvSearch("")}
                                    style={{ border: "none", background: "none", cursor: "pointer", color: "#64716b", display: "flex" }}
                                    aria-label="Clear search"
                                >
                                    <X size={13} />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Filter tabs */}
                    <div className="conversation-filters">
                        <button
                            type="button"
                            className={`conv-filter-btn ${convFilter === "all" ? "active" : ""}`}
                            onClick={() => setConvFilter("all")}
                        >
                            All
                        </button>
                        <button
                            type="button"
                            className={`conv-filter-btn ${convFilter === "unread" ? "active" : ""}`}
                            onClick={() => setConvFilter("unread")}
                        >
                            Unread {totalUnread > 0 && `(${totalUnread})`}
                        </button>
                        <button
                            type="button"
                            className={`conv-filter-btn ${convFilter === "archived" ? "active" : ""}`}
                            onClick={() => setConvFilter("archived")}
                        >
                            Archived {convPrefs.archived.length > 0 && `(${convPrefs.archived.length})`}
                        </button>
                    </div>

                    {/* List */}
                    {loading ? (
                        <div className="conversation-list">
                            {[1, 2, 3].map((n) => (
                                <div key={n} className="conv-skeleton">
                                    <div className="skel-avatar" />
                                    <div className="skel-lines">
                                        <div className="skel-line short" />
                                        <div className="skel-line long" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    ) : filteredConversations.length === 0 ? (
                        <div className="empty-state compact-empty">
                            <MessageCircle size={34} />
                            <h3>{convSearch ? "No matches" : "No conversations"}</h3>
                            <p>
                                {convSearch
                                    ? "Try a different search term."
                                    : "Start a conversation from a product, job, or worker page."}
                            </p>
                        </div>
                    ) : (
                        <div className="conversation-list">
                            {filteredConversations.map((conv) => {
                                const unread = getUnreadCount(conv);
                                const typing = isUserTyping(conv.otherUserId);
                                const online = isUserOnline(conv.otherUserId);
                                const isPinned = convPrefs.pinned.includes(conv.id);
                                const isMuted = convPrefs.muted.includes(conv.id);

                                return (
                                    <button
                                        type="button"
                                        key={conv.id}
                                        className={`conversation-item ${selectedConversation?.id === conv.id ? "active" : ""}`}
                                        onClick={() => openConversation(conv)}
                                    >
                                        {/* Avatar */}
                                        <div
                                            className="conversation-avatar profile-clickable"
                                            role="button"
                                            tabIndex={0}
                                            title="View public profile"
                                            onClick={(e) => { e.stopPropagation(); openPublicProfile(conv.otherUserId); }}
                                            onKeyDown={(e) => { if (e.key === "Enter") { e.stopPropagation(); openPublicProfile(conv.otherUserId); } }}
                                        >
                                            {conv.avatarUrl ? <img src={conv.avatarUrl} alt="" /> : <User size={18} />}
                                            {online && <span className="online-dot" />}
                                        </div>

                                        {/* Info */}
                                        <div className="conversation-user-info">
                                            <div className="conv-user-row">
                                                <span className="conv-user-name"
                                                    onClick={(e) => { e.stopPropagation(); openPublicProfile(conv.otherUserId); }}
                                                >
                                                    {conv.otherProfile?.full_name || "Marketplace member"}
                                                </span>
                                                <span className="conv-badges">
                                                    {isPinned && <Pin size={11} title="Pinned" />}
                                                    {isMuted && <BellOff size={11} title="Muted" />}
                                                    <span className="conv-time">
                                                        {formatRelativeTime(conv.last_message_at)}
                                                    </span>
                                                </span>
                                            </div>
                                            <div className="conv-preview-row">
                                                {typing ? (
                                                    <span className="conv-typing-text">typing…</span>
                                                ) : (
                                                    <span className={`conv-last-msg ${unread > 0 ? "unread-preview" : ""}`}>
                                                        {conv.last_message_body
                                                            ? conv.last_message_body.slice(0, 45)
                                                            : online ? "Online" : "Tap to chat"}
                                                    </span>
                                                )}
                                                {unread > 0 && (
                                                    <span className="unread-message-badge">
                                                        {unread > 99 ? "99+" : unread}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </aside>

                {/* ═══════════════════════════════
                    CHAT PANEL
                ═══════════════════════════════ */}

                <main className={`chat-panel ${!selectedConversation ? "mobile-hidden" : ""}`}>

                    {selectedConversation ? (
                        <>
                            {/* CHAT HEADER */}
                            <div className="chat-header">
                                <button
                                    type="button"
                                    className="icon-button back-chat-button"
                                    onClick={() => setSelectedConversation(null)}
                                    aria-label="Back to conversations"
                                >
                                    <ArrowLeft size={18} />
                                </button>

                                {/* Avatar */}
                                <div
                                    className="conversation-avatar profile-clickable"
                                    role="button"
                                    tabIndex={0}
                                    title="View public profile"
                                    onClick={() => openPublicProfile(selectedConversation.otherUserId)}
                                    onKeyDown={(e) => { if (e.key === "Enter") openPublicProfile(selectedConversation.otherUserId); }}
                                >
                                    {selectedConversation.avatarUrl
                                        ? <img src={selectedConversation.avatarUrl} alt="" />
                                        : <User size={18} />
                                    }
                                    {isUserOnline(selectedConversation.otherUserId) && <span className="online-dot" />}
                                </div>

                                {/* Name + status */}
                                <div className="chat-user-details">
                                    <strong onClick={() => openPublicProfile(selectedConversation.otherUserId)}>
                                        {selectedConversation.otherProfile?.full_name || "Marketplace member"}
                                    </strong>

                                    {selectedUserTyping ? (
                                        <div className="header-typing-indicator">
                                            <div className="typing-dots">
                                                <span /><span /><span />
                                            </div>
                                            typing…
                                        </div>
                                    ) : (
                                        <span className={isUserOnline(selectedConversation.otherUserId) ? "online-text" : "offline-text"}>
                                            {isUserOnline(selectedConversation.otherUserId) ? "Online" : "Offline"}
                                        </span>
                                    )}
                                </div>

                                {/* Listing context chip */}
                                {renderListingChip()}

                                {/* Conversation menu */}
                                <div className="conversation-menu-wrapper" onClick={(e) => e.stopPropagation()}>
                                    <button
                                        type="button"
                                        className="icon-button"
                                        onClick={() => setConversationMenuOpen(!conversationMenuOpen)}
                                        aria-label="Conversation options"
                                    >
                                        <MoreVertical size={18} />
                                    </button>

                                    {conversationMenuOpen && (
                                        <div className="conversation-action-menu">
                                            <button type="button" onClick={() => {
                                                updateConvPref("pinned", selectedConversation.id);
                                                setConversationMenuOpen(false);
                                            }}>
                                                {convPrefs.pinned.includes(selectedConversation.id)
                                                    ? <><PinOff size={15} /> Unpin conversation</>
                                                    : <><Pin size={15} /> Pin conversation</>}
                                            </button>
                                            <button type="button" onClick={() => {
                                                updateConvPref("muted", selectedConversation.id);
                                                setConversationMenuOpen(false);
                                            }}>
                                                {convPrefs.muted.includes(selectedConversation.id)
                                                    ? <><Bell size={15} /> Unmute notifications</>
                                                    : <><BellOff size={15} /> Mute notifications</>}
                                            </button>
                                            <button type="button" onClick={() => {
                                                updateConvPref("archived", selectedConversation.id);
                                                setConversationMenuOpen(false);
                                            }}>
                                                <Archive size={15} />
                                                {convPrefs.archived.includes(selectedConversation.id)
                                                    ? "Unarchive conversation"
                                                    : "Archive conversation"}
                                            </button>
                                            <button type="button" onClick={() => {
                                                updateConvPref("unread", selectedConversation.id);
                                                setConversationMenuOpen(false);
                                                setSelectedConversation(null);
                                            }}>
                                                <MessageCircle size={15} /> Mark as unread
                                            </button>
                                            <div className="menu-divider" />
                                            <button type="button" onClick={clearChat}>
                                                <Trash2 size={15} /> Clear chat history
                                            </button>
                                            <button type="button" onClick={deleteConversation}>
                                                <Trash2 size={15} /> Remove conversation
                                            </button>
                                            <div className="menu-divider" />
                                            <button
                                                type="button"
                                                onClick={toggleBlockUser}
                                                disabled={blockLoading || blockedByOther}
                                                className={blockedByMe ? "" : "danger"}
                                            >
                                                <Ban size={15} />
                                                {blockLoading ? "Please wait…"
                                                    : blockedByMe ? "Unblock user"
                                                    : blockedByOther ? "User has blocked you"
                                                    : "Block user"}
                                            </button>
                                            <button type="button" className="danger" onClick={reportConversation}>
                                                <Flag size={15} /> Report conversation
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* BLOCK NOTICE */}
                            {(blockedByMe || blockedByOther) && (
                                <div className="block-notice">
                                    <ShieldCheck size={17} />
                                    <span>
                                        {blockedByMe
                                            ? "You blocked this user. Unblock them to send messages."
                                            : "This user has blocked you. You cannot send messages."}
                                    </span>
                                </div>
                            )}

                            {/* CHAT MESSAGES + SCROLL BTN */}
                            <div className="chat-panel-inner">
                                <div
                                    className="chat-messages"
                                    ref={chatMessagesRef}
                                    onScroll={handleMessagesScroll}
                                >
                                    {hasMoreMessages && (
                                        <button
                                            type="button"
                                            className="load-older-btn"
                                            onClick={loadOlderMessages}
                                            disabled={loadingOlder}
                                        >
                                            {loadingOlder ? "Loading older…" : "Load older messages"}
                                        </button>
                                    )}
                                    {messages.length === 0 ? (
                                        <div className="empty-state compact-empty">
                                            <MessageCircle size={34} />
                                            <h3>Start the conversation</h3>
                                            <p>Send your first message below.</p>
                                        </div>
                                    ) : (
                                        buildMessageList().map((item) => {
                                            if (item.type === "separator") {
                                                return (
                                                    <div key={item.key} className="date-separator">
                                                        <span>{item.label}</span>
                                                    </div>
                                                );
                                            }
                                            return renderMessage(item.msg);
                                        })
                                    )}

                                    {/* Typing bubble */}
                                    {selectedUserTyping && (
                                        <div className="message-row">
                                            <div className="msg-sender-avatar">
                                                {selectedConversation.avatarUrl
                                                    ? <img src={selectedConversation.avatarUrl} alt="" />
                                                    : <User size={14} />
                                                }
                                            </div>
                                            <div className="message-bubble">
                                                <div className="typing-dots">
                                                    <span /><span /><span />
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    <div ref={bottomRef} />
                                </div>

                                {/* Scroll to bottom button */}
                                {showScrollBtn && (
                                    <button
                                        type="button"
                                        className="scroll-to-bottom"
                                        onClick={() => scrollToBottom("smooth")}
                                        aria-label="Scroll to latest message"
                                    >
                                        <ChevronDown size={18} />
                                    </button>
                                )}
                            </div>

                            {/* REPLY BAR */}
                            {replyingTo && (
                                <div className="reply-bar">
                                    <div className="reply-bar-content">
                                        <div className="reply-bar-label">
                                            <Reply size={11} style={{ display: "inline", marginRight: 4 }} />
                                            Replying to {replyingTo.sender_id === user.id ? "yourself" : selectedConversation.otherProfile?.full_name}
                                        </div>
                                        <div className="reply-bar-preview">
                                            {replyingTo.body || "📷 Image"}
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        className="reply-bar-close"
                                        onClick={() => setReplyingTo(null)}
                                        aria-label="Cancel reply"
                                    >
                                        <X size={13} />
                                    </button>
                                </div>
                            )}

                            {/* MESSAGE INPUT */}
                            <form className="chat-input-area" onSubmit={sendMessage}>
                                {/* Attachment preview */}
                                {attachmentPreview && (
                                    <img
                                        src={attachmentPreview}
                                        alt="Attachment preview"
                                        className="attachment-preview-img"
                                    />
                                )}

                                {attachment && (
                                    <div className="attachment-chip">
                                        <span>{attachment.name}</span>
                                        <button
                                            type="button"
                                            onClick={() => { setAttachment(null); setAttachmentPreview(null); }}
                                            aria-label="Remove attachment"
                                        >×</button>
                                    </div>
                                )}

                                <div className="chat-input-row">
                                    {/* Attachment button */}
                                    <label className="icon-button attachment-button" title="Attach image">
                                        <ImagePlus size={19} />
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            accept="image/jpeg,image/png,image/webp"
                                            hidden
                                            onChange={selectAttachment}
                                            disabled={blockedByMe || blockedByOther}
                                        />
                                    </label>

                                    {/* Text input */}
                                    <input
                                        type="text"
                                        value={messageText}
                                        onChange={handleInputChange}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" && !e.shiftKey) {
                                                e.preventDefault();
                                                if (messageText.trim() || attachment) {
                                                    sendMessage(e);
                                                }
                                            }
                                        }}
                                        placeholder={
                                            blockedByMe || blockedByOther
                                                ? "Messaging unavailable"
                                                : replyingTo
                                                    ? "Write your reply…"
                                                    : "Write a message…"
                                        }
                                        maxLength={4000}
                                        disabled={blockedByMe || blockedByOther}
                                        autoComplete="off"
                                    />

                                    {/* Send button */}
                                    <button
                                        type="submit"
                                        className="send-message-button"
                                        disabled={
                                            sending ||
                                            blockedByMe ||
                                            blockedByOther ||
                                            (!messageText.trim() && !attachment)
                                        }
                                        aria-label="Send message"
                                        title="Send message"
                                    >
                                        <Send size={16} />
                                        <span>{sending ? "Sending…" : "Send"}</span>
                                    </button>
                                </div>
                            </form>
                        </>
                    ) : (
                        <div className="chat-placeholder">
                            <MessageCircle size={52} />
                            <h2>Your messages</h2>
                            <p>Select a conversation to start chatting.</p>
                        </div>
                    )}
                </main>

            </div>

            {viewerImages.length > 0 && (
                <ImageViewer
                    images={viewerImages}
                    startIndex={viewerIndex}
                    onClose={() => setViewerImages([])}
                />
            )}
        </div>
    );
}
