
import { Link } from "react-router-dom";

import {
    ShoppingBag,
    BriefcaseBusiness,
    Heart,
    Image,
    Save,
    Trash2,
} from "lucide-react";

export default function ProfileSections({
    tab,
    profile,
    user,
    form,
    updateField,
    saveProfile,
    saving,
    products = [],
    jobs = [],
    favorites = [],
    portfolio = [],
    removeFavorite,
    formatPrice,
    onChange,
}) {
    if (tab === "overview") {
        return (
            <section className="content-panel">
                <span className="section-eyebrow">ACCOUNT OVERVIEW</span>

                <h2>Welcome, {profile?.full_name || "Member"}</h2>

                <p>Here is a summary of your marketplace account.</p>

                <div className="profile-overview-stats">
                    {[
                        ["products", ShoppingBag, products.length, "My products"],
                        ["jobs", BriefcaseBusiness, jobs.length, "My jobs"],
                        ["favorites", Heart, favorites.length, "Favorites"],
                        ["portfolio", Image, portfolio.length, "Portfolio images"],
                    ].map(([id, Icon, count, label]) => (
                        <button
                            type="button"
                            key={id}
                            onClick={() => onChange?.(id)}
                        >
                            <Icon size={23} />
                            <strong>{count}</strong>
                            <span>{label}</span>
                        </button>
                    ))}
                </div>

                <div className="profile-overview-section">
                    <h3>Account information</h3>

                    {[
                        ["Full name", profile?.full_name],
                        ["Email address", user?.email],
                        [
                            "Location",
                            [profile?.city, profile?.region]
                                .filter(Boolean)
                                .join(", "),
                        ],
                    ].map(([label, value]) => (
                        <div className="profile-overview-row" key={label}>
                            <span>{label}</span>
                            <strong>{value || "Not added"}</strong>
                        </div>
                    ))}
                </div>
            </section>
        );
    }

    if (tab === "personal") {
        return (
            <section className="content-panel">
                <h2>Personal information</h2>

                <p>Update your name and personal details.</p>

                <form className="form-stack" onSubmit={saveProfile}>
                    <label>
                        Full name *
                        <input
                            required
                            maxLength={100}
                            value={form.full_name}
                            onChange={(e) =>
                                updateField("full_name", e.target.value)
                            }
                        />
                    </label>

                    <label>
                        Email address
                        <input disabled value={user?.email || ""} />
                    </label>

                    <label>
                        About me
                        <textarea
                            rows={4}
                            maxLength={1000}
                            value={form.bio}
                            onChange={(e) =>
                                updateField("bio", e.target.value)
                            }
                            placeholder="Write a short introduction..."
                        />
                    </label>

                    <div className="form-grid">
                        <label>
                            Region
                            <input
                                value={form.region}
                                onChange={(e) =>
                                    updateField("region", e.target.value)
                                }
                            />
                        </label>

                        <label>
                            City
                            <input
                                value={form.city}
                                onChange={(e) =>
                                    updateField("city", e.target.value)
                                }
                            />
                        </label>
                    </div>

                    <label>
                        Preferred language
                        <select
                            value={form.language}
                            onChange={(e) =>
                                updateField("language", e.target.value)
                            }
                        >
                            <option value="en">English</option>
                            <option value="am">አማርኛ</option>
                        </select>
                    </label>

                    <button className="primary-button" disabled={saving}>
                        <Save size={18} />
                        {saving ? "Saving..." : "Save profile"}
                    </button>
                </form>
            </section>
        );
    }

    if (tab === "products") {
        return (
            <section className="content-panel">
                <h2>My products ({products.length})</h2>

                {products.length ? (
                    <div className="profile-list">
                        {products.map((item) => (
                            <div className="profile-list-item" key={item.id}>
                                <div>
                                    <strong>{item.title}</strong>
                                    <span>{formatPrice(item.price_etb)}</span>
                                    <span>
                                        Availability: {item.availability}
                                    </span>
                                </div>

                                <div>
                                    <span className="status-pill">
                                        {item.moderation_status}
                                    </span>

                                    {item.rejection_reason && (
                                        <p>Reason: {item.rejection_reason}</p>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="empty-profile-state">
                        <ShoppingBag size={32} />
                        <h3>No products yet</h3>
                        <p>You have not published any products.</p>

                        <Link to="/post" className="primary-button">
                            Post a product
                        </Link>
                    </div>
                )}
            </section>
        );
    }

    if (tab === "jobs") {
        return (
            <section className="content-panel">
                <h2>My jobs ({jobs.length})</h2>

                {jobs.length ? (
                    <div className="profile-list">
                        {jobs.map((item) => (
                            <div className="profile-list-item" key={item.id}>
                                <div>
                                    <strong>{item.title}</strong>
                                    <span>{item.job_status}</span>
                                </div>

                                <span className="status-pill">
                                    {item.moderation_status}
                                </span>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="empty-profile-state">
                        <BriefcaseBusiness size={32} />
                        <h3>No jobs yet</h3>
                        <p>You have not posted any jobs.</p>

                        <Link to="/post-job" className="primary-button">
                            Post a job
                        </Link>
                    </div>
                )}
            </section>
        );
    }

    if (tab === "favorites") {
        return (
            <section className="content-panel">
                <h2>My favorites ({favorites.length})</h2>

                {favorites.length ? (
                    <div className="profile-list">
                        {favorites.map((item) => (
                            <div className="profile-list-item" key={item.id}>
                                <div>
                                    <strong>
                                        {item.product_id
                                            ? "Saved product"
                                            : item.worker_profile_id
                                                ? "Saved worker"
                                                : item.service_id
                                                    ? "Saved service"
                                                    : item.job_id
                                                        ? "Saved job"
                                                        : "Saved item"}
                                    </strong>

                                    <span>Favorite</span>
                                </div>

                                <button
                                    type="button"
                                    className="danger-text-button"
                                    onClick={() => removeFavorite(item)}
                                >
                                    <Trash2 size={15} />
                                    Remove
                                </button>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="empty-profile-state">
                        <Heart size={32} />
                        <h3>No favorites yet</h3>
                        <p>You have not saved any favorites yet.</p>
                    </div>
                )}
            </section>
        );
    }

    return null;
}
