
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
    UserRound,
    Eye,
    Bell,
    LockKeyhole,
    LogOut,
    ChevronRight,
    ArrowLeft,
    Save,
    ShieldCheck,
    Camera,
    ImagePlus,
    Trash2,
    Mail,
    AtSign,
    Settings,
    CheckCircle,
    XCircle,
    Loader2,
} from "lucide-react";

import {
    supabase,
    uploadPrivateFile,
    getSignedImage,
} from "../services/supabase";

import useAuth from "../hooks/useAuth";
import useUsername from "../hooks/useUsername";

import "./Profile.css";

// ============================================
// SETTINGS CATEGORIES
// ============================================

const categories = [
    {
        id: "account",
        label: "Account",
        icon: UserRound,
    },
    {
        id: "privacy",
        label: "Privacy",
        icon: Eye,
    },
    {
        id: "notifications",
        label: "Notifications",
        icon: Bell,
    },
    {
        id: "security",
        label: "Security",
        icon: LockKeyhole,
    },
    {
        id: "logout",
        label: "Logout",
        icon: LogOut,
    },
];

// ============================================
// DEFAULT SETTINGS
// ============================================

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
};

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

const ALLOWED_IMAGE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
];

// ============================================
// MAIN PROFILE COMPONENT
// ============================================

export default function Profile() {
    const { user } = useAuth();
    const navigate = useNavigate();

    // Username availability/claim
    const { checkAvailability, claimUsername, checking, claiming, lastResult } = useUsername();
    const [usernameInput, setUsernameInput] = useState("");

    const fileInputRef = useRef(null);
    const coverInputRef = useRef(null);
    const previewUrlRef = useRef(null);
    const coverPreviewUrlRef = useRef(null);

    const [active, setActive] = useState(null);

    // PROFILE DATA
    const [profile, setProfile] = useState({
        full_name: "",
        username: "",
        bio: "",
        is_verified: false,
        avatar_path: null,
    });

    // PRIVACY AND NOTIFICATION SETTINGS
    const [settings, setSettings] = useState(defaults);

    // PROFILE IMAGE
    const [avatarUrl, setAvatarUrl] = useState("");
    const [selectedAvatar, setSelectedAvatar] = useState(null);
    const [coverUrl, setCoverUrl] = useState("");
    const [selectedCover, setSelectedCover] = useState(null);

    // SECURITY
    const [password, setPassword] = useState("");

    // LOADING
    const [saving, setSaving] = useState(false);
    const [loading, setLoading] = useState(true);

    // MESSAGES
    const [message, setMessage] = useState("");
    const [messageType, setMessageType] = useState("");

    // ============================================
    // SHOW MESSAGE
    // ============================================

    function showMessage(text, type = "success") {
        setMessage(text);
        setMessageType(type);
    }

    // ============================================
    // LOAD PROFILE AND SETTINGS
    // ============================================

    useEffect(() => {
        let activeRequest = true;

        async function loadSettings() {
            if (!user?.id) {
                setLoading(false);
                return;
            }

            setLoading(true);
            setMessage("");

            try {
                // LOAD PROFILE
                const {
                    data: profileData,
                    error: profileError,
                } = await supabase
                    .from("profiles")
                    .select("*")
                    .eq("id", user.id)
                    .maybeSingle();

                if (profileError) throw profileError;

                if (!activeRequest) return;

                if (profileData) {
                    setProfile({
                        full_name: profileData.full_name || "",
                        username: profileData.username || "",
                        bio: profileData.bio || "",
                        is_verified: Boolean(
                            profileData.is_verified
                        ),
                        avatar_path:
                            profileData.avatar_path || null,
                    });

                    setUsernameInput(profileData.username || "");

                    if (profileData.avatar_path) {
                        const imageUrl = await getSignedImage(
                            "avatars",
                            profileData.avatar_path
                        );

                        if (!activeRequest) return;

                        setAvatarUrl(imageUrl || "");
                    } else {
                        setAvatarUrl("");
                    }
                }

                // LOAD USER SETTINGS
                const {
                    data: settingsData,
                    error: settingsError,
                } = await supabase
                    .from("user_settings")
                    .select("*")
                    .eq("user_id", user.id)
                    .maybeSingle();

                if (settingsError) throw settingsError;

                if (!activeRequest) return;

                setSettings({
                    ...defaults,
                    ...(settingsData || {}),
                });
            } catch (error) {
                if (activeRequest) {
                    console.error(
                        "Profile loading error:",
                        error
                    );

                    showMessage(
                        error.message || "Could not load your profile.",
                        "error"
                    );
                }
            } finally {
                if (activeRequest) {
                    setLoading(false);
                }
            }
        }

        loadSettings();

        return () => {
            activeRequest = false;

            if (previewUrlRef.current) {
                URL.revokeObjectURL(previewUrlRef.current);
                previewUrlRef.current = null;
            }
            if (coverPreviewUrlRef.current) {
                URL.revokeObjectURL(coverPreviewUrlRef.current);
                coverPreviewUrlRef.current = null;
            }
        };
    }, [user?.id]);

    // ============================================
    // UPDATE PROFILE
    // ============================================

    function updateProfile(name, value) {
        setProfile((previous) => ({
            ...previous,
            [name]: value,
        }));
    }

    // ============================================
    // UPDATE SETTINGS
    // ============================================

    function updateSetting(name, value) {
        setSettings((previous) => ({
            ...previous,
            [name]: value,
        }));
    }

    // ============================================
    // SELECT PROFILE PHOTO
    // ============================================

    function handleAvatarSelect(event) {
        const file = event.target.files?.[0];

        if (!file) return;
        event.target.value = "";

        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
            showMessage(
                "Choose a JPEG, JPG, PNG, or WebP image file.",
                "error"
            );

            event.target.value = "";
            return;
        }

        if (file.size > MAX_IMAGE_SIZE) {
            showMessage(
                "Photo must be 5 MB or smaller.",
                "error"
            );

            event.target.value = "";
            return;
        }

        // Remove previous preview.
        if (previewUrlRef.current) {
            URL.revokeObjectURL(previewUrlRef.current);
        }

        const preview = URL.createObjectURL(file);

        previewUrlRef.current = preview;

        setSelectedAvatar(file);
        setAvatarUrl(preview);

        setMessage("");
    }

    function removeAvatar() {
        if (profile.avatar_path) {
            deleteAvatar();
        } else {
            cancelAvatarPreview();
        }
    }

    async function saveAvatar() {
        if (saving || !selectedAvatar) return;

        setSaving(true);
        setMessage("");

        let uploadedPath = null;
        let profileUpdated = false;

        try {
            const newPath = await uploadPrivateFile("avatars", selectedAvatar);
            uploadedPath = newPath;

            const { error: updateError } = await supabase
                .from("profiles")
                .update({ avatar_path: newPath })
                .eq("id", user.id);

            if (updateError) throw updateError;
            profileUpdated = true;

            const previousPath = profile.avatar_path;
            setProfile((current) => ({ ...current, avatar_path: newPath }));
            setSelectedAvatar(null);

            if (previewUrlRef.current) {
                URL.revokeObjectURL(previewUrlRef.current);
                previewUrlRef.current = null;
            }

            const signedUrl = await getSignedImage("avatars", newPath);
            setAvatarUrl(signedUrl || "");

            if (fileInputRef.current) fileInputRef.current.value = "";

            if (previousPath && previousPath !== newPath) {
                const { error: removeError } = await supabase.storage
                    .from("avatars")
                    .remove([previousPath]);

                if (removeError) {
                    console.error("Previous profile photo cleanup error:", removeError);
                }
            }

            showMessage("Profile photo saved.");
        } catch (error) {
            console.error("Profile photo save error:", error);

            if (uploadedPath && !profileUpdated) {
                const { error: cleanupError } = await supabase.storage
                    .from("avatars")
                    .remove([uploadedPath]);
                if (cleanupError) {
                    console.error("Unreferenced profile photo cleanup error:", cleanupError);
                }
            }

            showMessage(error.message || "Could not save the profile photo.", "error");
        } finally {
            setSaving(false);
        }
    }

    async function cancelAvatarPreview() {
        if (previewUrlRef.current) {
            URL.revokeObjectURL(previewUrlRef.current);
            previewUrlRef.current = null;
        }
        setSelectedAvatar(null);
        if (profile.avatar_path) {
            setAvatarUrl(await getSignedImage("avatars", profile.avatar_path) || "");
        } else {
            setAvatarUrl("");
        }
        if (fileInputRef.current) fileInputRef.current.value = "";
    }

    function handleCoverSelect(event) {
        const file = event.target.files?.[0];
        if (!file) return;

        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
            showMessage("Please select a JPG, PNG, or WebP cover image.", "error");
            event.target.value = "";
            return;
        }

        if (file.size > MAX_IMAGE_SIZE) {
            showMessage("Cover image must be smaller than 5 MB.", "error");
            event.target.value = "";
            return;
        }

        if (coverPreviewUrlRef.current) {
            URL.revokeObjectURL(coverPreviewUrlRef.current);
        }

        const preview = URL.createObjectURL(file);
        coverPreviewUrlRef.current = preview;
        setSelectedCover(file);
        setCoverUrl(preview);
        setMessage("");
    }

    function cancelCoverPreview() {
        if (coverPreviewUrlRef.current) {
            URL.revokeObjectURL(coverPreviewUrlRef.current);
            coverPreviewUrlRef.current = null;
        }
        setSelectedCover(null);
        setCoverUrl("");
        if (coverInputRef.current) coverInputRef.current.value = "";
    }

    // ============================================
    // DELETE PROFILE PHOTO
    // ============================================

    async function deleteAvatar() {
        if (saving) return;

        if (!profile.avatar_path && !selectedAvatar) {
            showMessage(
                "No profile photo to delete.",
                "error"
            );
            return;
        }

        const confirmed = window.confirm(
            "Are you sure you want to delete your profile photo?"
        );

        if (!confirmed) return;

        setSaving(true);
        setMessage("");

        try {
            const previousPath = profile.avatar_path;

            // First update database.
            const {
                error: updateError,
            } = await supabase
                .from("profiles")
                .update({
                    avatar_path: null,
                })
                .eq("id", user.id);

            if (updateError) throw updateError;

            // Then remove the previous image.
            if (previousPath) {
                const {
                    error: storageError,
                } = await supabase.storage
                    .from("avatars")
                    .remove([previousPath]);

                if (storageError) {
                    console.error(
                        "Profile image cleanup error:",
                        storageError
                    );
                }
            }

            // Revoke preview if available.
            if (previewUrlRef.current) {
                URL.revokeObjectURL(previewUrlRef.current);
                previewUrlRef.current = null;
            }

            setProfile((previous) => ({
                ...previous,
                avatar_path: null,
            }));

            setSelectedAvatar(null);
            setAvatarUrl("");

            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }

            showMessage(
                "Profile photo deleted successfully."
            );
        } catch (error) {
            console.error("Photo deletion error:", error);

            showMessage(
                error.message || "Could not delete profile photo.",
                "error"
            );
        } finally {
            setSaving(false);
        }
    }

    // ============================================
    // SAVE PROFILE AND PHOTO
    // ============================================

    async function saveProfile() {
        if (saving) return;

        if (!profile.full_name.trim()) {
            showMessage(
                "Please enter your full name.",
                "error"
            );
            return;
        }

        const rawUsername = (profile.username || usernameInput || "")
            .trim()
            .toLowerCase()
            .replace(/^@/, "");

        if (rawUsername && !/^[a-z0-9_]{3,30}$/.test(rawUsername)) {
            showMessage(
                "Username must be 3–30 characters and contain only lowercase letters, numbers, and underscores.",
                "error"
            );
            return;
        }

        setSaving(true);
        setMessage("");

        let uploadedPath = null;
        let profileUpdated = false;

        try {
            let avatarPath = profile.avatar_path;

            // UPLOAD NEW PHOTO
            if (selectedAvatar) {
                avatarPath = await uploadPrivateFile(
                    "avatars",
                    selectedAvatar
                );

                uploadedPath = avatarPath;
            }

            // UPDATE PROFILE
            const updatePayload = {
                full_name: profile.full_name.trim(),
                bio: profile.bio.trim(),
                avatar_path: avatarPath,
            };
            if (rawUsername) {
                updatePayload.username = rawUsername;
            }

            const {
                error: updateError,
            } = await supabase
                .from("profiles")
                .update(updatePayload)
                .eq("id", user.id);

            if (updateError) {
                if (updateError.code === "23505") {
                    throw new Error(
                        "This username is already taken. Please choose another username."
                    );
                }

                throw updateError;
            }

            profileUpdated = true;

            // REMOVE OLD IMAGE AFTER SUCCESSFUL UPDATE
            if (
                selectedAvatar &&
                profile.avatar_path &&
                profile.avatar_path !== avatarPath
            ) {
                const {
                    error: removeError,
                } = await supabase.storage
                    .from("avatars")
                    .remove([profile.avatar_path]);

                if (removeError) {
                    console.error(
                        "Old profile image cleanup error:",
                        removeError
                    );
                }
            }

            setProfile((previous) => ({
                ...previous,
                username,
                avatar_path: avatarPath,
            }));

            setSelectedAvatar(null);

            if (previewUrlRef.current) {
                URL.revokeObjectURL(previewUrlRef.current);
                previewUrlRef.current = null;
            }

            if (avatarPath) {
                const newImageUrl = await getSignedImage(
                    "avatars",
                    avatarPath
                );

                setAvatarUrl(newImageUrl || "");
            } else {
                setAvatarUrl("");
            }

            if (fileInputRef.current) {
                fileInputRef.current.value = "";
            }

            showMessage(
                "Profile updated successfully."
            );
        } catch (error) {
            console.error("Profile update error:", error);

            // Clean up newly uploaded image only when
            // the profile update did not succeed.
            if (uploadedPath && !profileUpdated) {
                await supabase.storage
                    .from("avatars")
                    .remove([uploadedPath]);
            }

            showMessage(
                error.message || "Could not update profile.",
                "error"
            );
        } finally {
            setSaving(false);
        }
    }

    // ============================================
    // SAVE PRIVACY AND NOTIFICATION SETTINGS
    // ============================================

    async function savePreferences() {
        if (saving) return;

        setSaving(true);
        setMessage("");

        try {
            const {
                error: settingsError,
            } = await supabase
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

            if (settingsError) throw settingsError;

            showMessage(
                "Settings saved successfully."
            );
        } catch (error) {
            console.error("Settings save error:", error);

            showMessage(
                error.message || "Could not save settings.",
                "error"
            );
        } finally {
            setSaving(false);
        }
    }

    // ============================================
    // CHANGE PASSWORD
    // ============================================

    async function changePassword() {
        if (saving) return;

        if (password.length < 6) {
            showMessage(
                "Password must contain at least 6 characters.",
                "error"
            );
            return;
        }

        setSaving(true);
        setMessage("");

        try {
            const {
                error: passwordError,
            } = await supabase.auth.updateUser({
                password,
            });

            if (passwordError) throw passwordError;

            setPassword("");

            showMessage(
                "Password updated successfully."
            );
        } catch (error) {
            console.error("Password update error:", error);

            showMessage(
                error.message || "Could not update password.",
                "error"
            );
        } finally {
            setSaving(false);
        }
    }

    // ============================================
    // LOGOUT
    // ============================================

    async function logout() {
        const confirmed = window.confirm(
            "Are you sure you want to log out?"
        );

        if (!confirmed) return;

        const { error } = await supabase.auth.signOut();

        if (error) {
            showMessage(error.message, "error");
        }
    }

    // ============================================
    // TOGGLE SETTINGS
    // ============================================

    function toggle(name, label) {
        return (
            <label className="setting-toggle" key={name}>
                <span>{label}</span>

                <input
                    type="checkbox"
                    checked={Boolean(settings[name])}
                    onChange={(event) =>
                        updateSetting(
                            name,
                            event.target.checked
                        )
                    }
                />
            </label>
        );
    }

    // ============================================
    // SELECT SETTINGS
    // ============================================

    function selectSetting(name, label, options) {
        return (
            <label className="setting-field" key={name}>
                <span>{label}</span>

                <select
                    value={settings[name]}
                    onChange={(event) =>
                        updateSetting(
                            name,
                            event.target.value
                        )
                    }
                >
                    {options.map((option) => (
                        <option
                            key={option.value}
                            value={option.value}
                        >
                            {option.label}
                        </option>
                    ))}
                </select>
            </label>
        );
    }

    // ============================================
    // PROFILE COMPLETION
    // ============================================

    const completedFields = [
        profile.full_name,
        profile.username,
        user?.email,
        profile.bio,
        profile.avatar_path || selectedAvatar,
    ];

    const completion = Math.round(
        (
            completedFields.filter(Boolean).length /
            completedFields.length
        ) * 100
    );

    // ============================================
    // LOGIN REQUIRED
    // ============================================

    if (!user) {
        return (
            <main className="settings-page">
                <div className="settings-empty">
                    <UserRound size={40} />
                    <h2>Please log in</h2>
                    <p>
                        Log in to manage your account settings.
                    </p>
                </div>
            </main>
        );
    }

    // ============================================
    // LOADING
    // ============================================

    if (loading) {
        return (
            <main className="settings-page">
                <div className="settings-loading">
                    <div className="settings-loader" />
                    <p>Loading your profile...</p>
                </div>
            </main>
        );
    }

    const currentCategory = categories.find(
        (item) => item.id === active
    );

    // ============================================
    // MAIN UI
    // ============================================

    return (
        <main className="settings-page">
            <div className="profile-settings-layout">

                {/* =================================
                    PROFILE OVERVIEW
                ================================== */}

                <section className="profile-summary">

                    <div className="profile-avatar">
                        {avatarUrl ? (
                            <img
                                src={avatarUrl}
                                alt="Profile"
                            />
                        ) : (
                            <UserRound size={42} />
                        )}
                    </div>

                    <h2>
                        {profile.full_name || "Your name"}
                    </h2>

                    <p className="profile-username">
                        <AtSign size={14} />
                        {profile.username || "username_not_set"}
                    </p>

                    <p>{user.email}</p>

                    {profile.is_verified && (
                        <span className="profile-verified">
                            <ShieldCheck size={16} />
                            Verified member
                        </span>
                    )}

                    {/* PROFILE COMPLETION */}

                    <div className="profile-completion">
                        <div className="completion-heading">
                            <span>Profile completion</span>
                            <strong>{completion}%</strong>
                        </div>

                        <div className="completion-track">
                            <div
                                className="completion-progress"
                                style={{
                                    width: `${completion}%`,
                                }}
                            />
                        </div>
                    </div>

                    <button
                        type="button"
                        className="profile-edit-button"
                        onClick={() => {
                            setActive("account");
                            setMessage("");
                        }}
                    >
                        <UserRound size={17} />
                        Edit profile
                    </button>
                </section>

                {/* =================================
                    SETTINGS HOME
                ================================== */}

                {!active && (
                    <section className="settings-home">
                        <h2>Settings</h2>

                        <p>
                            Manage your account and preferences.
                        </p>

                        <div className="settings-category-list">
                            {categories.map((item) => {
                                const Icon = item.icon;

                                return (
                                    <button
                                        type="button"
                                        className={`settings-category ${item.id === "logout"
                                            ? "logout-category"
                                            : ""
                                            }`}
                                        key={item.id}
                                        onClick={() =>
                                            item.id === "logout"
                                                ? logout()
                                                : setActive(item.id)
                                        }
                                    >
                                        <Icon size={21} />

                                        <span>{item.label}</span>

                                        <ChevronRight size={19} />
                                    </button>
                                );
                            })}
                        </div>
                        <button
                            type="button"
                            className="profile-settings-bottom-link"
                            onClick={() => navigate("/account/settings")}
                        >
                            <Settings size={19} />
                            <span>
                                <strong>Settings</strong>
                                <small>Language, appearance, privacy and notifications</small>
                            </span>
                            <ChevronRight size={18} />
                        </button>
                    </section>
                )}

                {/* =================================
                    SETTINGS DETAILS
                ================================== */}

                {active && (
                    <section className="settings-content">

                        <button
                            type="button"
                            className="settings-back"
                            onClick={() => {
                                setActive(null);
                                setMessage("");
                            }}
                        >
                            <ArrowLeft size={18} />
                            Back to settings
                        </button>

                        <h2>
                            {currentCategory?.label || "Settings"}
                        </h2>

                        <p className="settings-email">
                            {user.email}
                        </p>

                        {/* =================================
                            ACCOUNT SETTINGS
                        ================================== */}

                        {active === "account" && (
                            <>
                                {/* PROFILE PHOTO */}

                                <div className="account-photo-section">
                                    <button
                                        type="button"
                                        className="account-photo account-photo-picker"
                                        onClick={() => fileInputRef.current?.click()}
                                        aria-label={selectedAvatar ? "Choose a different profile photo" : "Choose a profile photo"}
                                        disabled={saving}
                                    >
                                        {avatarUrl ? (
                                            <img src={avatarUrl} alt="" />
                                        ) : (
                                            <UserRound size={42} aria-hidden="true" />
                                        )}
                                        <span className="account-photo-camera" aria-hidden="true">
                                            <Camera size={16} />
                                        </span>
                                    </button>

                                    <div className="account-photo-actions">
                                        <strong>Profile photo</strong>

                                        <p>
                                            {selectedAvatar
                                                ? "Preview only — save the photo to apply it to your profile."
                                                : "Choose a photo from your device. JPEG, PNG or WebP, up to 5 MB."}
                                        </p>

                                        <div className="photo-buttons">

                                            <button
                                                type="button"
                                                className="photo-upload-button"
                                                onClick={() =>
                                                    fileInputRef.current?.click()
                                                }
                                                disabled={saving}
                                            >
                                                <ImagePlus size={16} />
                                                {avatarUrl ? "Change photo" : "Upload photo"}
                                            </button>

                                            {selectedAvatar && (
                                                <>
                                                    <button
                                                        type="button"
                                                        className="photo-save-button"
                                                        onClick={saveAvatar}
                                                        disabled={saving}
                                                    >
                                                        <Save size={16} />
                                                        {saving ? "Saving…" : "Save photo"}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="photo-delete-button"
                                                        onClick={cancelAvatarPreview}
                                                        disabled={saving}
                                                    >
                                                        Cancel preview
                                                    </button>
                                                </>
                                            )}

                                            {(profile.avatar_path || selectedAvatar) && (
                                                <button
                                                    type="button"
                                                    className="photo-delete-button"
                                                    onClick={removeAvatar}
                                                    disabled={saving}
                                                >
                                                    <Trash2 size={16} />
                                                    Remove photo
                                                </button>
                                            )}
                                        </div>

                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                            hidden
                                            onChange={handleAvatarSelect}
                                            aria-label="Select a profile photo"
                                        />
                                    </div>
                                </div>

                                <div className="account-cover-section">
                                    <div className="account-cover-preview">
                                        {coverUrl ? (
                                            <img src={coverUrl} alt="Profile cover preview" />
                                        ) : (
                                            <span>Profile cover preview</span>
                                        )}
                                    </div>
                                    <div className="account-photo-actions">
                                        <strong>Profile cover</strong>
                                        <p>JPG, PNG or WebP. Maximum 5 MB. Preview is stored only in this browser session.</p>
                                        <div className="photo-buttons">
                                            <button
                                                type="button"
                                                className="photo-upload-button"
                                                onClick={() => coverInputRef.current?.click()}
                                            >
                                                <Camera size={16} />
                                                Change cover
                                            </button>
                                            {selectedCover && (
                                                <button type="button" className="photo-delete-button" onClick={cancelCoverPreview}>
                                                    <Trash2 size={16} />
                                                    Cancel preview
                                                </button>
                                            )}
                                        </div>
                                        <input
                                            ref={coverInputRef}
                                            type="file"
                                            accept="image/jpeg,image/png,image/webp"
                                            hidden
                                            onChange={handleCoverSelect}
                                        />
                                    </div>
                                </div>

                                {/* FULL NAME */}

                                <label className="setting-field">
                                    <span>Full name</span>

                                    <input
                                        type="text"
                                        value={profile.full_name}
                                        onChange={(event) =>
                                            updateProfile(
                                                "full_name",
                                                event.target.value
                                            )
                                        }
                                        placeholder="Enter your full name"
                                        maxLength={100}
                                    />
                                </label>

                                {/* USERNAME */}

                                <div className="setting-field">
                                    <span>
                                        <AtSign size={15} aria-hidden="true" />
                                        Username
                                    </span>

                                    {profile.username && (
                                        <small className="profile-current-username">
                                            Current: @{profile.username}
                                        </small>
                                    )}

                                    <div className="profile-username-row">
                                        <input
                                            id="profile-username-input"
                                            type="text"
                                            value={usernameInput}
                                            onChange={(event) => {
                                                const val = event.target.value
                                                    .toLowerCase()
                                                    .replace(/^@/, "")
                                                    .replace(/[^a-z0-9_]/g, "");
                                                setUsernameInput(val);
                                                checkAvailability(val);
                                            }}
                                            placeholder="e.g. abebe_m"
                                            minLength={3}
                                            maxLength={20}
                                            aria-describedby="profile-username-hint profile-username-status"
                                        />

                                        <span
                                            id="profile-username-status"
                                            className="profile-username-indicator"
                                            aria-live="polite"
                                        >
                                            {checking && <Loader2 size={14} className="profile-username-spin" aria-label="Checking availability" />}
                                            {!checking && lastResult?.available === true && (
                                                <CheckCircle size={14} className="profile-username-available" aria-label="Username available" />
                                            )}
                                            {!checking && lastResult?.available === false && (
                                                <XCircle size={14} className="profile-username-taken" aria-label="Username not available" />
                                            )}
                                        </span>

                                        <button
                                            type="button"
                                            className="profile-username-claim"
                                            disabled={
                                                claiming ||
                                                checking ||
                                                !lastResult?.available ||
                                                usernameInput === profile.username
                                            }
                                            aria-label="Claim this username"
                                            onClick={async () => {
                                                const result = await claimUsername(usernameInput);
                                                if (result?.username) {
                                                    setProfile((prev) => ({ ...prev, username: result.username }));
                                                    setUsernameInput(result.username);
                                                    showMessage("Username @" + result.username + " claimed.");
                                                } else {
                                                    showMessage("Could not claim username.", "error");
                                                }
                                            }}
                                        >
                                            {claiming ? "Claiming…" : "Claim"}
                                        </button>
                                    </div>

                                    {!checking && lastResult?.reason && (
                                        <small className="profile-username-reason" role="alert">
                                            {lastResult.reason}
                                        </small>
                                    )}

                                    <small id="profile-username-hint">
                                        Your unique public handle. Use 3–20 letters, numbers, or underscores.
                                    </small>
                                </div>

                                {/* BIO */}

                                <label className="setting-field">
                                    <span>Bio</span>

                                    <textarea
                                        value={profile.bio}
                                        onChange={(event) =>
                                            updateProfile(
                                                "bio",
                                                event.target.value
                                            )
                                        }
                                        placeholder="Write something about yourself"
                                        rows={4}
                                        maxLength={500}
                                    />
                                </label>

                                {/* EMAIL */}

                                <label className="setting-field">
                                    <span>
                                        <Mail size={15} />
                                        Email address
                                    </span>

                                    <input
                                        type="email"
                                        value={user.email || ""}
                                        disabled
                                    />
                                </label>

                                {/* SAVE PROFILE */}

                                <button
                                    type="button"
                                    className="settings-save"
                                    onClick={saveProfile}
                                    disabled={saving}
                                >
                                    <Save size={17} />

                                    {saving
                                        ? "Saving..."
                                        : "Save changes"}
                                </button>
                            </>
                        )}

                        {/* =================================
                            PRIVACY SETTINGS
                        ================================== */}

                        {active === "privacy" && (
                            <>
                                {selectSetting(
                                    "profile_visibility",
                                    "Profile visibility",
                                    [
                                        {
                                            value: "public",
                                            label: "Public",
                                        },
                                        {
                                            value: "private",
                                            label: "Private",
                                        },
                                    ]
                                )}

                                {selectSetting(
                                    "phone_visibility",
                                    "Phone number visibility",
                                    [
                                        {
                                            value: "public",
                                            label: "Public",
                                        },
                                        {
                                            value: "on_request",
                                            label: "On request",
                                        },
                                        {
                                            value: "private",
                                            label: "Private",
                                        },
                                    ]
                                )}

                                {selectSetting(
                                    "allow_messages_from",
                                    "Who can message you?",
                                    [
                                        {
                                            value: "everyone",
                                            label: "Everyone",
                                        },
                                        {
                                            value: "verified",
                                            label: "Verified users",
                                        },
                                        {
                                            value: "nobody",
                                            label: "Nobody",
                                        },
                                    ]
                                )}

                                {toggle(
                                    "location_visibility",
                                    "Show my location"
                                )}

                                {toggle(
                                    "online_status_visibility",
                                    "Show my online status"
                                )}

                                <button
                                    type="button"
                                    className="settings-save"
                                    onClick={savePreferences}
                                    disabled={saving}
                                >
                                    <Save size={17} />

                                    {saving
                                        ? "Saving..."
                                        : "Save preferences"}
                                </button>
                            </>
                        )}

                        {/* =================================
                            NOTIFICATION SETTINGS
                        ================================== */}

                        {active === "notifications" && (
                            <>
                                {toggle(
                                    "new_messages",
                                    "New messages"
                                )}

                                {toggle(
                                    "product_inquiries",
                                    "Product inquiries"
                                )}

                                {toggle(
                                    "job_applications",
                                    "Job applications"
                                )}

                                {toggle(
                                    "job_updates",
                                    "Job updates"
                                )}

                                <button
                                    type="button"
                                    className="settings-save"
                                    onClick={savePreferences}
                                    disabled={saving}
                                >
                                    <Save size={17} />

                                    {saving
                                        ? "Saving..."
                                        : "Save preferences"}
                                </button>
                            </>
                        )}

                        {/* =================================
                            SECURITY SETTINGS
                        ================================== */}

                        {active === "security" && (
                            <>
                                <label className="setting-field">
                                    <span>New password</span>

                                    <input
                                        type="password"
                                        value={password}
                                        onChange={(event) =>
                                            setPassword(
                                                event.target.value
                                            )
                                        }
                                        placeholder="Enter new password"
                                        autoComplete="new-password"
                                    />
                                </label>

                                <button
                                    type="button"
                                    className="settings-save"
                                    onClick={changePassword}
                                    disabled={saving}
                                >
                                    <LockKeyhole size={17} />

                                    {saving
                                        ? "Updating..."
                                        : "Update password"}
                                </button>

                                <button
                                    type="button"
                                    className="settings-logout"
                                    onClick={logout}
                                >
                                    <LogOut size={17} />
                                    Logout
                                </button>
                            </>
                        )}

                        {/* =================================
                            SUCCESS AND ERROR MESSAGES
                        ================================== */}

                        {message && (
                            <p
                                className={`settings-message ${messageType === "error"
                                    ? "error"
                                    : "success"
                                    }`}
                                role="status"
                            >
                                {message}
                            </p>
                        )}
                    </section>
                )}

            </div>
        </main>
    );
}
