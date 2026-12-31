// ============================================================================
// PREVIEW PLACEHOLDER IMAGE GENERATOR
// Temporary preview-only placeholders. Never saved to Supabase.
// Used when a real image path is missing or returns a broken URL.
// ============================================================================

const BASE = "https://placehold.co";

/**
 * Generate a placeholder image URL for preview purposes.
 * @param {string} category - product | profile | worker | job | poster | portfolio
 * @param {number} width
 * @param {number} height
 * @param {string} label - human-readable label shown on the placeholder
 * @returns {string} placeholder image URL
 */
export function previewImage({ category = "product", width = 400, height = 400, label = "Preview Image" }) {
    const colors = {
        product:   "087F5B/FFFFFF",
        profile:   "066347/FFFFFF",
        worker:    "066347/FFFFFF",
        job:       "64716B/FFFFFF",
        poster:    "18221E/FFFFFF",
        portfolio: "087F5B/FFFFFF",
    };
    const [bg, fg] = (colors[category] || colors.product).split("/");
    const encodedLabel = encodeURIComponent(label);
    return `${BASE}/${width}x${height}/${bg}/${fg}?text=${encodedLabel}&font=roboto`;
}

/**
 * Returns a real signed image URL if available, otherwise a preview placeholder.
 * Designed to wrap getSignedImage results so the UI never shows a broken image.
 * @param {string|null|undefined} realUrl - signed URL from Supabase (may be null)
 * @param {Object} opts - placeholder options
 * @returns {string} real URL or placeholder URL
 */
export function resolveImage(realUrl, opts = {}) {
    if (realUrl && String(realUrl).trim() !== "") {
        return realUrl;
    }
    return previewImage(opts);
}
