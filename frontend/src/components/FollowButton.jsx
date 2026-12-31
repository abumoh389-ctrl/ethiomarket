import { useState } from "react";
import { UserPlus, UserMinus } from "lucide-react";
import useAuth from "../hooks/useAuth";
import useFollow from "../hooks/useFollow";
import AuthGateDialog from "./AuthGateDialog";
import "./FollowButton.css";

/**
 * FollowButton
 *
 * Real follow state and follower count through `useFollow(followedId)`.
 * Guest or rejected write attempts open `AuthGateDialog` instead of failing
 * silently. Hidden when the target is the current user.
 *
 * Requirements: 9.1, 9.4, 4.1, 4.3
 */
export default function FollowButton({
    followedId,
    compact = false,
    onChange,
}) {
    const { user, isGuest } = useAuth();
    const { following, followersCount, toggle, loading } = useFollow(followedId);
    const [gateOpen, setGateOpen] = useState(false);

    const isSelf = Boolean(followedId && user?.id && user.id === followedId);

    async function handleToggle() {
        if (!user || isGuest) {
            setGateOpen(true);
            return;
        }

        if (!followedId || isSelf || loading) return;

        const willFollow = !following;
        const succeeded = await toggle();

        if (!succeeded) {
            // Anonymous or rejected write: route to the auth gate rather
            // than leaving the click as a silent failure.
            setGateOpen(true);
            return;
        }

        onChange?.(willFollow);
    }

    if (!followedId || isSelf) return null;

    return (
        <>
            <button
                type="button"
                className={`follow-button ${following ? "following" : ""} ${compact ? "compact" : ""}`}
                onClick={handleToggle}
                disabled={loading}
                aria-pressed={following}
                aria-label={
                    following
                        ? "Unfollow this profile"
                        : "Follow this profile"
                }
            >
                {following ? <UserMinus size={16} /> : <UserPlus size={16} />}
                <span className="follow-button-label">
                    {following ? "Following" : "Follow"}
                </span>
                {compact && (
                    <span className="follow-button-count">
                        {followersCount.toLocaleString()}
                    </span>
                )}
            </button>
            <AuthGateDialog
                open={gateOpen}
                onClose={() => setGateOpen(false)}
                reason="Sign in to follow this profile"
                intendedAction={{
                    type: "follow",
                    followedId,
                }}
            />
        </>
    );
}
