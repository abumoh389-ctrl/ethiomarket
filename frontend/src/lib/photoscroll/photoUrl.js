/**
 * photoUrl.js — resolve PhotoScroll storage paths to displayable URLs.
 *
 * Photo posts store their images in the public "photoscroll" bucket under
 * `photoscroll/${userId}/${uuid}-${filename}`. Feed payloads carry the raw
 * storage path (or occasionally a full URL), so cards resolve paths lazily
 * through the Supabase public-URL helper. Full HTTP(S) URLs are returned
 * unchanged.
 */

import { supabase } from "../../services/supabase";

const PHOTO_BUCKET = "photoscroll";

/**
 * Resolve a single storage path (or URL) to a displayable URL.
 *
 * @param {string|null|undefined} path Storage path or absolute URL.
 * @returns {string|null}
 */
export function getPhotoUrl(path) {
  if (!path) return null;

  if (path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }

  const { data } = supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path);

  return data?.publicUrl || null;
}

/**
 * Normalise a feed payload's image entries into URL descriptors.
 *
 * Accepts either plain path strings or the `photo_post_images` row objects
 * (`storage_path`, optional `thumb_path`), preserving the payload order which
 * the backend already sorts by `display_order`.
 *
 * @param {Array<string|{storage_path?: string, thumb_path?: string|null, url?: string}>} images
 * @returns {Array<{path: string, url: string, thumbUrl: string|null}>}
 */
export function resolvePhotoImages(images) {
  if (!Array.isArray(images)) return [];

  return images
    .map((entry) => {
      if (typeof entry === "string") {
        const url = getPhotoUrl(entry);
        return url ? { path: entry, url, thumbUrl: null } : null;
      }

      if (!entry || typeof entry !== "object") return null;

      const rawPath = entry.url || entry.storage_path || null;
      const url = getPhotoUrl(rawPath);
      const thumbUrl = getPhotoUrl(entry.thumb_path);

      if (!url) return null;

      return { path: rawPath, url, thumbUrl };
    })
    .filter(Boolean);
}
