import { useLocation, useNavigate } from "react-router-dom";
import { LogIn, UserPlus, ShoppingBasket } from "lucide-react";
import Modal from "./Modal";
import useAuth from "../hooks/useAuth";
import "./AuthGateDialog.css";

/**
 * AuthGateDialog
 *
 * Modal shown when a signed-out or guest visitor attempts an action that
 * requires an account (follow, like, posting, messaging, review, portfolio
 * creation).  The intended action is preserved in router location state so the
 * login/register flows can resume it after authentication.
 *
 * Requirements: 4.1, 4.2, 4.3
 */
export default function AuthGateDialog({
    open,
    onClose,
    reason,
    intendedAction = null,
}) {
    const navigate = useNavigate();
    const location = useLocation();
    const { isGuest } = useAuth();

    if (!open) return null;

    const from = location.pathname + location.search;

    function goSignIn() {
        onClose?.();
        navigate("/login", {
            state: {
                from,
                message: reason,
                intendedAction,
                guestExit: isGuest,
            },
        });
    }

    function goRegister() {
        onClose?.();
        navigate("/register", {
            state: {
                from,
                message: reason,
                intendedAction,
            },
        });
    }

    return (
        <Modal
            open={open}
            onClose={onClose}
            title="Sign in to continue"
            className="auth-gate-modal"
            closeLabel="Close sign-in dialog"
        >
            <p className="auth-gate-reason">{reason}</p>
            <p className="auth-gate-hint">
                Your place in the marketplace is kept exactly where you left it.
                Sign in or create a free account to finish this action.
            </p>
            <div className="auth-gate-actions">
                <button
                    type="button"
                    className="auth-gate-signin"
                    onClick={goSignIn}
                    aria-label="Sign in to continue this action"
                >
                    <LogIn size={18} />
                    Sign in
                </button>
                <button
                    type="button"
                    className="auth-gate-register"
                    onClick={goRegister}
                    aria-label="Create account"
                >
                    <UserPlus size={18} />
                    Create account
                </button>
                <button
                    type="button"
                    className="auth-gate-continue"
                    onClick={onClose}
                    aria-label="Continue browsing without an account"
                >
                    <ShoppingBasket size={18} />
                    Continue browsing
                </button>
            </div>
        </Modal>
    );
}
