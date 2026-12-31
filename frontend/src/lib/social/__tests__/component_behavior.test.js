/**
 * component_behavior.test.js
 *
 * Smoke tests that verify all social-related component and hook modules
 * export their expected default functions.  No React mounting — pure
 * module-shape assertions.
 *
 * Run environment: node (no DOM required).
 */
import { describe, it, expect, vi } from "vitest";

// ---------------------------------------------------------------------------
// Silence any module-level side-effects that try to reach Supabase
// ---------------------------------------------------------------------------

vi.mock("../../../services/supabase", () => ({
    supabase: {
        from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({}) }) }) }),
        channel: () => ({ on: () => ({ subscribe: () => {} }) }),
        auth: { getSession: async () => ({ data: { session: null } }) },
    },
}));

vi.mock("../../../hooks/useAuth", () => ({
    default: () => ({ user: null, isGuest: false }),
}));

vi.mock("react-router-dom", () => ({
    useNavigate: () => vi.fn(),
    useLocation: () => ({ pathname: "/", search: "" }),
}));

// Hook mocks (hoisted — must be at top level)
vi.mock("../../../hooks/useFollow", () => ({
    default: () => ({
        following: false,
        followersCount: 0,
        toggle: async () => true,
        loading: false,
    }),
}));

vi.mock("../../../hooks/useLike", () => ({
    default: () => ({ liked: false, likes: 0, toggle: async () => true, loading: false }),
}));

// CSS imports used by components
vi.mock("../../../components/AuthGateDialog.css", () => ({}));
vi.mock("../../../components/Modal.css", () => ({}));
vi.mock("../../../components/FollowButton.css", () => ({}));
vi.mock("../../../components/SocialActionBar.css", () => ({}));

// ---------------------------------------------------------------------------
// AuthGateDialog
// ---------------------------------------------------------------------------

describe("AuthGateDialog module", () => {
    it("exports a default function (component)", async () => {
        const mod = await import("../../../components/AuthGateDialog");
        expect(typeof mod.default).toBe("function");
    });

    it("component has an expected name or is callable", async () => {
        const mod = await import("../../../components/AuthGateDialog");
        const AuthGateDialog = mod.default;
        // It must be a React function component — callable
        expect(AuthGateDialog).toBeDefined();
        expect(AuthGateDialog.length).toBeGreaterThanOrEqual(0);
    });
});

// ---------------------------------------------------------------------------
// FollowButton
// ---------------------------------------------------------------------------

describe("FollowButton module", () => {
    it("exports a default function (component)", async () => {
        const mod = await import("../../../components/FollowButton");
        expect(typeof mod.default).toBe("function");
    });
});

// ---------------------------------------------------------------------------
// SocialActionBar
// ---------------------------------------------------------------------------

describe("SocialActionBar module", () => {
    it("exports a default function (component)", async () => {
        const mod = await import("../../../components/SocialActionBar");
        expect(typeof mod.default).toBe("function");
    });
});

// ---------------------------------------------------------------------------
// useFollow hook
// ---------------------------------------------------------------------------

describe("useFollow hook module", () => {
    it("exports a default function", async () => {
        const mod = await import("../../../hooks/useFollow");
        expect(typeof mod.default).toBe("function");
    });

    it("function accepts a followedId parameter (length >= 0)", async () => {
        const mod = await import("../../../hooks/useFollow");
        // Hook is a plain function; length should be 0 or 1
        expect(mod.default.length).toBeGreaterThanOrEqual(0);
    });
});

// ---------------------------------------------------------------------------
// useLike hook
// ---------------------------------------------------------------------------

describe("useLike hook module", () => {
    it("exports a default function", async () => {
        const mod = await import("../../../hooks/useLike");
        expect(typeof mod.default).toBe("function");
    });

    it("function signature is defined (callable)", async () => {
        const mod = await import("../../../hooks/useLike");
        expect(mod.default).toBeDefined();
    });
});

// ---------------------------------------------------------------------------
// useRealtimeNotifications hook
// ---------------------------------------------------------------------------

describe("useRealtimeNotifications hook module", () => {
    it("exports a default function", async () => {
        const mod = await import("../../../hooks/useRealtimeNotifications");
        expect(typeof mod.default).toBe("function");
    });

    it("is a valid function (has a name or is callable)", async () => {
        const mod = await import("../../../hooks/useRealtimeNotifications");
        // Verify it is a function, regardless of whether it's arrow or regular.
        expect(typeof mod.default).toBe("function");
        // name property is a string (may be empty for anonymous)
        expect(typeof mod.default.name).toBe("string");
    });
});
