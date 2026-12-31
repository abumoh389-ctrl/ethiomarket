
import "./Login.css";

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../../services/supabase";
import useAuth from "../../hooks/useAuth";
import AuthAurora from "../../components/auth/AuthAurora";

import {
    User,
    Phone,
    Mail,
    Lock,
    UserPlus,
    ShieldCheck,
    ArrowLeft,
    Eye,
    EyeOff,
} from "lucide-react";

export default function Register() {
    const navigate = useNavigate();
    const { user } = useAuth();

    const [form, setForm] = useState({
        full_name: "",
        email: "",
        phone: "",
        password: "",
        confirmPassword: "",
    });

    const [otp, setOtp] = useState("");
    const [verificationStep, setVerificationStep] = useState(false);

    const [loading, setLoading] = useState(false);
    const [resending, setResending] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    function update(field, value) {
        setForm((previous) => ({
            ...previous,
            [field]: value,
        }));
    }

    // STEP 1: Register account and send email verification.
    async function handleSubmit(e) {
        e.preventDefault();

        setError("");
        setSuccess("");

        const fullName = form.full_name.trim();
        const email = form.email.trim();
        const phone = form.phone.trim();
        const password = form.password;

        if (fullName.length < 2) {
            setError("Please enter your full name.");
            return;
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            setError("Please enter a valid email address.");
            return;
        }

        if (phone && !/^\+2519\d{8}$/.test(phone)) {
            setError(
                "Enter a valid Ethiopian phone number, for example +251912345678."
            );
            return;
        }

        if (password.length < 8) {
            setError("Password must be at least 8 characters.");
            return;
        }

        if (password !== form.confirmPassword) {
            setError("Passwords do not match.");
            return;
        }

        setLoading(true);

        try {
            const { data, error: signUpError } =
                await supabase.auth.signUp({
                    email,
                    password,
                    options: {
                        data: {
                            full_name: fullName,
                            phone: phone || null,
                        },
                        emailRedirectTo: `${window.location.origin}/login`,
                    },
                });

            if (signUpError) {
                throw signUpError;
            }

            if (data.session) {
                navigate("/", { replace: true });
                return;
            }

            if (data.user) {
                setVerificationStep(true);

                setSuccess(
                    "Check your email for a verification link before signing in."
                );
            } else {
                setError(
                    "Registration did not return a user. Please try again."
                );
            }
        } catch (err) {
            console.error("Registration error:", err);

            const networkFailure =
                err?.name === "AuthRetryableFetchError" ||
                /failed to fetch|network|certificate|err_cert/i.test(err?.message || "");

            setError(
                networkFailure
                    ? "Registration could not reach Supabase. Check the browser connection and try again. Do not retry until the certificate/network error is resolved."
                    : err.message || "Registration failed. Please try again."
            );
        } finally {
            setLoading(false);
        }
    }

    // STEP 2: Verify SMS OTP.
    async function handleVerifyOtp(e) {
        e.preventDefault();

        setError("");
        setSuccess("");

        const token = otp.trim();

        if (!/^\d{6}$/.test(token)) {
            setError("Enter the 6-digit SMS verification code.");
            return;
        }

        setLoading(true);

        try {
            const { data, error: verifyError } =
                await supabase.auth.verifyOtp({
                    phone: form.phone.trim(),
                    token,
                    type: "sms",
                });

            if (verifyError) {
                throw verifyError;
            }

            if (!data.session) {
                throw new Error(
                    "Verification completed, but no login session was returned. Please sign in."
                );
            }

            setSuccess("Phone verified successfully!");

            navigate("/", { replace: true });
        } catch (err) {
            console.error("OTP verification error:", err);

            setError(
                err.message ||
                "Invalid or expired verification code."
            );
        } finally {
            setLoading(false);
        }
    }

    // STEP 3: Resend SMS OTP.
    async function handleResendOtp() {
        setError("");
        setSuccess("");
        setResending(true);

        try {
            const { error: resendError } =
                await supabase.auth.resend({
                    type: "signup",
                    email: form.email.trim(),
                });

            if (resendError) {
                throw resendError;
            }

            setSuccess("A new verification email has been sent.");
            setOtp("");
        } catch (err) {
            console.error("Resend OTP error:", err);

            setError(
                err.message || "Unable to resend verification code."
            );
        } finally {
            setResending(false);
        }
    }

    // Allow anonymous visitors to register.
    // Do not block a guest session from opening registration.
    if (user && !user.is_anonymous) {
        return (
            <div className="auth-page">
                Already registered. <Link to="/">Home</Link>
            </div>
        );
    }

    return (
        <div className="auth-page">
            <AuthAurora />
            <div className="auth-card">

                {/* Brand */}
                <div className="auth-brand">
                    <div className="auth-logo">EM</div>
                    <span>ETHIOPIAN MARKETPLACE</span>
                </div>

                {/* Heading */}
                <div className="auth-heading">
                    <h1>
                        {verificationStep
                            ? "Verify your email"
                            : "Create account"}
                    </h1>

                    <p>
                        {verificationStep
                            ? `Open the verification link sent to ${form.email}.`
                            : "Join EthioMarket today."}
                    </p>
                </div>

                {/* Error */}
                {error && (
                    <div className="auth-error" role="alert">
                        {error}
                    </div>
                )}

                {/* Success */}
                {success && (
                    <div className="auth-success" role="status">
                        {success}
                    </div>
                )}

                {!verificationStep ? (
                    /* REGISTRATION FORM */
                    <form
                        onSubmit={handleSubmit}
                        className="auth-form"
                    >
                        <label>
                            Full name

                            <div className="auth-input">
                                <User size={19} />

                                <input
                                    type="text"
                                    placeholder="Your full name"
                                    value={form.full_name}
                                    onChange={(e) =>
                                        update(
                                            "full_name",
                                            e.target.value
                                        )
                                    }
                                    autoComplete="name"
                                    required
                                />
                            </div>
                        </label>

                        <label>
                            Email address

                            <div className="auth-input">
                                <Mail size={19} />

                                <input
                                    type="email"
                                    placeholder="you@example.com"
                                    value={form.email}
                                    onChange={(e) =>
                                        update("email", e.target.value)
                                    }
                                    autoComplete="email"
                                    required
                                />
                            </div>
                        </label>

                        <label>
                            Phone number <span>(optional)</span>

                            <div className="auth-input">
                                <Phone size={19} />

                                <input
                                    type="tel"
                                    placeholder="+251912345678"
                                    value={form.phone}
                                    onChange={(e) =>
                                        update("phone", e.target.value)
                                    }
                                    autoComplete="tel"
                                />
                            </div>
                        </label>

                        <label>
                            Password

                            <div className="auth-input">
                                <Lock size={19} />

                                <input
                                    type={showPassword ? "text" : "password"}
                                    placeholder="At least 8 characters"
                                    value={form.password}
                                    onChange={(e) =>
                                        update(
                                            "password",
                                            e.target.value
                                        )
                                    }
                                    autoComplete="new-password"
                                    minLength={8}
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

                        <label>
                            Confirm password

                            <div className="auth-input">
                                <Lock size={19} />

                                <input
                                    type={showConfirmPassword ? "text" : "password"}
                                    placeholder="Confirm password"
                                    value={form.confirmPassword}
                                    onChange={(e) =>
                                        update(
                                            "confirmPassword",
                                            e.target.value
                                        )
                                    }
                                    autoComplete="new-password"
                                    required
                                />
                                <button
                                    type="button"
                                    className="auth-password-toggle"
                                    onClick={() => setShowConfirmPassword((visible) => !visible)}
                                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                                >
                                    {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </label>

                        <button
                            type="submit"
                            className="primary-button auth-submit"
                            disabled={loading}
                        >
                            <UserPlus size={19} />

                            {loading
                                ? "Creating account..."
                                : "Create account"}
                        </button>
                    </form>
                ) : (
                    <div className="auth-form">
                        <div className="auth-success" role="status">
                            <ShieldCheck size={20} />
                            <span>Check your email and open the verification link.</span>
                        </div>

                        <button
                            type="button"
                            className="primary-button auth-submit"
                            onClick={handleResendOtp}
                            disabled={resending || loading}
                        >
                            {resending
                                ? "Sending..."
                                : "Resend verification email"}
                        </button>

                        <button
                            type="button"
                            className="auth-back-button"
                            onClick={() => {
                                setVerificationStep(false);
                                setOtp("");
                                setError("");
                                setSuccess("");
                            }}
                        >
                            <ArrowLeft size={16} />
                            Back to registration
                        </button>

                        <Link
                            to="/login"
                            className="primary-button auth-submit"
                        >
                            Go to sign in
                        </Link>
                    </div>
                )}

                {/* Footer */}
                <div className="auth-footer">
                    {!verificationStep && (
                        <p>
                            Already registered?{" "}
                            <Link to="/login">Sign in</Link>
                        </p>
                    )}

                    <Link to="/">
                        Back to marketplace
                    </Link>
                </div>
            </div>
        </div>
    );
}
