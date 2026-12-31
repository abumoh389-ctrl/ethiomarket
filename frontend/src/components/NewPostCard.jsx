/**
 * NewPostCard
 *
 * Shared content-card wrapper that provides:
 *   - the one-time 3D entrance animation and temporary NEW badge driven by
 *     `useNewPostAnimation` (48-hour newness window, session play-once memo);
 *   - hover lift, subtle tilt, layered depth shadow, and emerald glow through
 *     the `.em-newpost-*` classes in `src/styles/design-system.css`;
 *   - swipe-friendly behavior: the tilt layer keeps `touch-action: pan-y` so
 *     carousel swipe gestures keep working on touch devices.
 *
 * Props:
 *   itemId           stable content-item identifier (product/job/service id)
 *   createdAt         creation timestamp consumed by the newness predicate
 *   className         extra classes for the outer wrapper
 *   badge             render the shared NEW badge (default true); cards that
 *                    already render their own NEW badge pass false
 *   animateEntrance   play the entrance animation for this mount; carousels
 *                    pass true only for the front card so hidden layers do not
 *                    animate excessively
 *   children          the real card markup (all existing data fields stay)
 *
 * Reduced motion: the hook returns empty entrance props when the Reduced Motion
 * Preference is active, and the shared CSS guard removes hover transitions.
 *
 * Validates: Requirements 20.1, 20.2, 20.3, 20.5
 */

import { motion } from "framer-motion";

import { useNewPostAnimation } from "../hooks/useNewPostAnimation";

const TILT_MAX_DEG = 5;
const TILT_LIFT_PX = 4;

function prefersReducedMotion() {
    return (
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
}

/**
 * Hover-tilt handlers shared with card components that need direct control.
 *
 * The handlers only write CSS custom properties on the moved element, so the
 * tilt never conflicts with carousel transforms, swipe pointer handling, or
 * Framer Motion entrance transforms on the outer wrapper.
 *
 * Validates: Requirements 20.3, 20.5
 */
export function useCardTilt({ maxDeg = TILT_MAX_DEG } = {}) {
    const applyTilt = (event) => {
        if (prefersReducedMotion()) return;

        const target = event.currentTarget;
        const rect = target.getBoundingClientRect();

        if (!rect.width || !rect.height) return;

        const xRatio = (event.clientX - rect.left) / rect.width - 0.5;
        const yRatio = (event.clientY - rect.top) / rect.height - 0.5;

        target.style.setProperty(
            "--em-tilt-y",
            `${(xRatio * maxDeg * 2).toFixed(2)}deg`
        );
        target.style.setProperty(
            "--em-tilt-x",
            `${(-yRatio * maxDeg * 2).toFixed(2)}deg`
        );
    };

    const resetTilt = (event) => {
        const target = event.currentTarget;

        target.style.removeProperty("--em-tilt-x");
        target.style.removeProperty("--em-tilt-y");
    };

    return {
        tiltHandlers: {
            onPointerMove: applyTilt,
            onPointerLeave: resetTilt,
        },
        tiltLiftPx: TILT_LIFT_PX,
    };
}

export default function NewPostCard({
    itemId,
    createdAt,
    className = "",
    badge = true,
    animateEntrance = true,
    children,
}) {
    const { isNew, entranceProps } = useNewPostAnimation(itemId, createdAt);
    const { tiltHandlers } = useCardTilt();

    const entrance = animateEntrance ? entranceProps : {};

    return (
        <motion.div
            className={`em-newpost ${className}`.trim()}
            style={{ transformStyle: "preserve-3d" }}
            {...entrance}
        >
            <div
                className={`em-newpost-tilt ${isNew ? "is-new" : ""}`.trim()}
                {...tiltHandlers}
            >
                {badge && isNew && (
                    <span className="em-newpost-badge" aria-hidden="true">
                        NEW
                    </span>
                )}

                {children}
            </div>
        </motion.div>
    );
}
