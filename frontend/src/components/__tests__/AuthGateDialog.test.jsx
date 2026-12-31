/** @vitest-environment jsdom
 *
 * AuthGateDialog component tests
 *
 * Tests the dialog shown when a guest attempts a protected action.
 * Requirements: 4.1, 4.2
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";

// ---- Mock react-router-dom ------------------------------------------------
const mockNavigate = vi.fn();
const mockLocation = { pathname: "/products", search: "" };

vi.mock("react-router-dom", () => ({
    useNavigate: () => mockNavigate,
    useLocation: () => mockLocation,
}));

// ---- Mock useAuth --------------------------------------------------------
vi.mock("../../hooks/useAuth", () => ({
    default: () => ({ user: null, isGuest: false }),
}));

// ---- Mock CSS imports -----------------------------------------------------
vi.mock("../AuthGateDialog.css", () => ({}));
vi.mock("../Modal.css", () => ({}));

// ---- After mocks, import the component ------------------------------------
import AuthGateDialog from "../AuthGateDialog";

// ---- Helpers --------------------------------------------------------------
function renderDialog(props = {}) {
    return render(
        <AuthGateDialog
            open={true}
            onClose={vi.fn()}
            reason="Sign in to follow this profile"
            {...props}
        />
    );
}

// Modal renders into document.body portal; ensure body is available
beforeEach(() => {
    mockNavigate.mockReset();
});

describe("AuthGateDialog", () => {
    it("renders the reason text when open=true", () => {
        renderDialog({ reason: "Sign in to like this product" });
        expect(screen.getByText("Sign in to like this product")).toBeTruthy();
    });

    it("Sign in button navigates to /login with state.from set to current path", () => {
        renderDialog({ reason: "Sign in to follow" });
        const btn = screen.getByRole("button", { name: /sign in/i });
        fireEvent.click(btn);
        expect(mockNavigate).toHaveBeenCalledWith(
            "/login",
            expect.objectContaining({
                state: expect.objectContaining({ from: "/products" }),
            })
        );
    });

    it("Create account button navigates to /register", () => {
        renderDialog({ reason: "Create an account to continue" });
        const btn = screen.getByRole("button", { name: /create account/i });
        fireEvent.click(btn);
        expect(mockNavigate).toHaveBeenCalledWith(
            "/register",
            expect.objectContaining({
                state: expect.objectContaining({ from: "/products" }),
            })
        );
    });

    it("Continue browsing button calls onClose", () => {
        const onClose = vi.fn();
        renderDialog({ onClose });
        const btn = screen.getByRole("button", { name: /continue browsing/i });
        fireEvent.click(btn);
        expect(onClose).toHaveBeenCalledOnce();
    });

    it("Escape key calls onClose", () => {
        const onClose = vi.fn();
        renderDialog({ onClose });
        fireEvent.keyDown(document, { key: "Escape" });
        expect(onClose).toHaveBeenCalledOnce();
    });

    it("renders nothing when open=false", () => {
        const { container } = render(
            <AuthGateDialog
                open={false}
                onClose={vi.fn()}
                reason="Sign in to follow"
            />
        );
        // The portal target may still have blank body but no dialog content
        expect(container.innerHTML).toBe("");
    });
});
