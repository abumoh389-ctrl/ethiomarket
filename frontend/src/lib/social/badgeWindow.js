/**
 * NEW-badge and entrance-animation window logic.
 *
 * This module is dependency-free on purpose: it must be importable by
 * property tests (Vitest + fast-check) in a Node environment that has no
 * DOM or Supabase client. The session-storage accessor falls back to a
 * silent no-op so callers work identically in Node test runners.
 *
 * Design Property 12 — Entrance Animation Play-Once:
 *   For any item id and creation timestamp, repeated render cycles within one
 *   session evaluate the badge predicate to true at most once for the entrance
 *   effect, and items outside the newness window never animate.
 *
 * Requirements:
 *   20.1 — Items created within 48 hours of render time display a NEW badge.
 *   20.2 — The entrance animation plays exactly once per session per item;
 *          subsequent renders of the same item in the same session skip it.
 *   20.5 — Items outside the 48-hour newness window never animate, regardless
 *          of memo state.
 */

/**
 * The newness window in milliseconds: 48 hours.
 * An item whose `created_at` is within this distance from now is "new".
 * @type {number}
 */
export const NEW_ITEM_WINDOW_MS = 48 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Coerce a createdAt value to epoch milliseconds.
 * Accepts ISO strings, epoch numbers, or Date instances.
 * Returns null for null/undefined/unparseable inputs.
 * @param {string|number|Date|null|undefined} value
 * @returns {number|null}
 */
function toEpochMs(value) {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isNaN(t) ? null : t;
  }
  if (typeof value === "number") {
    return Number.isNaN(value) ? null : value;
  }
  if (typeof value === "string") {
    const t = Date.parse(value);
    return Number.isNaN(t) ? null : t;
  }
  return null;
}

/**
 * Build a lazy sessionStorage accessor.
 * The first call probes for sessionStorage availability; on failure (Node,
 * private-mode browsers, storage quota exceeded) it falls back to a no-op
 * in-memory stub so callers never need to guard for a missing API.
 * @returns {{ getItem(key: string): string|null, setItem(key: string, value: string): void, removeItem(key: string): void }}
 */
function makeLazyStorageAccessor() {
  let resolved = null;

  function resolve() {
    if (resolved !== null) return resolved;
    try {
      const probe = "__badge_probe__";
      sessionStorage.setItem(probe, "1");
      sessionStorage.removeItem(probe);
      resolved = sessionStorage;
    } catch {
      // Node environment or storage disabled — use an in-memory no-op stub.
      resolved = {
        _map: {},
        getItem(key) {
          return Object.prototype.hasOwnProperty.call(this._map, key)
            ? this._map[key]
            : null;
        },
        setItem(key, value) {
          this._map[key] = String(value);
        },
        removeItem(key) {
          delete this._map[key];
        },
      };
    }
    return resolved;
  }

  return {
    getItem(key) {
      return resolve().getItem(key);
    },
    setItem(key, value) {
      resolve().setItem(key, value);
    },
    removeItem(key) {
      resolve().removeItem(key);
    },
  };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Test whether an item is within the 48-hour newness window.
 *
 * @param {object} options
 * @param {string|number|Date|null|undefined} options.createdAt creation
 *   timestamp as ISO string, epoch number, or Date instance
 * @param {number} [options.now=Date.now()] current time as epoch ms;
 *   injectable for deterministic testing
 * @returns {boolean} true when createdAt is within NEW_ITEM_WINDOW_MS of now
 *
 * Validates: Requirements 20.1, 20.5
 */
export function isNewItem({ createdAt, now = Date.now() }) {
  const createdMs = toEpochMs(createdAt);
  if (createdMs === null) return false;
  const diff = now - createdMs;
  // diff < 0 means createdAt is in the future; we treat that as not new.
  return diff >= 0 && diff < NEW_ITEM_WINDOW_MS;
}

/**
 * Create a session-scoped memo that tracks which item ids have already
 * received an entrance animation in this browser session.
 *
 * The memo is backed by an injectable `storage` object (useful for testing)
 * that defaults to a lazy sessionStorage accessor with a silent no-op
 * fallback, so this function is safe to call in Node test runners without a
 * DOM. All item ids seen in the session are stored as a JSON array under
 * `scopeKey`.
 *
 * @param {object} [options]
 * @param {{ getItem(k: string): string|null, setItem(k: string, v: string): void, removeItem(k: string): void }} [options.storage]
 *   injectable storage backend; defaults to a lazy sessionStorage accessor
 * @param {string} [options.scopeKey="ethiomarket-new-post-seen"]
 *   key under which the seen-id set is persisted
 * @returns {{ hasSeen(itemId: string): boolean, markSeen(itemId: string): void, reset(): void }}
 *
 * Validates: Requirements 20.2
 */
export function createSessionMemo({
  storage = makeLazyStorageAccessor(),
  scopeKey = "ethiomarket-new-post-seen",
} = {}) {
  function readSet() {
    try {
      const raw = storage.getItem(scopeKey);
      if (!raw) return new Set();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? new Set(parsed) : new Set();
    } catch {
      return new Set();
    }
  }

  function writeSet(set) {
    try {
      storage.setItem(scopeKey, JSON.stringify([...set]));
    } catch {
      // Storage full or unavailable — degrade silently.
    }
  }

  return {
    /**
     * Returns true when `itemId` has already been marked seen in this session.
     * @param {string} itemId
     * @returns {boolean}
     */
    hasSeen(itemId) {
      return readSet().has(String(itemId));
    },

    /**
     * Records `itemId` as seen so subsequent `hasSeen` calls return true.
     * @param {string} itemId
     */
    markSeen(itemId) {
      const set = readSet();
      set.add(String(itemId));
      writeSet(set);
    },

    /**
     * Clears the entire seen set. Useful for testing and logout flows.
     */
    reset() {
      try {
        storage.removeItem(scopeKey);
      } catch {
        // Degrade silently.
      }
    },
  };
}

/**
 * Evaluate whether a content card should display the NEW badge and play its
 * entrance animation for the given render cycle.
 *
 * Rules (Property 12):
 *   - `isNew` is true only when the item is within NEW_ITEM_WINDOW_MS of now.
 *   - `shouldAnimate` is true exactly once per (session, itemId): the first
 *     evaluation inside the newness window returns true and marks the item as
 *     seen; all subsequent calls for the same itemId return false.
 *   - Items outside the 48-hour window never animate, regardless of memo state.
 *
 * @param {object} options
 * @param {string} options.itemId stable item identifier
 * @param {string|number|Date|null|undefined} options.createdAt creation timestamp
 * @param {number} [options.now=Date.now()] current time as epoch ms
 * @param {{ hasSeen(id: string): boolean, markSeen(id: string): void }} options.memo
 *   session memo returned by `createSessionMemo`
 * @returns {{ isNew: boolean, shouldAnimate: boolean }}
 *
 * Validates: Requirements 20.1, 20.2, 20.5; Design Property 12
 */
export function evaluateEntrance({ itemId, createdAt, now = Date.now(), memo }) {
  const newItem = isNewItem({ createdAt, now });

  if (!newItem) {
    return { isNew: false, shouldAnimate: false };
  }

  if (memo.hasSeen(itemId)) {
    return { isNew: true, shouldAnimate: false };
  }

  memo.markSeen(itemId);
  return { isNew: true, shouldAnimate: true };
}
