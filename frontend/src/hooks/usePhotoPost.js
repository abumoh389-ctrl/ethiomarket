// Requires migration 007_photo_posts.sql (+ 008 for saves/reposts reports).
// Writes return 503 MIGRATION_PENDING until the migrations are approved.

import { useCallback, useState } from "react";

import { apiDelete, apiPatch, apiPost } from "../services/api";

/**
 * usePhotoPost()
 *
 * Thin authenticated wrapper around the PhotoScroll post endpoints:
 *   POST   /photoscroll          — publish a post from uploaded image paths
 *   PATCH  /photoscroll/:postId  — edit caption / category / visibility
 *   DELETE /photoscroll/:postId  — delete the caller's own post
 *
 * The hook keeps a single pending flag and error string shared by the three
 * operations because composers never run them concurrently.
 *
 * @returns {{
 *   createPost: (payload: object) => Promise<object|null>,
 *   updatePost: (postId: string, payload: object) => Promise<object|null>,
 *   deletePost: (postId: string) => Promise<boolean>,
 *   loading: boolean,
 *   error: string|null,
 *   clearError: () => void
 * }}
 */
export default function usePhotoPost() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const clearError = useCallback(() => setError(null), []);

  const createPost = useCallback(async (payload) => {
    setLoading(true);
    setError(null);

    try {
      const result = await apiPost("/photoscroll", payload);

      return result?.data ?? result ?? null;
    } catch (err) {
      setError(err?.message || "Failed to publish the photo post.");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const updatePost = useCallback(async (postId, payload) => {
    if (!postId) return null;

    setLoading(true);
    setError(null);

    try {
      const result = await apiPatch(`/photoscroll/${postId}`, payload);

      return result?.data ?? result ?? null;
    } catch (err) {
      setError(err?.message || "Failed to update the photo post.");
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const deletePost = useCallback(async (postId) => {
    if (!postId) return false;

    setLoading(true);
    setError(null);

    try {
      await apiDelete(`/photoscroll/${postId}`);

      return true;
    } catch (err) {
      setError(err?.message || "Failed to delete the photo post.");
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  return { createPost, updatePost, deletePost, loading, error, clearError };
}
