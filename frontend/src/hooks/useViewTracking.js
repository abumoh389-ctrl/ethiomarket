// Requires migration 001_social_engagement.sql

import { useEffect } from "react";

import { supabase } from "../services/supabase";
import useAuth from "./useAuth";
import { isDuplicateView } from "../lib/social/dedupe";

const RELATION_MISSING_CODE = "42P01";
const VIEWER_KEY_STORAGE = "em-viewer-key";

/**
 * In-memory cache of views recorded during this page session.
 * Shape: Set<string> where each entry is "viewerIdentity::itemType::itemId::viewedDate".
 *
 * This avoids re-inserting the same view if the component re-mounts (e.g.
 * StrictMode double-invoke) without querying the database.
 */
const sessionViewCache = new Set();

/**
 * Returns (or creates) a stable anonymous viewer key stored in sessionStorage.
 */
function getViewerKey() {
  let key = sessionStorage.getItem(VIEWER_KEY_STORAGE);
  if (!key) {
    key = crypto.randomUUID();
    sessionStorage.setItem(VIEWER_KEY_STORAGE, key);
  }
  return key;
}

/**
 * useViewTracking(itemType, itemId)
 *
 * Records a deduplicated page view on mount.  Each (viewer, item, date) triple
 * is counted at most once per browser session (in-memory cache) and at most
 * once per day in the database (ON CONFLICT DO NOTHING).
 *
 * Missing tables are handled gracefully — no error is thrown or logged to the
 * user.
 *
 * @param {string} itemType - e.g. "product", "job", "worker"
 * @param {string|undefined} itemId - UUID of the item
 */
export default function useViewTracking(itemType, itemId) {
  const { user } = useAuth();

  useEffect(() => {
    if (!itemType || !itemId) return;

    const viewerKey = getViewerKey();
    const viewedDate = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    const viewerId = user?.id ?? null;

    // Build the in-memory cache key (matches viewIdentity logic in dedupe.js).
    const identity = viewerId ?? viewerKey;
    const cacheKey = `${identity}::${itemType}::${itemId}::${viewedDate}`;

    // Check in-memory session cache first — no DB query needed.
    const alreadySeen = isDuplicateView({
      existingRecords: [], // We rely on cacheKey check below; pass empty here.
      viewerId,
      viewerKey,
      itemType,
      itemId,
      viewedDate,
    });

    if (sessionViewCache.has(cacheKey) || alreadySeen) {
      return;
    }

    sessionViewCache.add(cacheKey);

    // Fire-and-forget insert; no state to update in the component.
    supabase
      .from("content_views")
      .upsert(
        {
          viewer_id: viewerId,
          viewer_key: viewerKey,
          item_type: itemType,
          item_id: itemId,
          viewed_date: viewedDate,
        },
        {
          onConflict: "viewer_key,item_type,item_id,viewed_date",
          ignoreDuplicates: true,
        }
      )
      .then(({ error }) => {
        if (error && error.code !== RELATION_MISSING_CODE) {
          console.error("useViewTracking insert error:", error.message);
          // Remove from cache so the next mount can retry.
          sessionViewCache.delete(cacheKey);
        }
      });
  }, [itemType, itemId, user?.id]);
}
