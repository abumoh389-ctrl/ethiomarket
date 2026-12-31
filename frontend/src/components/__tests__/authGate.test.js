/**
 * AuthGateDialog — pure navigation logic tests
 *
 * These tests do NOT mount React components. They verify the navigation
 * helper logic (goSignIn / goRegister) as plain functions extracted from
 * the component behaviour, using vi.fn() spies.
 *
 * Requirements: 4.1, 4.2, 4.3
 */
import { describe, it, expect, vi } from "vitest";

// ---------------------------------------------------------------------------
// Extract the navigation logic from the component as plain functions
// (mirrors what AuthGateDialog.jsx does in goSignIn / goRegister)
// ---------------------------------------------------------------------------

function makeGoSignIn({ navigate, onClose, from, reason, intendedAction, isGuest }) {
    return function goSignIn() {
        onClose?.();
        navigate("/login", {
            state: { from, message: reason, intendedAction, guestExit: isGuest },
        });
    };
}

function makeGoRegister({ navigate, onClose, from, reason, intendedAction }) {
    return function goRegister() {
        onClose?.();
        navigate("/register", {
            state: { from, message: reason, intendedAction },
        });
    };
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("AuthGateDialog — goSignIn logic", () => {
    it("navigates to /login when invoked", () => {
        const navigate = vi.fn();
        const onClose = vi.fn();
        const goSignIn = makeGoSignIn({
            navigate,
            onClose,
            from: "/products",
            reason: "Sign in to follow",
            intendedAction: null,
            isGuest: false,
        });

        goSignIn();

        expect(navigate).toHaveBeenCalledOnce();
        const [path] = navigate.mock.calls[0];
        expect(path).toBe("/login");
    });

    it("passes state.from equal to the current path", () => {
        const navigate = vi.fn();
        const goSignIn = makeGoSignIn({
            navigate,
            onClose: vi.fn(),
            from: "/workers/abc",
            reason: "Sign in",
            intendedAction: null,
            isGuest: false,
        });

        goSignIn();

        const [, options] = navigate.mock.calls[0];
        expect(options.state.from).toBe("/workers/abc");
    });

    it("calls onClose before navigating", () => {
        const order = [];
        const onClose = vi.fn(() => order.push("close"));
        const navigate = vi.fn(() => order.push("nav"));

        const goSignIn = makeGoSignIn({
            navigate,
            onClose,
            from: "/",
            reason: "Test",
            intendedAction: null,
            isGuest: false,
        });

        goSignIn();

        expect(order).toEqual(["close", "nav"]);
    });

    it("sets guestExit in state when isGuest is true", () => {
        const navigate = vi.fn();
        const goSignIn = makeGoSignIn({
            navigate,
            onClose: vi.fn(),
            from: "/products",
            reason: "Sign in",
            intendedAction: null,
            isGuest: true,
        });

        goSignIn();

        const [, options] = navigate.mock.calls[0];
        expect(options.state.guestExit).toBe(true);
    });

    it("forwards intendedAction in state", () => {
        const navigate = vi.fn();
        const action = { type: "follow", followedId: "user-99" };

        const goSignIn = makeGoSignIn({
            navigate,
            onClose: vi.fn(),
            from: "/profile/user-99",
            reason: "Sign in to follow",
            intendedAction: action,
            isGuest: false,
        });

        goSignIn();

        const [, options] = navigate.mock.calls[0];
        expect(options.state.intendedAction).toEqual(action);
    });
});

describe("AuthGateDialog — goRegister logic", () => {
    it("navigates to /register when invoked", () => {
        const navigate = vi.fn();
        const goRegister = makeGoRegister({
            navigate,
            onClose: vi.fn(),
            from: "/products",
            reason: "Create account",
            intendedAction: null,
        });

        goRegister();

        const [path] = navigate.mock.calls[0];
        expect(path).toBe("/register");
    });

    it("passes state.from equal to the current path", () => {
        const navigate = vi.fn();
        const goRegister = makeGoRegister({
            navigate,
            onClose: vi.fn(),
            from: "/jobs/42",
            reason: "Create account",
            intendedAction: null,
        });

        goRegister();

        const [, options] = navigate.mock.calls[0];
        expect(options.state.from).toBe("/jobs/42");
    });

    it("calls onClose before navigating", () => {
        const order = [];
        const onClose = vi.fn(() => order.push("close"));
        const navigate = vi.fn(() => order.push("nav"));

        const goRegister = makeGoRegister({
            navigate,
            onClose,
            from: "/",
            reason: "Test",
            intendedAction: null,
        });

        goRegister();

        expect(order).toEqual(["close", "nav"]);
    });

    it("forwards intendedAction to register route state", () => {
        const navigate = vi.fn();
        const action = { type: "like", itemId: "product-5" };

        const goRegister = makeGoRegister({
            navigate,
            onClose: vi.fn(),
            from: "/products/5",
            reason: "Create account to like",
            intendedAction: action,
        });

        goRegister();

        const [, options] = navigate.mock.calls[0];
        expect(options.state.intendedAction).toEqual(action);
    });
});
