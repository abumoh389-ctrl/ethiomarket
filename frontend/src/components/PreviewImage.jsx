import { useState } from "react";

// ============================================================================
// PREVIEW IMAGE
// Shows a real image when available; otherwise shows a temporary
// placeholder image with a visible "PREVIEW" badge.
// ============================================================================

import { previewImage } from "../lib/previewPlaceholders";

export default function PreviewImage({
    src,
    alt = "preview",
    className = "",
    maxWidth = "100%",
    height,
    label,
    isPlaceholder = false,
}) {
    const [failed, setFailed] = useState(false);

    const showReal = Boolean(src && !failed);

    // If the real URL fails to load, fall back to the placeholder.
    if (src && !showReal) {
        // Attempt fallback to placeholder after load failure
    }

    const resolvedSrc = showReal ? src : previewImage({
        category: "product",
        width: 400,
        height: 300,
        label: label || "Preview Image",
    });

    return (
        <div className={`preview-image-wrapper ${className}`} style={{ maxWidth }}>
            <img
                src={resolvedSrc}
                alt={alt}
                className={`preview-image ${isPlaceholder ? "preview-image-placeholder" : ""}`}
                onError={(event) => {
                    if (src) {
                        setFailed(true);
                    }
                }}
            />
            {isPlaceholder && (
                <span className="preview-image-badge">PREVIEW</span>
            )}
        </div>
    );
}
