
import { Link, NavLink } from "react-router-dom";

import {
    Home,
    ShoppingBag,
    Users,
    BriefcaseBusiness,
    Building2,
    UserRound,
    Heart,
    UsersRound,
    BellRing,
    ShieldCheck,
    ChevronRight,
    X,
    ClipboardList,
    Settings,
    FolderKanban,
    BarChart2,
    Camera,
    MessageCircle,
    Bell,
} from "lucide-react";

import useAuth from "../hooks/useAuth";
import "./Sidebar.css";

export default function Sidebar({ onClose }) {
    const { user, profile, isStaff } = useAuth();

    const fullName =
        profile?.full_name ||
        user?.user_metadata?.full_name ||
        "Marketplace Member";

    const avatar =
        profile?.avatar_path ||
        user?.user_metadata?.avatar_url ||
        null;

    const initial = fullName.charAt(0).toUpperCase();

    // MAIN MARKETPLACE NAVIGATION
    const marketplaceLinks = [
        {
            label: "Home",
            path: "/",
            icon: Home,
            end: true,
        },
        {
            label: "PhotoScroll",
            path: "/photoscroll",
            icon: Camera,
        },
        {
            label: "Products",
            path: "/products",
            icon: ShoppingBag,
        },
        {
            label: "Workers",
            path: "/workers",
            icon: Users,
        },
        {
            label: "Daily Work",
            path: "/jobs",
            icon: BriefcaseBusiness,
        },
        {
            label: "Career Jobs",
            path: "/job-opportunities",
            icon: Building2,
        },
        {
            label: "Portfolios",
            path: "/portfolios",
            icon: FolderKanban,
        },
    ];

    // ACCOUNT NAVIGATION
    const accountLinks = [
        {
            label: "My Profile",
            path: user?.id ? `/profile/${user.id}` : "/profile",
            icon: UserRound,
            end: true,
        },
        {
            label: "Messages",
            path: "/messages",
            icon: MessageCircle,
        },
        {
            label: "Notifications",
            path: "/account/notifications",
            icon: Bell,
        },
        {
            label: "Following Feed",
            path: "/following",
            icon: UsersRound,
        },
        {
            label: "Followers",
            path: "/followers",
            icon: UserRound,
        },
        {
            label: "Job Alerts",
            path: "/job-alerts",
            icon: BellRing,
        },
        {
            label: "My Products",
            path: "/account/products",
            icon: ShoppingBag,
        },
        {
            label: "My Daily Work",
            path: "/account/daily-work",
            icon: ClipboardList,
        },
        {
            label: "My Jobs",
            path: "/account/jobs",
            icon: BriefcaseBusiness,
        },
        {
            label: "My Job Opportunities",
            path: "/account/job-opportunities",
            icon: Building2,
        },
        {
            label: "My Favorites",
            path: "/account/favorites",
            icon: Heart,
        },
        {
            label: "Settings",
            path: "/account/settings",
            icon: Settings,
        },
        {
            label: "Analytics",
            path: "/account/analytics",
            icon: BarChart2,
        },
    ];

    // RENDER NAVIGATION LINKS
    const renderLinks = (links) =>
        links.map((item) => {
            const Icon = item.icon;

            return (
                <NavLink
                    key={item.path}
                    to={item.path}
                    end={Boolean(item.end)}
                    onClick={onClose}
                    className={({ isActive }) =>
                        `sidebar-link ${isActive ? "active" : ""}`
                    }
                >
                    <span className="sidebar-link-icon">
                        <Icon size={19} strokeWidth={1.9} />
                    </span>

                    <span className="sidebar-link-label">
                        {item.label}
                    </span>

                    <ChevronRight
                        className="sidebar-link-arrow"
                        size={15}
                    />
                </NavLink>
            );
        });

    return (
        <aside className="sidebar">

            {/* SIDEBAR HEADER */}
            <div className="sidebar-header">
                {onClose && (
                    <button
                        type="button"
                        className="sidebar-close"
                        onClick={onClose}
                        aria-label="Close sidebar"
                    >
                        <X size={21} />
                    </button>
                )}
            </div>

            {/* USER INFORMATION */}
            {user && (
                <div className="sidebar-user-card">
                    <div className="sidebar-user-avatar">
                        <span>{initial}</span>

                        {avatar && (
                            <img
                                src={avatar}
                                alt={fullName}
                                onError={(event) => {
                                    event.currentTarget.style.display = "none";
                                }}
                            />
                        )}
                    </div>

                    <div className="sidebar-user-info">
                        <h3 title={fullName}>{fullName}</h3>

                        <p>
                            {isStaff
                                ? "Administrator"
                                : "Marketplace Member"}
                        </p>
                    </div>
                </div>
            )}

            {/* NAVIGATION */}
            <nav className="sidebar-navigation">

                {/* MARKETPLACE */}
                <section className="sidebar-section">
                    <h4 className="sidebar-heading">
                        MARKETPLACE
                    </h4>

                    <div className="sidebar-nav">
                        {renderLinks(marketplaceLinks)}
                    </div>
                </section>

                {/* MY ACCOUNT */}
                {user && (
                    <section className="sidebar-section">
                        <h4 className="sidebar-heading">
                            MY ACCOUNT
                        </h4>

                        <div className="sidebar-nav">
                            {renderLinks(accountLinks)}
                        </div>
                    </section>
                )}

                {/* MANAGEMENT */}
                {user && isStaff && (
                    <section className="sidebar-section">
                        <h4 className="sidebar-heading">
                            MANAGEMENT
                        </h4>

                        <div className="sidebar-nav">
                            <NavLink
                                to="/admin"
                                onClick={onClose}
                                className={({ isActive }) =>
                                    `sidebar-link ${isActive ? "active" : ""}`
                                }
                            >
                                <span className="sidebar-link-icon">
                                    <ShieldCheck
                                        size={19}
                                        strokeWidth={1.9}
                                    />
                                </span>

                                <span className="sidebar-link-label">
                                    Administration
                                </span>

                                <ChevronRight
                                    className="sidebar-link-arrow"
                                    size={15}
                                />
                            </NavLink>
                        </div>
                    </section>
                )}
            </nav>

            {/* SIDEBAR FOOTER */}
            <div className="sidebar-footer">
                <p>
                    Your marketplace for products,
                    services and opportunities.
                </p>

                <span className="sidebar-version">
                    Connect <span>•</span> Trade <span>•</span> Grow
                </span>
            </div>
        </aside>
    );
}
