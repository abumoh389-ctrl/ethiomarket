/** @vitest-environment jsdom
 *
 * SocialActionBar component tests
 *
 * Requirements: 13.1, 13.2, 13.4
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

// ---- Mocks ---------------------------------------------------------------

const mockLikeToggle = vi.fn().mockResolvedValue(true);

vi.mock("../../hooks/useLike", () => ({
    default: () => ({
        liked: false,
        likes: 7,
        toggle: mockLikeToggle,
        loading: false,
    }),
}));

vi.mock("../../hooks/useAuth", () => ({
    default: () => ({ user: { id: "u1" }, isGuest: false }),
}));

// CSS stubs
vi.mock("../SocialActionBar.css", () => ({}));

import SocialActionBar from "../SocialActionBar";

// ---- Helpers --------------------------------------------------------------

beforeEach(() => {
    mockLikeToggle.mockReset();
    mockLikeToggle.mockResolvedValue(true);
});

describe("SocialActionBar", () => {
    it("renders the like count from useLike", () => {
        render(
            <SocialActionBar itemType="product" itemId="item-1" initialViews={100} />
        );
        // The like count (7) should appear
        expect(screen.getByText("7")).toBeTruthy();
    });

    it("renders the view count", () => {
        render(
            <SocialActionBar itemType="product" itemId="item-1" initialViews={100} />
        );
        expect(screen.getByText("100")).toBeTruthy();
    });

    it("calls toggle when the like button is clicked", () => {
        render(
            <SocialActionBar itemType="product" itemId="item-2" />
        );
        // Like button is the first button (aria-pressed)
        // Find by aria-pressed attribute
        const buttons = screen.getAllByRole("button");
        // Like button has aria-pressed attribute
        const likeButton = buttons.find((b) => b.hasAttribute("aria-pressed"));
        expect(likeButton).toBeTruthy();
        fireEvent.click(likeButton);
        expect(mockLikeToggle).toHaveBeenCalledOnce();
    });

    it("share button copies the current URL to clipboard", async () => {
        // Mock clipboard
        const writeText = vi.fn().mockResolvedValue(undefined);
        Object.defineProperty(navigator, "clipboard", {
            value: { writeText },
            writable: true,
            configurable: true,
        });
        // Ensure navigator.share is not set
        Object.defineProperty(navigator, "share", {
            value: undefined,
            writable: true,
            configurable: true,
        });

        render(
            <SocialActionBar itemType="product" itemId="item-3" />
        );
        const buttons = screen.getAllByRole("button");
        // Share button is the last button
        const shareButton = buttons[buttons.length - 1];
        fireEvent.click(shareButton);
        // Clipboard should be called (async, but we can verify the call intent)
        // After a tick the text "Copied" appears
        await new Promise((r) => setTimeout(r, 50));
        expect(writeText).toHaveBeenCalled();
    });

    it("renders Share text on share button initially", () => {
        render(<SocialActionBar itemType="product" itemId="item-4" />);
        expect(screen.getByText("Share")).toBeTruthy();
    });
});
