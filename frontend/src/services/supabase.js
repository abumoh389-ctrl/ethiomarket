
import { createClient } from "@supabase/supabase-js";

// ==========================================
// SUPABASE CONFIGURATION
// ==========================================

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;

const SUPABASE_KEY =
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error(
        "Missing Supabase environment variables. Check frontend/.env."
    );
}

// ==========================================
// CONSTANTS
// ==========================================

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
];

// ==========================================
// SUPABASE CLIENT
// ==========================================

export const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
        },

        realtime: {
            params: {
                eventsPerSecond: 10,
            },
        },

        global: {
            headers: {
                "X-Client-Info": "ethiomarket-web",
            },
        },
    }
);

// ==========================================
// IMAGE VALIDATION
// ==========================================

function validateImage(file) {
    if (!file) {
        throw new Error("Please select an image.");
    }

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        throw new Error(
            "Only JPG, PNG and WebP images are allowed."
        );
    }

    if (file.size > MAX_IMAGE_SIZE) {
        throw new Error(
            "Image size must not exceed 5 MB."
        );
    }
}

// ==========================================
// SAFE FILE EXTENSION
// ==========================================

function getFileExtension(file) {
    const extension = file.name
        ?.split(".")
        .pop()
        ?.toLowerCase();

    const allowedExtensions = {
        "image/jpeg": ["jpg", "jpeg"],
        "image/png": ["png"],
        "image/webp": ["webp"],
    };

    const validExtensions =
        allowedExtensions[file.type] || [];

    if (validExtensions.includes(extension)) {
        return extension;
    }

    const fallback = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
    };

    return fallback[file.type] || "jpg";
}

// ==========================================
// GET AUTHENTICATED USER
// ==========================================

async function getAuthenticatedUser() {
    const {
        data: { user },
        error,
    } = await supabase.auth.getUser();

    if (error || !user) {
        throw new Error(
            "Please sign in before uploading."
        );
    }

    return user;
}

// ==========================================
// SIGNED IMAGE URL
// Supports public URLs and private storage paths
// ==========================================

export async function getSignedImage(bucket, path) {
    if (!path) return null;

    // Existing HTTP URLs can be used directly.
    if (
        path.startsWith("https://") ||
        path.startsWith("http://")
    ) {
        return path;
    }

    const publicBuckets = new Set([
        "product-images",
        "worker-portfolio",
    ]);

    if (publicBuckets.has(bucket)) {
        const { data } = supabase.storage
            .from(bucket)
            .getPublicUrl(path);

        if (data?.publicUrl) {
            return data.publicUrl;
        }
    }

    const { data, error } = await supabase.storage
        .from(bucket)
        .createSignedUrl(path, 3600);

    if (error) {
        console.error(
            "Image URL error:",
            error.message
        );

        return null;
    }

    return data?.signedUrl || null;
}

// ==========================================
// UPLOAD PRIVATE FILE
// Used by Messages.jsx
// ==========================================

export async function uploadPrivateFile(
    bucket,
    file,
    folderId = null
) {
    validateImage(file);

    const user = await getAuthenticatedUser();

    const extension = getFileExtension(file);

    const safeName =
        `${crypto.randomUUID()}.${extension}`;

    // Conversation ID for messages.
    // User ID when no folder is provided.
    const folder = folderId || user.id;

    const filePath = `${folder}/${safeName}`;

    const { data, error } = await supabase.storage
        .from(bucket)
        .upload(filePath, file, {
            cacheControl: "3600",
            contentType: file.type,
            upsert: false,
        });

    if (error) {
        console.error(
            "Private file upload error:",
            error.message
        );

        throw error;
    }

    return data.path;
}

// ==========================================
// UPLOAD USER IMAGE
// Used by products, jobs, avatars, etc.
// ==========================================

export async function uploadImage(
    bucket,
    file,
    userId,
    folder = "uploads"
) {
    validateImage(file);

    if (!userId) {
        throw new Error("User ID is required.");
    }

    const user = await getAuthenticatedUser();

    if (user.id !== userId) {
        throw new Error(
            "You cannot upload files for another user."
        );
    }

    const extension = getFileExtension(file);

    const filePath =
        `${user.id}/${folder}/${crypto.randomUUID()}.${extension}`;

    const { data, error } = await supabase.storage
        .from(bucket)
        .upload(filePath, file, {
            cacheControl: "3600",
            contentType: file.type,
            upsert: false,
        });

    if (error) {
        console.error(
            "User image upload error:",
            error.message
        );

        throw error;
    }

    return data.path;
}

// ==========================================
// GET MULTIPLE SIGNED IMAGE URLS
// ==========================================

export async function getSignedImages(
    bucket,
    paths = []
) {
    if (!Array.isArray(paths)) {
        return [];
    }

    return Promise.all(
        paths.map(async (path) => ({
            path,
            url: await getSignedImage(bucket, path),
        }))
    );
}

// ==========================================
// GET PUBLIC IMAGE URL
// Use only for public storage buckets.
// ==========================================

export function getPublicImageUrl(bucket, path) {
    if (!path) return null;

    if (
        path.startsWith("https://") ||
        path.startsWith("http://")
    ) {
        return path;
    }

    const { data } = supabase.storage
        .from(bucket)
        .getPublicUrl(path);

    return data?.publicUrl || null;
}

// ==========================================
// DELETE STORAGE FILE
// ==========================================

export async function deleteStorageFile(
    bucket,
    path
) {
    if (!path) {
        throw new Error("File path is required.");
    }

    const { data, error } = await supabase.storage
        .from(bucket)
        .remove([path]);

    if (error) {
        console.error(
            "Storage delete error:",
            error.message
        );

        throw error;
    }

    return data;
}

// ==========================================
// PORTFOLIO IMAGE UPLOAD
// Requirement 6.1 — workers can attach portfolio images to projects.
// Requirement 1.3 — files validated before upload.
// ==========================================

/**
 * Upload a single portfolio image for a worker project.
 *
 * The file is validated (type + size), then stored in the public
 * "worker-portfolio" bucket under the path:
 *   {userId}/portfolio/{projectId}/{uuid}.{ext}
 *
 * @param {File}   file       Image file selected by the user.
 * @param {string} userId     Supabase user id of the uploader.
 * @param {string} projectId  Identifier for the portfolio project.
 * @returns {Promise<string>} The storage path string (not a public URL).
 */
export async function uploadPortfolioImage(file, userId, projectId) {
  validateImage(file);

  if (!userId) {
    throw new Error("User ID is required.");
  }

  if (!projectId) {
    throw new Error("Project ID is required.");
  }

  const user = await getAuthenticatedUser();

  if (user.id !== userId) {
    throw new Error(
      "You cannot upload files for another user."
    );
  }

  const extension = getFileExtension(file);
  const filePath =
    `${userId}/portfolio/${projectId}/${crypto.randomUUID()}.${extension}`;

  const { data, error } = await supabase.storage
    .from("worker-portfolio")
    .upload(filePath, file, {
      cacheControl: "3600",
      contentType: file.type,
      upsert: false,
    });

  if (error) {
    console.error(
      "Portfolio image upload error:",
      error.message
    );

    throw error;
  }

  return data.path;
}

/**
 * Upload multiple portfolio images for a worker project.
 *
 * Calls `uploadPortfolioImage` for each file in the array and returns all
 * storage paths. Rejects on the first upload failure.
 *
 * @param {File[]}  files      Array of image files.
 * @param {string}  userId     Supabase user id of the uploader.
 * @param {string}  projectId  Identifier for the portfolio project.
 * @returns {Promise<string[]>} Array of storage path strings.
 */
export async function uploadPortfolioImages(files, userId, projectId) {
  if (!Array.isArray(files)) {
    throw new Error("files must be an array.");
  }

  return Promise.all(
    files.map((file) => uploadPortfolioImage(file, userId, projectId))
  );
}

/**
 * Resolve a storage path to a public URL for the "worker-portfolio" bucket.
 *
 * Delegates to the existing `getPublicImageUrl` helper so callers do not
 * need to pass the bucket name explicitly.
 *
 * @param {string} path  Storage path returned by `uploadPortfolioImage`.
 * @returns {string|null}
 */
export function getPortfolioImageUrl(path) {
  return getPublicImageUrl("worker-portfolio", path);
}

// ==========================================
// START CONVERSATION
// ==========================================

export async function startConversation({
    otherUserId,
    productId = null,
    jobId = null,
    serviceId = null,
}) {
    if (!otherUserId) {
        throw new Error("A recipient is required.");
    }

    const user = await getAuthenticatedUser();

    if (user.id === otherUserId) {
        throw new Error(
            "You cannot start a conversation with yourself."
        );
    }

    const { data, error } = await supabase.rpc(
        "start_conversation",
        {
            _other: otherUserId,
            _product: productId,
            _job: jobId,
            _service: serviceId,
        }
    );

    if (error) {
        console.error(
            "Start conversation error:",
            error.message
        );

        throw error;
    }

    return data;
}
