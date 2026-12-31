import { describe, expect, it } from "vitest";

import { useCardTilt } from "./NewPostCard";

/**
 * Unit coverage for the shared card tilt handlers exported by NewPostCard.
 * The handlers only write CSS custom properties, so they can be exercised
 * with plain event-shaped objects instead of a rendered DOM tree.
 *
 * The entrance-animation and NEW-badge window logic itself is covered by
 * the badgeWindow property tests (Design Property 12).
 */

function makeTarget(width, height) {
    const setProperties = {};

    return {
        style: {
            setProperty(name, value) {
                setProperties[name] = value;
            },
            removeProperty(name) {
                delete setProperties[name];
            },
        },
        getBoundingClientRect() {
            return { left: 0, top: 0, width, height };
        },
        setProperties,
    };
}

describe("useCardTilt", () => {
    it("writes tilt variables derived from pointer position inside the card", () => {
        const { tiltHandlers } = useCardTilt();
        const target = makeTarget(200, 100);

        tiltHandlers.onPointerMove({
            currentTarget: target,
            clientX: 150, // 75% across the width
            clientY: 0, // top edge
        });

        expect(target.setProperties["--em-tilt-y"]).toBe("2.50deg");
        expect(target.setProperties["--em-tilt-x"]).toBe("5.00deg");
    });

    it("centers the tilt at the card midpoint", () => {
        const { tiltHandlers } = useCardTilt();
        const target = makeTarget(200, 100);

        tiltHandlers.onPointerMove({
            currentTarget: target,
            clientX: 100,
            clientY: 50,
        });

        expect(target.setProperties["--em-tilt-y"]).toBe("0.00deg");
        expect(target.setProperties["--em-tilt-x"]).toBe("0.00deg");
    });

    it("clears the tilt variables when the pointer leaves", () => {
        const { tiltHandlers } = useCardTilt();
        const target = makeTarget(200, 100);

        tiltHandlers.onPointerMove({
            currentTarget: target,
            clientX: 150,
            clientY: 0,
        });

        expect(Object.keys(target.setProperties)).toHaveLength(2);

        tiltHandlers.onPointerLeave({ currentTarget: target });

        expect(Object.keys(target.setProperties)).toHaveLength(0);
    });
});
