
import {
    Settings,
    ChevronRight,
    RefreshCw,
} from "lucide-react";

export default function ProfileSidebar({
    items = [],
    active,
    onChange,
    onRefresh,
}) {
    return (
        <aside className="content-panel profile-settings-menu">
            <div className="profile-menu-heading">
                <Settings size={19} />
                <h3>Account settings</h3>
            </div>

            <nav className="profile-settings-nav">
                {items.map((item) => {
                    const {
                        id,
                        label,
                        description,
                        icon: Icon,
                        count,
                    } = item;

                    const isActive = active === id;

                    return (
                        <button
                            type="button"
                            key={id}
                            className={`profile-settings-link ${isActive ? "active" : ""}`}
                            onClick={() => onChange(id)}
                            aria-current={isActive ? "page" : undefined}
                            style={{
                                width: "100%",
                                display: "flex",
                                alignItems: "center",
                                gap: 12,
                                padding: 13,
                                border: 0,
                                borderRadius: 10,
                                textAlign: "left",
                                cursor: "pointer",
                                background: isActive ? "#e9f6ef" : "transparent",
                                color: isActive ? "#16834b" : "inherit",
                                marginBottom: 5,
                            }}
                        >
                            {Icon && <Icon size={19} />}

                            <span style={{ flex: 1, minWidth: 0 }}>
                                <strong style={{ display: "block", fontSize: 14 }}>
                                    {label}
                                </strong>

                                {description && (
                                    <small style={{ opacity: 0.7 }}>
                                        {description}
                                    </small>
                                )}
                            </span>

                            {count !== undefined && (
                                <span className="profile-menu-count">
                                    {count}
                                </span>
                            )}

                            <ChevronRight size={16} />
                        </button>
                    );
                })}
            </nav>

            <div className="profile-menu-footer">
                <button
                    type="button"
                    className="secondary-button"
                    onClick={onRefresh}
                    style={{
                        width: "100%",
                        justifyContent: "center",
                    }}
                >
                    <RefreshCw size={16} />
                    Refresh account
                </button>
            </div>
        </aside>
    );
}
