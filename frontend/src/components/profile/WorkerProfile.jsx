
import { Save, Star } from "lucide-react";

const AVAILABILITY = [
    { value: "available_now", label: "Available Now" },
    { value: "selected_days", label: "Selected Days" },
    { value: "unavailable", label: "Unavailable" },
];

export default function WorkerProfile({
    workerProfile,
    form,
    updateField,
    onSubmit,
    saving,
}) {
    return (
        <section className="content-panel">
            <span className="section-eyebrow">WORKER INFORMATION</span>

            <h2>My Worker Profile</h2>

            <p>
                Tell customers what work you do and where you are available.
            </p>

            {workerProfile && (
                <>
                    <div className="worker-profile-status">
                        <span className="status-pill">
                            {workerProfile.moderation_status}
                        </span>

                        <p>
                            {workerProfile.moderation_status === "approved"
                                ? "Your profile is approved."
                                : workerProfile.moderation_status === "pending"
                                    ? "Waiting for approval."
                                    : workerProfile.moderation_status === "rejected"
                                        ? `Rejected: ${workerProfile.rejection_reason || "No reason provided."}`
                                        : "This profile has been removed."}
                        </p>
                    </div>

                    <div className="worker-rating-summary">
                        <Star size={18} />

                        <strong>
                            {Number(workerProfile.rating_avg || 0).toFixed(1)}
                        </strong>

                        <span>
                            ({workerProfile.rating_count || 0} reviews)
                        </span>
                    </div>
                </>
            )}

            <form
                className="form-stack worker-profile-form"
                onSubmit={onSubmit}
            >
                <label>
                    Full Name *
                    <input
                        required
                        maxLength={100}
                        value={form.display_name}
                        onChange={(e) =>
                            updateField("display_name", e.target.value)
                        }
                        placeholder="Your name"
                    />
                </label>

                <label>
                    About Me *
                    <textarea
                        required
                        rows={3}
                        maxLength={2000}
                        value={form.description}
                        onChange={(e) =>
                            updateField("description", e.target.value)
                        }
                        placeholder="Describe your work..."
                    />
                </label>

                <label>
                    Skills
                    <input
                        value={form.skills}
                        onChange={(e) =>
                            updateField("skills", e.target.value)
                        }
                        placeholder="Carpentry, Plumbing, Painting"
                    />
                </label>

                <div className="form-grid">
                    <label>
                        Experience (Years)
                        <input
                            type="number"
                            min="0"
                            max="100"
                            value={form.experience_years}
                            onChange={(e) =>
                                updateField("experience_years", e.target.value)
                            }
                            placeholder="Example: 5"
                        />
                    </label>

                    <label>
                        Languages
                        <input
                            value={form.languages}
                            onChange={(e) =>
                                updateField("languages", e.target.value)
                            }
                            placeholder="Amharic, Afaan Oromoo, English"
                        />
                    </label>

                    <label>
                        Region *
                        <input
                            required
                            value={form.region}
                            onChange={(e) =>
                                updateField("region", e.target.value)
                            }
                            placeholder="Your region"
                        />
                    </label>

                    <label>
                        City *
                        <input
                            required
                            value={form.city}
                            onChange={(e) =>
                                updateField("city", e.target.value)
                            }
                            placeholder="Your city"
                        />
                    </label>
                </div>

                <label>
                    Availability
                    <select
                        value={form.availability}
                        onChange={(e) =>
                            updateField("availability", e.target.value)
                        }
                    >
                        {AVAILABILITY.map((item) => (
                            <option key={item.value} value={item.value}>
                                {item.label}
                            </option>
                        ))}
                    </select>
                </label>

                {form.availability === "selected_days" && (
                    <label>
                        Available Days
                        <input
                            value={form.available_days}
                            onChange={(e) =>
                                updateField("available_days", e.target.value)
                            }
                            placeholder="Day numbers separated by commas"
                        />
                    </label>
                )}

                <button
                    className="primary-button"
                    disabled={
                        saving ||
                        workerProfile?.moderation_status === "removed"
                    }
                >
                    <Save size={18} />
                    {saving
                        ? "Saving..."
                        : workerProfile
                            ? "Update Profile"
                            : "Create Profile"}
                </button>
            </form>
        </section>
    );
}
