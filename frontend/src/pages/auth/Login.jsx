
import "./Login.css";
import { lazy, Suspense, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { supabase } from "../../services/supabase";
import useAuth from "../../hooks/useAuth";
import EmeraldBackground from "../../components/EmeraldBackground";
import { LogIn, Mail, Lock, UserRound, Eye, EyeOff } from "lucide-react";

/* The WebGL scene is code-split so three.js stays out of the auth-page
   critical bundle; Aurora3D itself returns null on reduced-motion or
   low-capability devices. */
const Aurora3D = lazy(() => import("../../components/Aurora3D"));

export default function Login() {
    const navigate = useNavigate();
    const location = useLocation();
    const { user, continueAsGuest } = useAuth();

    const [form, setForm] = useState({
        identifier:
            window.localStorage.getItem("ethiomarket_saved_identifier") || "",
        password: "",
    });

    const [loading, setLoading] = useState(false);
    const [guestLoading, setGuestLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState("");
    const [rememberMe, setRememberMe] = useState(
        window.localStorage.getItem("ethiomarket_remember_identifier") === "true"
    );

    const redirectTo = location.state?.from || "/";
    const loginPrompt = location.state?.message || "";

    function update(field, value) {
        setForm((previous) => ({
            ...previous,
            [field]: value,
        }));
    }

    // Registered member login
    async function handleLogin(e) {
        e.preventDefault();
        setError("");

        const identifier = form.identifier.trim();
        const password = form.password;

        if (!identifier) {
            setError("Please enter your email address or phone number.");
            return;
        }

        if (!password) {
            setError("Please enter your password.");
            return;
        }

        setLoading(true);

        try {
            if (rememberMe) {
                window.localStorage.setItem(
                    "ethiomarket_remember_identifier",
                    "true"
                );
                window.localStorage.setItem(
                    "ethiomarket_saved_identifier",
                    identifier
                );
            } else {
                window.localStorage.removeItem("ethiomarket_remember_identifier");
                window.localStorage.removeItem("ethiomarket_saved_identifier");
            }

            const credential = identifier.includes("@")
                ? { email: identifier, password }
                : { phone: identifier, password };

            const { data, error: loginError } =
                await supabase.auth.signInWithPassword(credential);

            if (loginError) throw loginError;

            if (!data.user) {
                throw new Error("Login failed. Please try again.");
            }

            navigate(redirectTo, { replace: true });
        } catch (err) {
            console.error("Login error:", err);
            setError(
                err.message || "Unable to sign in. Please try again."
            );
        } finally {
            setLoading(false);
        }
    }

    // Browse-only guest mode. This does not create a Supabase account.
    function handleGuestLogin() {
        setError("");
        setGuestLoading(true);
        continueAsGuest();
        navigate("/", { replace: true });
        setGuestLoading(false);
    }

    if (user) {
        return (
            <div className="auth-page">
                <EmeraldBackground intensity="strong" />
                <div className="auth-card">
                    Already signed in.{" "}
                    <Link to="/">Home</Link>
                </div>
            </div>
        );
    }

    return (
        <div className="auth-page">
            {/* Procedural emerald background: CSS/Framer layer plus the
                capability-gated React Three Fiber scene. Both layers stay
                pointer-events:none behind the form. */}
            <EmeraldBackground intensity="strong" />
            <Suspense fallback={null}>
                <Aurora3D />
            </Suspense>
            <div className="auth-card">

                {/* Brand */}
                <div className="auth-brand">
                    <div className="auth-logo">EM</div>
                    <span>ETHIOPIAN MARKETPLACE</span>
                </div>

                {/* Heading */}
                <div className="auth-heading">
                    <h1>Welcome to EthioMarket</h1>
                    <p>Sign in to continue exploring the marketplace.</p>
                </div>

                {/* Error */}
                {(error || loginPrompt) && (
                    <div className="auth-error">
                        {error || loginPrompt}
                    </div>
                )}

                {/* Member login */}
                <form
                    onSubmit={handleLogin}
                    className="auth-form"
                >
                    <label>
                        Email or phone

                        <div className="auth-input">
                            <Mail size={19} />

                            <input
                                type="text"
                                placeholder="you@example.com or +251912345678"
                                value={form.identifier}
                                onChange={(e) =>
                                    update("identifier", e.target.value)
                                }
                                autoComplete="username"
                                required
                            />
                        </div>
                    </label>

                    <label>
                        Password

                        <div className="auth-input">
                            <Lock size={19} />

                            <input
                                type={showPassword ? "text" : "password"}
                                placeholder="Enter your password"
                                value={form.password}
                                onChange={(e) =>
                                    update("password", e.target.value)
                                }
                                autoComplete="current-password"
                                required
                            />
                            <button
                                type="button"
                                className="auth-password-toggle"
                                onClick={() => setShowPassword((visible) => !visible)}
                                aria-label={showPassword ? "Hide password" : "Show password"}
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </label>

                    <button
                        type="submit"
                        className="primary-button auth-submit"
                        disabled={loading || guestLoading}
                    >
                        <LogIn size={19} />

                        {loading ? "Signing in..." : "Sign in"}
                    </button>
                </form>

                <div className="auth-remember-row">
                    <label>
                        <input
                            type="checkbox"
                            checked={rememberMe}
                            onChange={(event) => setRememberMe(event.target.checked)}
                        />
                        Remember my identifier
                    </label>
                    <Link to="/forgot-password">Forgot password?</Link>
                </div>

                {/* Registration link */}
                <div className="auth-footer">
                    <p>
                        Don't have an account?{" "}
                        <Link to="/register">Create account</Link>
                    </p>
                </div>

                {/* Guest divider */}
                <div className="auth-divider">
                    <span>OR</span>
                </div>

                {/* Guest login */}
                <button
                    type="button"
                    className="auth-guest-button"
                    onClick={handleGuestLogin}
                    disabled={loading || guestLoading}
                >
                    <UserRound size={19} />

                    {guestLoading
                        ? "Opening..."
                        : "Continue as Guest"}
                </button>

                {/* Back link */}
                <div className="auth-footer">
                    <Link to="/">
                        Back to marketplace
                    </Link>
                </div>

            </div>
        </div>
    );
}
