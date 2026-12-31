
import { useEffect, useState } from "react";
import useAuth from "../../hooks/useAuth";
import { supabase } from "../../services/supabase";
import "./JobPost.css";

// ============================================
// CONFIGURATION
// ============================================

const MAX_SIZE = 5 * 1024 * 1024;
const DEFAULT_ETHIOPIAN_YEAR = 2019;
const STORAGE_BUCKET = "organization-job-posters";

const ALLOWED_IMAGE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
];

const ETHIOPIAN_MONTHS = [
    "Meskerem / መስከረም",
    "Tikimt / ጥቅምት",
    "Hidar / ኅዳር",
    "Tahsas / ታኅሣሥ",
    "Tir / ጥር",
    "Yekatit / የካቲት",
    "Megabit / መጋቢት",
    "Miyazia / ሚያዝያ",
    "Ginbot / ግንቦት",
    "Sene / ሰኔ",
    "Hamle / ሐምሌ",
    "Nehase / ነሐሴ",
    "Pagume / ጳጉሜ",
];

const ethiopianFormatter = new Intl.DateTimeFormat(
    "en-u-ca-ethiopic-nu-latn",
    {
        year: "numeric",
        month: "numeric",
        day: "numeric",
        timeZone: "Africa/Addis_Ababa",
    }
);

// ============================================
// ETHIOPIAN DATE FUNCTIONS
// ============================================

function getEthiopianDate(date) {
    const parts = ethiopianFormatter.formatToParts(date);

    return {
        year: Number(parts.find((p) => p.type === "year").value),
        month: Number(parts.find((p) => p.type === "month").value),
        day: Number(parts.find((p) => p.type === "day").value),
    };
}

function getMonthDays(year, month) {
    if (month !== 13) return 30;
    return year % 4 === 3 ? 6 : 5;
}

function createInitialDeadline() {
    const current = getEthiopianDate(new Date());

    return {
        year: String(DEFAULT_ETHIOPIAN_YEAR),
        month: String(current.month),
        day: "",
    };
}

function ethiopianToGregorian({ year, month, day }) {
    const ethYear = Number(year);
    const ethMonth = Number(month);
    const ethDay = Number(day);

    if (!ethYear || !ethMonth || !ethDay) return "";

    if (
        ethMonth < 1 ||
        ethMonth > 13 ||
        ethDay < 1 ||
        ethDay > getMonthDays(ethYear, ethMonth)
    ) {
        return "";
    }

    const start = new Date(Date.UTC(ethYear + 7, 0, 1));

    for (let i = 0; i < 400; i++) {
        const date = new Date(start);
        date.setUTCDate(start.getUTCDate() + i);

        const eth = getEthiopianDate(date);

        if (
            eth.year === ethYear &&
            eth.month === ethMonth &&
            eth.day === ethDay
        ) {
            return [
                date.getUTCFullYear(),
                String(date.getUTCMonth() + 1).padStart(2, "0"),
                String(date.getUTCDate()).padStart(2, "0"),
            ].join("-");
        }
    }

    return "";
}

function getTodayGregorian() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        timeZone: "Africa/Addis_Ababa",
    }).formatToParts(new Date());

    const year = parts.find((p) => p.type === "year").value;
    const month = parts.find((p) => p.type === "month").value;
    const day = parts.find((p) => p.type === "day").value;

    return `${year}-${month}-${day}`;
}

function formatEthiopianDate(date) {
    if (!date) return "";

    return `${date.day} ${ETHIOPIAN_MONTHS[Number(date.month) - 1]} ${date.year}`;
}

// ============================================
// ETHIOPIAN DATE SELECTOR
// ============================================

function EthiopianDateFields({
    label,
    value,
    onChange,
    required = false,
}) {
    const currentYear = getEthiopianDate(new Date()).year;

    const lastYear = Math.max(
        currentYear + 5,
        DEFAULT_ETHIOPIAN_YEAR + 5
    );

    const years = Array.from(
        {
            length: lastYear - DEFAULT_ETHIOPIAN_YEAR + 1,
        },
        (_, index) => DEFAULT_ETHIOPIAN_YEAR + index
    );

    const monthDays =
        value.year && value.month
            ? getMonthDays(Number(value.year), Number(value.month))
            : 30;

    function update(part, newValue) {
        const updated = {
            ...value,
            [part]: newValue,
        };

        if (part === "year" || part === "month") {
            updated.day = "";
        }

        onChange(updated);
    }

    return (
        <div className="organization-ethiopian-date-field">
            <label>{label} *</label>

            <div className="organization-ethiopian-date-grid">
                <select
                    value={value.day}
                    onChange={(e) => update("day", e.target.value)}
                    required={required}
                >
                    <option value="">Day / ቀን</option>

                    {Array.from(
                        { length: monthDays },
                        (_, index) => index + 1
                    ).map((day) => (
                        <option key={day} value={day}>
                            {day}
                        </option>
                    ))}
                </select>

                <select
                    value={value.month}
                    onChange={(e) => update("month", e.target.value)}
                    required={required}
                >
                    <option value="">Month / ወር</option>

                    {ETHIOPIAN_MONTHS.map((month, index) => (
                        <option key={index} value={index + 1}>
                            {month}
                        </option>
                    ))}
                </select>

                <select
                    value={value.year}
                    onChange={(e) => update("year", e.target.value)}
                    required={required}
                >
                    <option value="">Year / ዓመት</option>

                    {years.map((year) => (
                        <option key={year} value={year}>
                            {year}
                        </option>
                    ))}
                </select>
            </div>
        </div>
    );
}

// ============================================
// INITIAL FORM
// ============================================

const INITIAL_FORM = {
    organization_name: "",
    title: "",
    region: "",
    city: "",
    description: "",
    qualifications: "",
    application_method: "",
    application_link: "",
    contact_email: "",
    contact_phone: "",
};

// ============================================
// MAIN COMPONENT
// ============================================

export default function OrganizationJobPost() {
    const { user } = useAuth();

    const [form, setForm] = useState(INITIAL_FORM);
    const [postType, setPostType] = useState("text");

    const [deadline, setDeadline] = useState(
        createInitialDeadline
    );

    const [poster, setPoster] = useState(null);
    const [preview, setPreview] = useState("");

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [loading, setLoading] = useState(false);

    // ============================================
    // POSTER PREVIEW
    // ============================================

    useEffect(() => {
        if (!poster) {
            setPreview("");
            return;
        }

        const url = URL.createObjectURL(poster);
        setPreview(url);

        return () => URL.revokeObjectURL(url);
    }, [poster]);

    // ============================================
    // DEADLINE STATUS
    // ============================================

    const deadlineGregorian = ethiopianToGregorian(deadline);

    const deadlineStatus = deadlineGregorian
        ? deadlineGregorian < getTodayGregorian()
            ? "expired"
            : "active"
        : "";

    // ============================================
    // UPDATE FORM
    // ============================================

    const update = (name, value) => {
        setForm((previous) => ({
            ...previous,
            [name]: value,
        }));
    };

    // ============================================
    // SELECT POSTER
    // ============================================

    const handlePoster = (event) => {
        const file = event.target.files?.[0];

        setError("");
        setSuccess("");

        if (!file) return;

        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
            setError("Only JPG, PNG, and WebP images are allowed.");
            event.target.value = "";
            return;
        }

        if (file.size > MAX_SIZE) {
            setError("Poster image must be smaller than 5 MB.");
            event.target.value = "";
            return;
        }

        // Save selected image in React state.
        setPoster(file);

        // Allow selecting the same image again.
        // Do not use the input's required attribute.
        event.target.value = "";
    };

    // ============================================
    // REMOVE POSTER
    // ============================================

    const removePoster = () => {
        setPoster(null);
        setError("");
    };

    // ============================================
    // UPLOAD POSTER
    // ============================================

    const uploadPoster = async () => {
        if (!poster) return null;

        const extension = poster.name
            .split(".")
            .pop()
            .toLowerCase();

        const filePath = `${user.id}/${crypto.randomUUID()}.${extension}`;

        const { error: uploadError } = await supabase.storage
            .from(STORAGE_BUCKET)
            .upload(filePath, poster, {
                contentType: poster.type,
                upsert: false,
            });

        if (uploadError) {
            throw uploadError;
        }

        const { data } = supabase.storage
            .from(STORAGE_BUCKET)
            .getPublicUrl(filePath);

        return {
            url: data.publicUrl,
            path: filePath,
        };
    };

    // ============================================
    // SUBMIT AND PUBLISH
    // ============================================

    const handleSubmit = async (event) => {
        event.preventDefault();

        setError("");
        setSuccess("");

        if (loading) return;

        if (!user) {
            setError("Please log in before posting an opportunity.");
            return;
        }

        if (!form.organization_name.trim()) {
            setError("Organization name is required.");
            return;
        }

        if (!form.title.trim()) {
            setError("Job title is required.");
            return;
        }

        if (!form.region.trim()) {
            setError("Region is required.");
            return;
        }

        if (!form.city.trim()) {
            setError("City is required.");
            return;
        }

        if (!deadlineGregorian) {
            setError("Please select a valid Ethiopian application deadline.");
            return;
        }

        if (deadlineGregorian < getTodayGregorian()) {
            setError("The application deadline has expired.");
            return;
        }

        if (
            postType !== "image" &&
            !form.description.trim()
        ) {
            setError("Job description is required.");
            return;
        }

        // Check React state, not the cleared file input.
        if (postType !== "text" && !poster) {
            setError("Please upload a job announcement poster.");
            return;
        }

        if (
            form.application_method === "online" &&
            !form.application_link.trim()
        ) {
            setError("Please enter the application link.");
            return;
        }

        setLoading(true);

        let uploadedFilePath = null;

        try {
            // 1. Upload image.

            let posterUrl = null;

            if (postType !== "text") {
                const uploadedPoster = await uploadPoster();

                if (!uploadedPoster) {
                    throw new Error("Poster upload failed.");
                }

                posterUrl = uploadedPoster.url;
                uploadedFilePath = uploadedPoster.path;
            }

            // 2. Prepare database row.

            const announcementData = {
                publisher_id: user.id,
                organization_name: form.organization_name.trim(),
                title: form.title.trim(),

                description:
                    postType === "image"
                        ? null
                        : form.description.trim(),

                qualifications:
                    form.qualifications.trim() || null,

                region: form.region.trim(),
                city: form.city.trim(),

                application_deadline: deadlineGregorian,

                application_method:
                    form.application_method || null,

                application_link:
                    form.application_link.trim() || null,

                contact_email:
                    form.contact_email.trim() || null,

                contact_phone:
                    form.contact_phone.trim() || null,

                post_type: postType,
                poster_url: posterUrl,
                status: "approved",
            };

            // 3. Publish in Supabase.

            const { data, error: insertError } = await supabase
                .from("job_posts")
                .insert(announcementData)
                .select()
                .single();

            if (insertError) {
                throw insertError;
            }

            console.log("Published job announcement:", data);

            // 4. Show success.

            setSuccess(
                "Your job announcement has been published successfully!"
            );

            // 5. Reset form.

            setForm(INITIAL_FORM);
            setPoster(null);
            setDeadline(createInitialDeadline());
            setPostType("text");

        } catch (err) {
            console.error(
                "Job announcement publishing error:",
                err
            );

            // Remove uploaded image if database insert failed.

            if (uploadedFilePath) {
                const { error: removeError } = await supabase.storage
                    .from(STORAGE_BUCKET)
                    .remove([uploadedFilePath]);

                if (removeError) {
                    console.error(
                        "Poster cleanup error:",
                        removeError
                    );
                }
            }

            setError(
                err.message ||
                "Unable to publish the job announcement. Please try again."
            );
        } finally {
            setLoading(false);
        }
    };

    // ============================================
    // UI
    // ============================================

    return (
        <form
            className="organization-job-form"
            onSubmit={handleSubmit}
        >
            {/* HEADER */}

            <div className="organization-job-header">
                <h2>
                    Post an Organizational Job Opportunity
                </h2>

                <p>
                    Publish vacancies, recruitment announcements,
                    and organizational opportunities.
                </p>
            </div>

            {/* ALERTS */}

            {error && (
                <div className="organization-error">
                    {error}
                </div>
            )}

            {success && (
                <div className="organization-success">
                    {success}
                </div>
            )}

            {/* ANNOUNCEMENT FORMAT */}

            <label>Announcement format *</label>

            <div className="announcement-types">
                <button
                    type="button"
                    className={postType === "image" ? "selected" : ""}
                    onClick={() => {
                        setPostType("image");
                        setError("");
                        setSuccess("");
                    }}
                >
                    Poster image only
                </button>

                <button
                    type="button"
                    className={postType === "text" ? "selected" : ""}
                    onClick={() => {
                        setPostType("text");
                        setError("");
                        setSuccess("");
                    }}
                >
                    Text announcement
                </button>

                <button
                    type="button"
                    className={postType === "both" ? "selected" : ""}
                    onClick={() => {
                        setPostType("both");
                        setError("");
                        setSuccess("");
                    }}
                >
                    Text + poster
                </button>
            </div>

            {/* ORGANIZATION INFORMATION */}

            <div className="organization-form-section">
                <h3>Organization information</h3>

                <label>Organization name *</label>

                <input
                    value={form.organization_name}
                    onChange={(e) =>
                        update("organization_name", e.target.value)
                    }
                    placeholder="Enter organization name"
                    maxLength={150}
                    required
                />

                <label>Job title *</label>

                <input
                    value={form.title}
                    onChange={(e) =>
                        update("title", e.target.value)
                    }
                    placeholder="Example: IT Officer, Accountant, Lecturer"
                    maxLength={200}
                    required
                />

                <label>Region *</label>

                <input
                    value={form.region}
                    onChange={(e) =>
                        update("region", e.target.value)
                    }
                    placeholder="Example: Oromia"
                    maxLength={150}
                    required
                />

                <label>City *</label>

                <input
                    value={form.city}
                    onChange={(e) =>
                        update("city", e.target.value)
                    }
                    placeholder="Example: Haramaya"
                    maxLength={150}
                    required
                />
            </div>

            {/* JOB DESCRIPTION */}

            {postType !== "image" && (
                <div className="organization-form-section">
                    <h3>Job announcement details</h3>

                    <label>Job description *</label>

                    <textarea
                        value={form.description}
                        onChange={(e) =>
                            update("description", e.target.value)
                        }
                        placeholder="Explain the job responsibilities and duties..."
                        rows={6}
                        maxLength={6000}
                        required
                    />

                    <label>
                        Qualifications and requirements
                    </label>

                    <textarea
                        value={form.qualifications}
                        onChange={(e) =>
                            update("qualifications", e.target.value)
                        }
                        placeholder="Education, experience, skills, and other requirements..."
                        rows={4}
                    />
                </div>
            )}

            {/* APPLICATION INFORMATION */}

            <div className="organization-form-section">
                <h3>Application information</h3>

                <EthiopianDateFields
                    label="Application deadline / የማመልከቻ የመጨረሻ ቀን"
                    value={deadline}
                    onChange={setDeadline}
                    required
                />

                {deadlineGregorian && (
                    <div
                        className={`organization-deadline-status ${deadlineStatus}`}
                    >
                        {deadlineStatus === "expired" ? (
                            <>
                                <span>
                                    Expired / ጊዜው አልፏል
                                </span>

                                <small>
                                    This deadline has passed.
                                </small>
                            </>
                        ) : (
                            <>
                                <span>Active / ክፍት</span>

                                <small>
                                    Deadline: {formatEthiopianDate(deadline)}
                                </small>
                            </>
                        )}
                    </div>
                )}

                <p className="organization-date-help">
                    Default year: 2019. Select the day and month.
                    / ነባሪ ዓመት፦ 2019። ቀኑንና ወሩን ይምረጡ።
                </p>

                <label>
                    How can applicants apply?
                </label>

                <select
                    value={form.application_method}
                    onChange={(e) =>
                        update("application_method", e.target.value)
                    }
                >
                    <option value="">
                        Select application method
                    </option>

                    <option value="online">
                        Online application link
                    </option>

                    <option value="in_person">
                        In-person application
                    </option>

                    <option value="other">
                        Other instructions
                    </option>
                </select>

                {form.application_method === "online" && (
                    <>
                        <label>Application link *</label>

                        <input
                            type="url"
                            value={form.application_link}
                            onChange={(e) =>
                                update("application_link", e.target.value)
                            }
                            placeholder="https://example.com/apply"
                            required
                        />
                    </>
                )}

                {form.application_method === "other" && (
                    <>
                        <label>
                            Application instructions
                        </label>

                        <textarea
                            value={form.application_link}
                            onChange={(e) =>
                                update("application_link", e.target.value)
                            }
                            placeholder="Explain how applicants should apply..."
                        />
                    </>
                )}

                <label>Contact email</label>

                <input
                    type="email"
                    value={form.contact_email}
                    onChange={(e) =>
                        update("contact_email", e.target.value)
                    }
                    placeholder="organization@example.com"
                />

                <label>Contact phone</label>

                <input
                    type="tel"
                    value={form.contact_phone}
                    onChange={(e) =>
                        update("contact_phone", e.target.value)
                    }
                    placeholder="Enter contact phone"
                />
            </div>

            {/* POSTER IMAGE */}

            {postType !== "text" && (
                <div className="organization-form-section">
                    <h3>Job announcement poster</h3>

                    <label>Upload poster image *</label>

                    <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handlePoster}
                        // Intentionally no required attribute.
                    />

                    <small>
                        JPG, PNG, or WebP.
                        Maximum 5 MB. One poster image.
                    </small>

                    {preview && (
                        <div className="organization-poster-preview">
                            <img
                                src={preview}
                                alt="Job announcement poster preview"
                            />

                            <button
                                type="button"
                                onClick={removePoster}
                            >
                                Remove poster
                            </button>
                        </div>
                    )}

                    {poster && (
                        <small>
                            Selected: {poster.name}
                        </small>
                    )}
                </div>
            )}

            {/* SUBMIT */}

            <button
                type="submit"
                className="organization-submit"
                disabled={loading}
            >
                {loading
                    ? "Publishing..."
                    : "Publish Job Announcement"}
            </button>
        </form>
    );
}
