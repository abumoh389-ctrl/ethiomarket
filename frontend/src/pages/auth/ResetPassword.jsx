import "./Login.css";
import { useEffect, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { Lock, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { supabase } from "../../services/supabase";
import AuthAurora from "../../components/auth/AuthAurora";

export default function ResetPassword() {
    const navigate = useNavigate();
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [ready, setReady] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    useEffect(() => {
        let active = true;

        supabase.auth.getSession().then(({ data, error: sessionError }) => {
            if (!active) return;

            if (sessionError || !data.session) {
                setError("This password reset link is invalid or has expired.");
                setReady(false);
                return;
            }

            setReady(true);
        });

        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
            if (event === "PASSWORD_RECOVERY" && session) {
                setReady(true);
                setError("");
            }
        });

        return () => {
            active = false;
            subscription.unsubscribe();
        };
    }, []);

    async function handleSubmit(event) {
        event.preventDefault();
        setError("");
        setSuccess("");

        if (password.length < 8) {
            setError("Password must be at least 8 characters.");
            return;
        }

        if (password !== confirmPassword) {
            setError("Passwords do not match.");
            return;
        }

        setLoading(true);

        try {
            const { error: updateError } = await supabase.auth.updateUser({ password });
            if (updateError) throw updateError;

            setSuccess("Password updated successfully.");
            window.setTimeout(() => navigate("/login", { replace: true }), 1200);
        } catch (updateError) {
            setError(updateError.message || "Unable to update the password.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="auth-page">
            <AuthAurora />
            <div className="auth-card">
                <div className="auth-brand">
                    <div className="auth-logo">EM</div>
                    <span>ETHIOPIAN MARKETPLACE</span>
                </div>

                <div className="auth-heading">
                    <h1>Reset password</h1>
                    <p>Choose a new password for your account.</p>
                </div>

                {error && <div className="auth-error" role="alert">{error}</div>}
                {success && <div className="auth-success" role="status">{success}</div>}

                {ready && (
                    <form onSubmit={handleSubmit} className="auth-form">
                        <label>
                            New password
                            <div className="auth-input">
                                <Lock size={19} />
                                <input
                                    type={showPassword ? "text" : "password"}
                                    value={password}
                                    onChange={(event) => setPassword(event.target.value)}
                                    minLength={8}
                                    autoComplete="new-password"
                                    required
                                />
                                <button type="button" className="auth-password-toggle" onClick={() => setShowPassword((visible) => !visible)}>
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </label>

                        <label>
                            Confirm new password
                            <div className="auth-input">
                                <Lock size={19} />
                                <input
                                    type={showConfirmPassword ? "text" : "password"}
                                    value={confirmPassword}
                                    onChange={(event) => setConfirmPassword(event.target.value)}
                                    minLength={8}
                                    autoComplete="new-password"
                                    required
                                />
                                <button type="button" className="auth-password-toggle" onClick={() => setShowConfirmPassword((visible) => !visible)}>
                                    {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </label>

                        <button type="submit" className="primary-button auth-submit" disabled={loading}>
                            <ShieldCheck size={18} />
                            {loading ? "Updating..." : "Update password"}
                        </button>
                    </form>
                )}

                <div className="auth-footer">
                    <Link to="/login">Back to sign in</Link>
                </div>
            </div>
        </div>
    );
}
