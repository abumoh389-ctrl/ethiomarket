
import { useEffect, useState } from "react";
import {
    UserRound,
    Eye,
    Bell,
    LockKeyhole,
    Globe,
    LogOut,
    Palette,
    ChevronRight,
    ArrowLeft,
    Save,
} from "lucide-react";

import { supabase } from "../services/supabase";
import useAuth from "../hooks/useAuth";
import useLanguage from "../context/LanguageContext";

import "./Settings.css";

const categories = [
    { id: "account", key: "account", icon: UserRound },
    { id: "privacy", key: "privacy", icon: Eye },
    { id: "notifications", key: "notifications", icon: Bell },
    { id: "security", key: "security", icon: LockKeyhole },
    { id: "language", key: "languageRegion", icon: Globe },
    { id: "appearance", key: "appearance", icon: Palette },
    { id: "logout", key: "logout", icon: LogOut },
];

const defaults = {
    profile_visibility: "public",
    phone_visibility: "on_request",
    location_visibility: true,
    online_status_visibility: true,
    allow_messages_from: "everyone",
    new_messages: true,
    product_inquiries: true,
    job_applications: true,
    job_updates: true,
    // Notification preferences
    notify_followers: true,
    notify_likes: true,
    notify_followed_posts: true,
    notify_portfolio_updates: true,
    notify_completed_projects: true,
    notify_daily_jobs: true,
    notify_organization_jobs: true,
    notify_messages: true,
    notify_reviews: true,
};

export default function Settings() {
    const { user } = useAuth();
    const { language, changeLanguage, t } = useLanguage();

    const [active, setActive] = useState(null);

    const [profile, setProfile] = useState({
        full_name: "",
    });

    const [settings, setSettings] = useState(defaults);
    const [password, setPassword] = useState("");

    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState("");
    const [messageType, setMessageType] = useState("");
    const [theme, setTheme] = useState(
        () => window.localStorage.getItem("ethiomarket_theme") || "light"
    );
    const [reduceMotion, setReduceMotion] = useState(
        () => window.localStorage.getItem("ethiomarket_reduce_motion") === "true"
    );

    // LOAD PROFILE AND SETTINGS
    useEffect(() => {
        if (user) {
            loadSettings();
        }
    }, [user]);

    useEffect(() => {
        window.localStorage.setItem("ethiomarket_theme", theme);
        document.documentElement.dataset.theme = theme;
    }, [theme]);

    useEffect(() => {
        window.localStorage.setItem(
            "ethiomarket_reduce_motion",
            String(reduceMotion)
        );
        document.documentElement.dataset.reduceMotion =
            reduceMotion ? "true" : "false";
    }, [reduceMotion]);

    async function loadSettings() {
        setMessage("");

        const { data: profileData, error: profileError } =
            await supabase
                .from("profiles")
                .select("full_name")
                .eq("id", user.id)
                .single();

        if (profileError) {
            showMessage(profileError.message, "error");
            return;
        }

        setProfile({
            full_name: profileData.full_name || "",
        });

        const { data: settingsData, error: settingsError } =
            await supabase
                .from("user_settings")
                .select("*")
                .eq("user_id", user.id)
                .maybeSingle();

        if (settingsError) {
            showMessage(settingsError.message, "error");
            return;
        }

        if (settingsData) {
            setSettings({
                ...defaults,
                ...settingsData,
            });
        }
    }

    // MESSAGE
    function showMessage(text, type = "success") {
        setMessage(text);
        setMessageType(type);
    }

    // UPDATE SETTING VALUE
    function updateSetting(name, value) {
        setSettings(previous => ({
            ...previous,
            [name]: value,
        }));
    }

    // SAVE ACCOUNT
    async function saveProfile() {
        if (!profile.full_name.trim()) {
            showMessage("Please enter your full name.", "error");
            return;
        }

        setSaving(true);
        setMessage("");

        const { error } = await supabase
            .from("profiles")
            .update({
                full_name: profile.full_name.trim(),
            })
            .eq("id", user.id);

        if (error) {
            showMessage(error.message, "error");
        } else {
            showMessage(t("accountSaved"));
        }

        setSaving(false);
    }

    // SAVE PRIVACY AND NOTIFICATION SETTINGS
    async function savePreferences() {
        setSaving(true);
        setMessage("");

        const { error } = await supabase
            .from("user_settings")
            .upsert(
                {
                    user_id: user.id,
                    ...settings,
                },
                {
                    onConflict: "user_id",
                }
            );

        if (error) {
            showMessage(error.message, "error");
        } else {
            showMessage(t("settingsSaved"));
        }

        setSaving(false);
    }

    // SAVE LANGUAGE
    async function saveLanguage(value) {
        setSaving(true);
        setMessage("");

        const { error } = await changeLanguage(value);

        if (error) {
            showMessage(error.message, "error");
        } else {
            showMessage(
                value === "am"
                    ? "ቋንቋው ተቀይሯል።"
                    : "Language changed successfully."
            );
        }

        setSaving(false);
    }

    // CHANGE PASSWORD
    async function changePassword() {
        if (password.length < 6) {
            showMessage(t("passwordRequired"), "error");
            return;
        }

        setSaving(true);
        setMessage("");

        const { error } = await supabase.auth.updateUser({
            password: password,
        });

        if (error) {
            showMessage(error.message, "error");
        } else {
            showMessage(t("passwordUpdated"));
            setPassword("");
        }

        setSaving(false);
    }

    // LOGOUT
    async function logout() {
        const { error } = await supabase.auth.signOut();

        if (error) {
            showMessage(error.message, "error");
        }
    }

    // TOGGLE COMPONENT
    function toggle(name, label) {
        return (
            <label className="setting-toggle" key={name}>
                <span>{t(label)}</span>

                <input
                    type="checkbox"
                    checked={Boolean(settings[name])}
                    onChange={event =>
                        updateSetting(name, event.target.checked)
                    }
                />
            </label>
        );
    }

    // SELECT COMPONENT
    function selectSetting(name, label, options) {
        return (
            <label className="setting-field" key={name}>
                <span>{t(label)}</span>

                <select
                    value={settings[name]}
                    onChange={event =>
                        updateSetting(name, event.target.value)
                    }
                >
                    {options.map(option => (
                        <option
                            key={option.value}
                            value={option.value}
                        >
                            {t(option.label)}
                        </option>
                    ))}
                </select>
            </label>
        );
    }

    if (!user) {
        return (
            <main className="settings-page">
                {t("loginRequired")}
            </main>
        );
    }

    // SETTINGS CATEGORY HOME
    if (!active) {
        return (
            <main className="settings-page">
                <div className="settings-home">

                    <h2>{t("settings")}</h2>

                    <p>{t("manageSettings")}</p>

                    <div className="settings-category-list">
                        {categories.map(item => {
                            const Icon = item.icon;

                            return (
                                <button
                                    className="settings-category"
                                    key={item.id}
                                    onClick={() =>
                                        item.id === "logout"
                                            ? logout()
                                            : setActive(item.id)
                                    }
                                >
                                    <Icon size={21} />

                                    <span>{t(item.key)}</span>

                                    <ChevronRight size={19} />
                                </button>
                            );
                        })}
                    </div>

                </div>
            </main>
        );
    }

    const currentCategory = categories.find(
        item => item.id === active
    );

    // CATEGORY CONTENT
    return (
        <main className="settings-page">

            <section className="settings-content">

                {/* BACK BUTTON */}

                <button
                    className="settings-back"
                    onClick={() => {
                        setActive(null);
                        setMessage("");
                    }}
                >
                    <ArrowLeft size={18} />

                    {t("backSettings")}
                </button>

                <h2>{t(currentCategory?.key)}</h2>

                <p className="settings-email">
                    {user.email}
                </p>

                {/* ACCOUNT */}

                {active === "account" && (
                    <>
                        <label className="setting-field">
                            <span>{t("fullName")}</span>

                            <input
                                type="text"
                                value={profile.full_name}
                                onChange={event =>
                                    setProfile(previous => ({
                                        ...previous,
                                        full_name: event.target.value,
                                    }))
                                }
                                placeholder={t("fullName")}
                            />
                        </label>

                        <label className="setting-field">
                            <span>{t("email")}</span>

                            <input
                                type="email"
                                value={user.email || ""}
                                disabled
                            />
                        </label>

                        <button
                            className="settings-save"
                            onClick={saveProfile}
                            disabled={saving}
                        >
                            <Save size={17} />

                            {t("saveChanges")}
                        </button>
                    </>
                )}

                {/* PRIVACY */}

                {active === "privacy" && (
                    <>
                        {selectSetting(
                            "profile_visibility",
                            "profileVisibility",
                            [
                                {
                                    value: "public",
                                    label: "public",
                                },
                                {
                                    value: "private",
                                    label: "private",
                                },
                            ]
                        )}

                        {selectSetting(
                            "phone_visibility",
                            "phoneVisibility",
                            [
                                {
                                    value: "public",
                                    label: "public",
                                },
                                {
                                    value: "on_request",
                                    label: "onRequest",
                                },
                                {
                                    value: "private",
                                    label: "private",
                                },
                            ]
                        )}

                        {selectSetting(
                            "allow_messages_from",
                            "whoCanMessage",
                            [
                                {
                                    value: "everyone",
                                    label: "everyone",
                                },
                                {
                                    value: "verified",
                                    label: "verifiedUsers",
                                },
                                {
                                    value: "nobody",
                                    label: "nobody",
                                },
                            ]
                        )}

                        {toggle(
                            "location_visibility",
                            "showLocation"
                        )}

                        {toggle(
                            "online_status_visibility",
                            "showOnline"
                        )}

                        <button
                            className="settings-save"
                            onClick={savePreferences}
                            disabled={saving}
                        >
                            <Save size={17} />

                            {t("saveChanges")}
                        </button>
                    </>
                )}

                {/* NOTIFICATIONS */}

                {active === "notifications" && (
                    <>
                        {toggle(
                            "new_messages",
                            "newMessages"
                        )}

                        {toggle(
                            "product_inquiries",
                            "productInquiries"
                        )}

                        {toggle(
                            "job_applications",
                            "jobApplications"
                        )}

                        {toggle(
                            "job_updates",
                            "jobUpdates"
                        )}

                        {/* NOTIFICATION PREFERENCES */}

                        <h3 className="settings-section-heading">
                            Notification Preferences
                        </h3>

                        <label className="setting-toggle">
                            <span>New followers</span>
                            <input
                                type="checkbox"
                                checked={Boolean(settings.notify_followers)}
                                onChange={event => updateSetting("notify_followers", event.target.checked)}
                            />
                        </label>

                        <label className="setting-toggle">
                            <span>Likes on my posts</span>
                            <input
                                type="checkbox"
                                checked={Boolean(settings.notify_likes)}
                                onChange={event => updateSetting("notify_likes", event.target.checked)}
                            />
                        </label>

                        <label className="setting-toggle">
                            <span>New posts from people I follow</span>
                            <input
                                type="checkbox"
                                checked={Boolean(settings.notify_followed_posts)}
                                onChange={event => updateSetting("notify_followed_posts", event.target.checked)}
                            />
                        </label>

                        <label className="setting-toggle">
                            <span>Portfolio updates</span>
                            <input
                                type="checkbox"
                                checked={Boolean(settings.notify_portfolio_updates)}
                                onChange={event => updateSetting("notify_portfolio_updates", event.target.checked)}
                            />
                        </label>

                        <label className="setting-toggle">
                            <span>Completed project notifications</span>
                            <input
                                type="checkbox"
                                checked={Boolean(settings.notify_completed_projects)}
                                onChange={event => updateSetting("notify_completed_projects", event.target.checked)}
                            />
                        </label>

                        <label className="setting-toggle">
                            <span>Daily job alerts</span>
                            <input
                                type="checkbox"
                                checked={Boolean(settings.notify_daily_jobs)}
                                onChange={event => updateSetting("notify_daily_jobs", event.target.checked)}
                            />
                        </label>

                        <label className="setting-toggle">
                            <span>Organization job alerts</span>
                            <input
                                type="checkbox"
                                checked={Boolean(settings.notify_organization_jobs)}
                                onChange={event => updateSetting("notify_organization_jobs", event.target.checked)}
                            />
                        </label>

                        <label className="setting-toggle">
                            <span>Direct messages</span>
                            <input
                                type="checkbox"
                                checked={Boolean(settings.notify_messages)}
                                onChange={event => updateSetting("notify_messages", event.target.checked)}
                            />
                        </label>

                        <label className="setting-toggle">
                            <span>Reviews and ratings</span>
                            <input
                                type="checkbox"
                                checked={Boolean(settings.notify_reviews)}
                                onChange={event => updateSetting("notify_reviews", event.target.checked)}
                            />
                        </label>

                        <button
                            className="settings-save"
                            onClick={savePreferences}
                            disabled={saving}
                        >
                            <Save size={17} />

                            {t("saveChanges")}
                        </button>
                    </>
                )}

                {/* SECURITY */}

                {active === "security" && (
                    <>
                        <label className="setting-field">
                            <span>{t("newPassword")}</span>

                            <input
                                type="password"
                                value={password}
                                onChange={event =>
                                    setPassword(event.target.value)
                                }
                                placeholder={t("newPassword")}
                            />
                        </label>

                        <button
                            className="settings-save"
                            onClick={changePassword}
                            disabled={saving}
                        >
                            <LockKeyhole size={17} />

                            {t("updatePassword")}
                        </button>

                        <button
                            className="settings-logout"
                            onClick={logout}
                        >
                            <LogOut size={17} />

                            {t("logout")}
                        </button>
                    </>
                )}

                {/* LANGUAGE */}

                {active === "language" && (
                    <>
                        <label className="setting-field">
                            <span>{t("applicationLanguage")}</span>

                            <select
                                value={language}
                                disabled={saving}
                                onChange={event =>
                                    saveLanguage(event.target.value)
                                }
                            >
                                <option value="en">
                                    English
                                </option>

                                <option value="am">
                                    አማርኛ
                                </option>
                            </select>
                        </label>
                    </>
                )}

                {active === "appearance" && (
                    <>
                        <label className="setting-field">
                            <span>{t("appearance")}</span>
                            <select
                                value={theme}
                                onChange={(event) => setTheme(event.target.value)}
                            >
                                <option value="light">{t("light")}</option>
                                <option value="dark">{t("dark")}</option>
                            </select>
                        </label>

                        <label className="setting-toggle">
                            <span>{t("reduceMotion")}</span>
                            <input
                                type="checkbox"
                                checked={reduceMotion}
                                onChange={(event) => setReduceMotion(event.target.checked)}
                            />
                        </label>

                        <button
                            className="settings-save"
                            type="button"
                            onClick={() => showMessage("Appearance preferences saved locally.")}
                        >
                            <Save size={17} />
                            {t("saveChanges")}
                        </button>
                    </>
                )}

                {/* SUCCESS OR ERROR MESSAGE */}

                {message && (
                    <p
                        className={`settings-message ${messageType === "error"
                            ? "error"
                            : "success"
                            }`}
                    >
                        {message}
                    </p>
                )}

            </section>
        </main>
    );
}
