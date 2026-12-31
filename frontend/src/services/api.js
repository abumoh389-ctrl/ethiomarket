
import { supabase } from "./supabase";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

/**
 * General API request function.
 * Automatically gets the logged-in user's Supabase access token.
 */
export async function apiRequest(endpoint, options = {}) {
    const {
        data: { session },
        error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError) {
        throw new Error(sessionError.message);
    }

    if (!session?.access_token) {
        throw new Error("Please log in first.");
    }

    const headers = {
        Authorization: `Bearer ${session.access_token}`,
        ...options.headers,
    };

    // Do not set Content-Type for FormData.
    if (!(options.body instanceof FormData)) {
        headers["Content-Type"] = "application/json";
    }

    const response = await fetch(`${API_URL}${endpoint}`, {
        ...options,
        headers,
    });

    // Handle empty responses safely.
    const contentType = response.headers.get("content-type") || "";

    const result = contentType.includes("application/json")
        ? await response.json()
        : await response.text();

    if (!response.ok) {
        throw new Error(
            typeof result === "object"
                ? result.message || "Request failed."
                : result || "Request failed."
        );
    }

    return result;
}

/**
 * GET request.
 */
export function apiGet(endpoint) {
    return apiRequest(endpoint, {
        method: "GET",
    });
}

/**
 * POST request.
 */
export function apiPost(endpoint, body) {
    return apiRequest(endpoint, {
        method: "POST",
        body: JSON.stringify(body),
    });
}

/**
 * PATCH request.
 */
export function apiPatch(endpoint, body) {
    return apiRequest(endpoint, {
        method: "PATCH",
        body: JSON.stringify(body),
    });
}

/**
 * DELETE request.
 */
export function apiDelete(endpoint) {
    return apiRequest(endpoint, {
        method: "DELETE",
    });
}

/**
 * Upload FormData.
 */
export function apiUpload(endpoint, formData) {
    return apiRequest(endpoint, {
        method: "POST",
        body: formData,
    });
}

/**
 * Anonymous-safe GET request.
 *
 * PhotoScroll public reads (feeds, hashtag listings, username checks,
 * comment listings) must succeed for signed-out visitors, so unlike
 * `apiRequest` this helper never throws for a missing session. When a
 * Supabase session exists its access token is attached so authenticated
 * feed types (following, saved) work through the same call.
 */
export async function apiGetPublic(endpoint) {
    const { data, error: sessionError } = await supabase.auth.getSession();

    if (sessionError) {
        throw new Error(sessionError.message);
    }

    const session = data?.session;

    const headers = {};

    if (session?.access_token) {
        headers.Authorization = `Bearer ${session.access_token}`;
    }

    const response = await fetch(`${API_URL}${endpoint}`, {
        method: "GET",
        headers,
    });

    const contentType = response.headers.get("content-type") || "";

    const result = contentType.includes("application/json")
        ? await response.json()
        : await response.text();

    if (!response.ok) {
        throw new Error(
            typeof result === "object"
                ? result.message || "Request failed."
                : result || "Request failed."
        );
    }

    return result;
}
