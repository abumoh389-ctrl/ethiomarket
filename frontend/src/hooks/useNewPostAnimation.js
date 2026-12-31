import { evaluateEntrance, createSessionMemo } from "../lib/social/badgeWindow.js";

// ---------------------------------------------------------------------------
// Module-level singleton: all card instances in a session share one seen set
// ---------------------------------------------------------------------------

const sharedMemo = createSessionMemo();

// ---------------------------------------------------------------------------
// Entrance-animation props for Framer Motion
// ---------------------------------------------------------------------------

const ANIMATE_PROPS = {
  initial: { opacity: 0, y: 24, rotateX: -8, scale: 0.95 },
  animate: { opacity: 1, y: 0, rotateX: 0, scale: 1 },
  transition: { duration: 0.5, ease: "easeOut" },
};

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

/**
 * Determines whether a content card should show the NEW badge and play its
 * entrance animation for this render cycle.
 *
 * Uses a module-level shared memo so the play-once guarantee spans all card
 * instances in a session, not just a single component tree.
 *
 * Respects the user's prefers-reduced-motion preference: when motion is
 * reduced, entranceProps is always an empty object.
 *
 * @param {string} itemId   Stable identifier for the content item.
 * @param {string|number|Date|null|undefined} createdAt  Creation timestamp.
 * @returns {{ isNew: boolean, shouldAnimate: boolean, entranceProps: object }}
 *
 * Validates: Requirements 20.1, 20.2
 */
export function useNewPostAnimation(itemId, createdAt) {
  const { isNew, shouldAnimate } = evaluateEntrance({
    itemId,
    createdAt,
    now: Date.now(),
    memo: sharedMemo,
  });

  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const entranceProps =
    shouldAnimate && !prefersReducedMotion ? ANIMATE_PROPS : {};

  return { isNew, shouldAnimate, entranceProps };
}
