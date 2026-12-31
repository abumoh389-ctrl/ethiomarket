
import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";

import {
    Store,
    Menu,
    X,
    LogOut,
} from "lucide-react";

import useAuth from "../hooks/useAuth";
import useLanguage from "../context/LanguageContext";

import "./Navbar.css";

export default function Navbar() {
    const { user, signOut } = useAuth();
    const { language, changeLanguage } = useLanguage();
    const navigate = useNavigate();

    const [menuOpen, setMenuOpen] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);
    const [postMenuOpen, setPostMenuOpen] = useState(false);

    // CLOSE MOBILE MENU
    const closeMenu = () => {
        setMenuOpen(false);
    };

    // LOGOUT
    const handleLogout = async () => {
        if (loggingOut) return;

        try {
            setLoggingOut(true);

            const result = await signOut();

            if (result?.error) {
                throw result.error;
            }

            closeMenu();

            navigate("/login", {
                replace: true,
            });
        } catch (error) {
            console.error("Logout failed:", error);

            window.alert(
                error.message || "Unable to sign out. Please try again."
            );
        } finally {
            setLoggingOut(false);
        }
    };

    return (
        <header className="navbar">
            <div className="navbar-inner">

                {/* BRAND */}
                <Link
                    to="/"
                    className="navbar-brand"
                    onClick={closeMenu}
                >
                    <span className="navbar-brand-icon">
                        <Store size={23} strokeWidth={2.2} />
                    </span>

                    <span className="navbar-brand-name">
                        Ethio<span>Market</span>
                    </span>
                </Link>

                {/* MOBILE MENU BUTTON */}
                <button
                    type="button"
                    className="navbar-mobile-toggle"
                    onClick={() => setMenuOpen((previous) => !previous)}
                    aria-label={
                        menuOpen
                            ? "Close navigation"
                            : "Open navigation"
                    }
                    aria-expanded={menuOpen}
                    aria-controls="navbar-navigation"
                >
                    {menuOpen ? (
                        <X size={23} />
                    ) : (
                        <Menu size={23} />
                    )}
                </button>

                {/* NAVIGATION */}
                <nav
                    id="navbar-navigation"
                    className={`navbar-navigation ${menuOpen ? "open" : ""
                        }`}
                >

                    <select
                        className="navbar-language"
                        value={language}
                        onChange={(event) => changeLanguage(event.target.value)}
                        aria-label="Language"
                    >
                        <option value="en">English</option>
                        <option value="am">አማርኛ</option>
                    </select>

                    {/* POST AN AD */}
                    <div className="navbar-post-menu">
                        <button
                            type="button"
                            className="navbar-post-ad"
                            onClick={() => setPostMenuOpen((open) => !open)}
                            aria-expanded={postMenuOpen}
                        >
                            <span className="navbar-post-ad-icon">+</span>
                            <span className="navbar-post-ad-text">
                                <strong>{language === "am" ? "ለጥፍ" : "Post"}</strong>
                                <small>{language === "am" ? "ማስታወቂያ አስገባ" : "Create marketplace post"}</small>
                            </span>
                        </button>

                        {postMenuOpen && (
                            <div className="navbar-post-dropdown">
                                {[
                                    ["product", "Product", "ምርት"],
                                    ["worker", "Worker service", "የሥራ አገልግሎት"],
                                    ["daily-job", "Daily work", "ዕለታዊ ሥራ"],
                                    ["job", "Organization job", "የድርጅት ሥራ"],
                                    ["portfolio", "Portfolio project", "የሥራ ፖርትፎሊዮ"],
                                ].map(([type, label, amharic]) => (
                                    <Link
                                        key={type}
                                        to={type === "portfolio" ? "/portfolio/create" : `/post-job?type=${type}`}
                                        onClick={() => {
                                            setPostMenuOpen(false);
                                            closeMenu();
                                        }}
                                    >
                                        <Store size={16} />
                                        <span>{language === "am" ? amharic : label}</span>
                                    </Link>
                                ))}
                            </div>
                        )}
                    </div>

                    {user ? (
                        <div className="navbar-user-actions">
                            {/* LOGOUT (Portfolios, PhotoScroll, Notifications, Messages, Admin live in Sidebar) */}
                            <button
                                type="button"
                                className="navbar-action-link navbar-logout"
                                onClick={handleLogout}
                                disabled={loggingOut}
                                title="Sign out"
                            >
                                <LogOut size={19} />

                                <span>
                                    {loggingOut
                                        ? "Signing out..."
                                        : "Logout"}
                                </span>
                            </button>
                        </div>
                    ) : (
                        /* GUEST ACTIONS */
                        <div className="navbar-auth-actions">
                            <Link
                                to="/login"
                                className="navbar-signin"
                                onClick={closeMenu}
                            >
                                Sign in
                            </Link>

                            <Link
                                to="/register"
                                className="navbar-register"
                                onClick={closeMenu}
                            >
                                Create account
                            </Link>
                        </div>
                    )}
                </nav>
            </div>
        </header>
    );
}
