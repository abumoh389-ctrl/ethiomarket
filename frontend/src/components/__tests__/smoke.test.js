/**
 * Component and hook smoke tests — verify exports are callable functions.
 *
 * No mounting, no DOM. Purely checks that the module's default export
 * (or named export) is a function.
 *
 * @vitest-environment node
 */

import { describe, it, expect, vi } from "vitest";

// ---------------------------------------------------------------------------
// Stub every module that would hit browser-only APIs or require a live
// Supabase connection during import resolution.
// ---------------------------------------------------------------------------

vi.mock("../../services/supabase", () => ({
    supabase: {
        from: vi.fn(),
        channel: vi.fn(),
        auth: { getUser: vi.fn() },
    },
    getSignedImage: vi.fn(),
    startConversation: vi.fn(),
    uploadPortfolioImage: vi.fn(),
}));

vi.mock("../../hooks/useAuth", () => ({
    default: () => ({ user: null, isGuest: true }),
}));

vi.mock("react-router-dom", () => ({
    useNavigate: () => vi.fn(),
    useLocation: () => ({ pathname: "/", search: "", state: null }),
    Link: ({ children }) => children,
}));

vi.mock("../AuthGateDialog.css", () => ({}));
vi.mock("../FollowButton.css", () => ({}));
vi.mock("../SocialActionBar.css", () => ({}));
vi.mock("../UnifiedSearch.css", () => ({}));
vi.mock("../Modal.css", () => ({}));

// ---------------------------------------------------------------------------
// Imports — after mocks are hoisted
// ---------------------------------------------------------------------------

import AuthGateDialog from "../AuthGateDialog";
import FollowButton from "../FollowButton";
import SocialActionBar from "../SocialActionBar";
import useFollow from "../../hooks/useFollow";
import useLike from "../../hooks/useLike";
import useRealtimeNotifications from "../../hooks/useRealtimeNotifications";
import UnifiedSearch from "../UnifiedSearch";

// ---------------------------------------------------------------------------
// Smoke assertions
// ---------------------------------------------------------------------------

describe("Component and hook smoke tests", () => {
    it("AuthGateDialog is a function", () => {
        expect(typeof AuthGateDialog).toBe("function");
    });

    it("FollowButton is a function", () => {
        expect(typeof FollowButton).toBe("function");
    });

    it("SocialActionBar is a function", () => {
        expect(typeof SocialActionBar).toBe("function");
    });

    it("useFollow is a function", () => {
        expect(typeof useFollow).toBe("function");
    });

    it("useLike is a function", () => {
        expect(typeof useLike).toBe("function");
    });

    it("useRealtimeNotifications is a function", () => {
        expect(typeof useRealtimeNotifications).toBe("function");
    });

    it("UnifiedSearch is a function", () => {
        expect(typeof UnifiedSearch).toBe("function");
    });
});
