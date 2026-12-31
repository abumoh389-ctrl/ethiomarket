import { Flag } from "lucide-react";

// ============================================================================
// PREVIEW BANNER
// Indicates the user is viewing a temporary preview route.
// ============================================================================

export default function PreviewBanner({ message = "Preview mode: this route is temporary and does not modify your data." }) {
    return (
        <div className="preview-banner" role="status" aria-label="Preview mode">
            <Flag size={14} />
            <span>{message}</span>
        </div>
    );
}
