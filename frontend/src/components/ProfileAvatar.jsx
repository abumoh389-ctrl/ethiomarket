import { useMemo } from "react";

import { getPublicImageUrl } from "../services/supabase";
import "./ProfileAvatar.css";

/**
 * Avatar bubble with a public storage image and an initials fallback.
 *
 * `avatarPath` may be a full URL (used as-is) or a storage path inside the
 * public "avatars" bucket. When the image cannot be resolved or fails to
 * load, the initials remain visible underneath.
 *
 * Validating: Requirements 9.4, 10.2 (real poster identity, no invented data)
 */
export default function ProfileAvatar({ name, avatarPath, className = "" }) {
    const initial = useMemo(
        () =>
            String(name || "M")
                .trim()
                .charAt(0)
                .toUpperCase() || "M",
        [name]
    );

    const url = useMemo(() => {
        if (!avatarPath) return null;

        if (
            avatarPath.startsWith("https://") ||
            avatarPath.startsWith("http://")
        ) {
            return avatarPath;
        }

        return getPublicImageUrl("avatars", avatarPath);
    }, [avatarPath]);

    return (
        <div className={`profile-avatar ${className}`.trim()} aria-hidden="true">
            <span>{initial}</span>
            {url && (
                <img
                    src={url}
                    alt=""
                    loading="lazy"
                    onError={(event) => {
                        event.currentTarget.style.display = "none";
                    }}
                />
            )}
        </div>
    );
}
