import "./Login.css";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Mail, ArrowLeft, Send } from "lucide-react";
import { supabase } from "../../services/supabase";
import AuthAurora from "../../components/auth/AuthAurora";

export default function ForgotPassword() {
    const [email, setEmail] = useState("");
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    async function handleSubmit(event) {
        event.preventDefault();
        setError("");
        setMessage("");

        const cleanEmail = email.trim();

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            setError("Please enter a valid email address.");
            return;
        }

        setLoading(true);

        try {
            const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
                redirectTo: `${window.location.origin}/reset-password`,
            });

            if (resetError) throw resetError;

            setMessage("If an account exists for this email, a password reset link has been sent.");
        } catch (resetError) {
            setError(resetError.message || "Unable to send the reset link. Please try again.");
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
                    <h1>Forgot password</h1>
                    <p>Enter your email and we will send a secure reset link.</p>
                </div>

                {error && <div className="auth-error" role="alert">{error}</div>}
                {message && <div className="auth-success" role="status">{message}</div>}

                <form onSubmit={handleSubmit} className="auth-form">
                    <label>
                        Email address
                        <div className="auth-input">
                            <Mail size={19} />
                            <input
                                type="email"
                                value={email}
                                onChange={(event) => setEmail(event.target.value)}
                                placeholder="you@example.com"
                                autoComplete="email"
                                required
                            />
                        </div>
                    </label>

                    <button type="submit" className="primary-button auth-submit" disabled={loading}>
                        <Send size={18} />
                        {loading ? "Sending..." : "Send reset link"}
                    </button>
                </form>

                <div className="auth-footer">
                    <Link to="/login"><ArrowLeft size={16} /> Back to sign in</Link>
                </div>
            </div>
        </div>
    );
}
