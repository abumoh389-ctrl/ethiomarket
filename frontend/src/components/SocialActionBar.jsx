import { useState } from "react";
import { Heart, Eye, Share2 } from "lucide-react";
import useLike from "../hooks/useLike";
import "./SocialActionBar.css";

/**
 * Engagement bar for feed and card surfaces.
 *
 * When `itemType` and `itemId` are supplied the bar is wired to real
 * engagement data through `useLike` (counts and the caller's like state come
 * from the `likes` table). Legacy callers that only pass initial counts keep
 * the previous local-state behaviour until they are migrated.
 *
 * Validating: Requirements 13.1, 13.2
 */
export default function SocialActionBar({
    itemType,
    itemId,
    initialLikes = 0,
    initialViews = 0,
    compact = false,
}) {
    const wired = Boolean(itemType && itemId);

    const { liked, likes, toggle } = useLike(
        wired ? itemType : undefined,
        wired ? itemId : undefined
    );

    const [localLiked, setLocalLiked] = useState(false);
    const [localLikes, setLocalLikes] = useState(initialLikes);
    const [shared, setShared] = useState(false);

    const isLiked = wired ? liked : localLiked;
    const likeCount = wired ? likes : localLikes;

    function toggleLike() {
        if (wired) {
            toggle();
            return;
        }

        setLocalLiked((current) => {
            setLocalLikes((count) => count + (current ? -1 : 1));
            return !current;
        });
    }

    async function share() {
        const url = window.location.href;
        if (navigator.share) {
            await navigator.share({ title: document.title, url }).catch(() => {});
        } else if (navigator.clipboard) {
            await navigator.clipboard.writeText(url);
        }
        setShared(true);
        window.setTimeout(() => setShared(false), 1800);
    }

    return (
        <div className={`social-action-bar ${compact ? "compact" : ""}`}>
            <button
                type="button"
                className={isLiked ? "active" : ""}
                onClick={toggleLike}
                aria-pressed={isLiked}
            >
                <Heart size={16} fill={isLiked ? "currentColor" : "none"} />
                <span>{likeCount}</span>
            </button>
            <span className="social-view-count">
                <Eye size={16} />
                <span>{Number(initialViews || 0).toLocaleString()}</span>
            </span>
            <button type="button" onClick={share}>
                <Share2 size={16} />
                <span>{shared ? "Copied" : "Share"}</span>
            </button>
        </div>
    );
}
