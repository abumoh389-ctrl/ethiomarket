
import "./MyJobs.css";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
    BriefcaseBusiness,
    Search,
    RefreshCw,
    MapPin,
    CalendarDays,
    Pencil,
    Trash2,
    X,
    Save,
    Clock3,
    Users,
    Phone,
    Timer,
} from "lucide-react";

import { supabase } from "../services/supabase";
import useAuth from "../hooks/useAuth";
import Toast from "../components/Toast";

// =====================================================
// ETHIOPIAN CALENDAR
// =====================================================

const ethiopianFormatter = new Intl.DateTimeFormat(
    "en-u-ca-ethiopic-nu-latn",
    {
        year: "numeric",
        month: "numeric",
        day: "numeric",
        timeZone: "Africa/Addis_Ababa",
    }
);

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

function createEmptyDate() {
    const today = getEthiopianDate(new Date());

    return {
        year: String(today.year),
        month: String(today.month),
        day: "",
    };
}

// Convert Ethiopian calendar date to Gregorian YYYY-MM-DD.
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

// Convert a Gregorian date saved in Supabase into Ethiopian fields.
function gregorianToEthiopian(dateValue) {
    if (!dateValue) return createEmptyDate();

    const dateOnly = String(dateValue).slice(0, 10);

    const date = new Date(`${dateOnly}T09:00:00Z`);

    if (Number.isNaN(date.getTime())) {
        return createEmptyDate();
    }

    const eth = getEthiopianDate(date);

    return {
        year: String(eth.year),
        month: String(eth.month),
        day: String(eth.day),
    };
}

// Current date in Ethiopia as YYYY-MM-DD.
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

// =====================================================
// ETHIOPIAN DATE SELECTOR
// =====================================================

function EthiopianDateFields({
    label,
    value,
    onChange,
    required = false,
}) {
    const currentYear = getEthiopianDate(new Date()).year;
    const selectedYear = Number(value.year);
    const selectedMonth = Number(value.month);

    // Keep an existing selected year available when editing.
    const firstYear = Math.min(
        currentYear,
        selectedYear || currentYear
    );

    const lastYear = Math.max(
        currentYear + 5,
        selectedYear || currentYear
    );

    const years = Array.from(
        { length: lastYear - firstYear + 1 },
        (_, index) => firstYear + index
    );

    const monthDays =
        selectedYear && selectedMonth
            ? getMonthDays(selectedYear, selectedMonth)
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
        <div className="my-job-field">
            <label>
                {label} {required && "*"}
            </label>

            <div className="my-job-ethiopian-date-grid">
                <select
                    value={value.day}
                    onChange={(e) =>
                        update("day", e.target.value)
                    }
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
                    onChange={(e) =>
                        update("month", e.target.value)
                    }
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
                    onChange={(e) =>
                        update("year", e.target.value)
                    }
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

// =====================================================
// INITIAL FORM
// =====================================================

function createInitialForm() {
    return {
        title: "",
        description: "",
        region: "",
        city: "",
        location_detail: "",

        startDate: createEmptyDate(),
        deadlineDate: createEmptyDate(),

        start_time: "",
        duration_text: "",
        workers_needed: "1",

        budget_etb: "",
        budget_negotiable: false,

        contact_phone: "",
    };
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function MyJobs() {
    const { user } = useAuth();

    const [jobs, setJobs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [search, setSearch] = useState("");

    const [editingJob, setEditingJob] = useState(null);
    const [editForm, setEditForm] = useState(createInitialForm);

    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState(null);

    const [toast, setToast] = useState("");
    const [toastType, setToastType] = useState("info");

    // =================================================
    // LOAD MY DAILY JOBS
    // =================================================

    const loadMyJobs = useCallback(async () => {
        if (!user?.id) {
            setJobs([]);
            setLoading(false);
            return;
        }

        setLoading(true);
        setError("");

        try {
            const { data, error: jobsError } = await supabase
                .from("jobs")
                .select("*")
                .eq("user_id", user.id)
                .order("created_at", { ascending: false });

            if (jobsError) throw jobsError;

            setJobs(data || []);
        } catch (err) {
            console.error("My jobs loading error:", err);

            setError(
                err.message || "Could not load your daily jobs."
            );
        } finally {
            setLoading(false);
        }
    }, [user?.id]);

    useEffect(() => {
        loadMyJobs();
    }, [loadMyJobs]);

    // =================================================
    // UPDATE EDIT FORM
    // =================================================

    function updateField(event) {
        const {
            name,
            value,
            type,
            checked,
        } = event.target;

        setEditForm((previous) => ({
            ...previous,
            [name]: type === "checkbox" ? checked : value,
        }));
    }

    // =================================================
    // OPEN EDIT FORM
    // =================================================

    function openEdit(job) {
        setEditingJob(job);

        setEditForm({
            title: job.title || "",
            description: job.description || "",
            region: job.region || "",
            city: job.city || "",
            location_detail: job.location_detail || "",

            startDate: gregorianToEthiopian(job.start_date),
            deadlineDate: gregorianToEthiopian(job.deadline_date),

            start_time: job.start_time || "",
            duration_text: job.duration_text || "",
            workers_needed: String(job.workers_needed || 1),

            budget_etb:
                job.budget_etb === null ||
                    job.budget_etb === undefined
                    ? ""
                    : String(job.budget_etb),

            budget_negotiable: Boolean(job.budget_negotiable),
            contact_phone: job.contact_phone || "",
        });

        window.scrollTo({
            top: 0,
            behavior: "smooth",
        });
    }

    // =================================================
    // CLOSE EDIT FORM
    // =================================================

    function closeEdit() {
        if (saving) return;

        setEditingJob(null);
        setEditForm(createInitialForm());
    }

    // =================================================
    // VALIDATE EDIT FORM
    // Same rules as DailyJobPost
    // =================================================

    function validateEditForm() {
        if (!editForm.title.trim()) {
            return "Please enter the work name / የሥራውን ስም ያስገቡ።";
        }

        if (!editForm.description.trim()) {
            return "Please describe the work / የሥራውን መግለጫ ያስገቡ።";
        }

        if (!editForm.city.trim()) {
            return "Please enter the city or area / ከተማውን ያስገቡ።";
        }

        const startDate = ethiopianToGregorian(
            editForm.startDate
        );

        const deadlineDate = ethiopianToGregorian(
            editForm.deadlineDate
        );

        if (!startDate) {
            return "Please select a valid work date / ትክክለኛ የሥራ ቀን ይምረጡ።";
        }

        if (!deadlineDate) {
            return "Please select a valid application deadline / ትክክለኛ የማመልከቻ ቀን ይምረጡ።";
        }

        const today = getTodayGregorian();

        if (startDate < today) {
            return "The work date cannot be in the past / የሥራ ቀኑ ያለፈ መሆን አይችልም።";
        }

        if (deadlineDate < today) {
            return "The deadline cannot be in the past / የማመልከቻ ቀኑ ያለፈ መሆን አይችልም።";
        }

        if (deadlineDate > startDate) {
            return "The application deadline must be on or before the work date / የማመልከቻ ቀኑ ከሥራው ቀን በፊት ወይም በዚያው ቀን መሆን አለበት።";
        }

        if (!editForm.start_time) {
            return "Please select the starting time / የመጀመሪያ ሰዓት ይምረጡ።";
        }

        if (!editForm.duration_text.trim()) {
            return "Please enter the work duration / የሥራውን ቆይታ ያስገቡ።";
        }

        const workers = Number(editForm.workers_needed);

        if (
            !Number.isInteger(workers) ||
            workers < 1 ||
            workers > 500
        ) {
            return "Enter a valid number of workers / ትክክለኛ የሠራተኞች ብዛት ያስገቡ።";
        }

        if (
            editForm.budget_etb.trim() !== "" &&
            (
                !Number.isFinite(Number(editForm.budget_etb)) ||
                Number(editForm.budget_etb) < 0
            )
        ) {
            return "Enter a valid payment amount / ትክክለኛ የክፍያ መጠን ያስገቡ።";
        }

        return "";
    }

    // =================================================
    // SAVE JOB EDITS
    // =================================================

    async function saveJob(event) {
        event.preventDefault();

        if (!editingJob || !user?.id || saving) return;

        const validationError = validateEditForm();

        if (validationError) {
            setToastType("error");
            setToast(validationError);
            return;
        }

        setSaving(true);

        try {
            const updatedJob = {
                title: editForm.title.trim(),
                description: editForm.description.trim(),

                region: editForm.region.trim() || null,
                city: editForm.city.trim(),
                location_detail:
                    editForm.location_detail.trim() || null,

                start_date: ethiopianToGregorian(
                    editForm.startDate
                ),

                deadline_date: ethiopianToGregorian(
                    editForm.deadlineDate
                ),

                start_time: editForm.start_time,
                duration_text: editForm.duration_text.trim(),

                workers_needed: Number(editForm.workers_needed),

                budget_etb:
                    editForm.budget_etb.trim() === ""
                        ? null
                        : Number(editForm.budget_etb),

                budget_negotiable: editForm.budget_negotiable,

                contact_phone:
                    editForm.contact_phone.trim() || null,
            };

            const {
                data: updatedRows,
                error: updateError,
            } = await supabase
                .from("jobs")
                .update(updatedJob)
                .eq("id", editingJob.id)
                .eq("user_id", user.id)
                .select("id");

            if (updateError) throw updateError;

            if (!updatedRows || updatedRows.length === 0) {
                throw new Error(
                    "Your job was not updated. Check your permissions."
                );
            }

            setToastType("success");
            setToast("Your daily job has been updated successfully.");

            setEditingJob(null);
            setEditForm(createInitialForm());

            await loadMyJobs();
        } catch (err) {
            console.error("Job update error:", err);

            setToastType("error");
            setToast(
                err.message || "Could not update your daily job."
            );
        } finally {
            setSaving(false);
        }
    }

    // =================================================
    // DELETE JOB
    // =================================================

    async function deleteJob(job) {
        if (!user?.id || deletingId !== null) return;

        const confirmed = window.confirm(
            `Are you sure you want to delete "${job.title}"? This action cannot be undone.`
        );

        if (!confirmed) return;

        setDeletingId(job.id);

        try {
            const {
                data: deletedRows,
                error: deleteError,
            } = await supabase
                .from("jobs")
                .delete()
                .eq("id", job.id)
                .eq("user_id", user.id)
                .select("id");

            if (deleteError) throw deleteError;

            if (!deletedRows || deletedRows.length === 0) {
                throw new Error(
                    "Job was not deleted. Check your permissions."
                );
            }

            setJobs((current) =>
                current.filter((item) => item.id !== job.id)
            );

            if (editingJob?.id === job.id) {
                setEditingJob(null);
                setEditForm(createInitialForm());
            }

            setToastType("success");
            setToast("Your daily job has been deleted successfully.");
        } catch (err) {
            console.error("Job deletion error:", err);

            setToastType("error");
            setToast(
                err.message || "Could not delete your daily job."
            );
        } finally {
            setDeletingId(null);
        }
    }

    // =================================================
    // SEARCH
    // =================================================

    const filteredJobs = jobs.filter((job) => {
        const searchText = search.trim().toLowerCase();

        if (!searchText) return true;

        return [
            job.title,
            job.description,
            job.region,
            job.city,
            job.location_detail,
            job.duration_text,
        ]
            .filter(Boolean)
            .some((value) =>
                String(value).toLowerCase().includes(searchText)
            );
    });

    // =================================================
    // DISPLAY DATES
    // =================================================

    function formatEthiopianDate(dateValue) {
        if (!dateValue) return "Not specified";

        const eth = gregorianToEthiopian(dateValue);

        if (!eth.day || !eth.month || !eth.year) {
            return "Not specified";
        }

        const monthName =
            ETHIOPIAN_MONTHS[Number(eth.month) - 1];

        return `${eth.day} ${monthName} ${eth.year}`;
    }

    // =================================================
    // LOGIN REQUIRED
    // =================================================

    if (!user?.id) {
        return (
            <div className="my-jobs-page page-container">
                <div className="my-jobs-empty">
                    <BriefcaseBusiness size={42} />

                    <h2>Please log in</h2>

                    <p>
                        Log in to manage your daily jobs.
                    </p>

                    <Link
                        to="/login"
                        className="my-jobs-post-button"
                    >
                        Log in
                    </Link>
                </div>
            </div>
        );
    }

    // =================================================
    // MAIN PAGE
    // =================================================

    return (
        <div className="page-container my-jobs-page">

            <Toast
                message={toast}
                type={toastType}
                onClose={() => setToast("")}
            />

            {/* PAGE HEADER */}

            <section className="my-jobs-heading">
                <div className="my-jobs-heading-copy">
                    <span className="my-jobs-eyebrow">
                        YOUR ACTIVITY
                    </span>

                    <h1>My Daily Jobs</h1>

                    <p>
                        Manage, edit, and delete your daily work posts.
                    </p>
                </div>

                <Link
                    to="/post-job?type=daily-job"
                    className="my-jobs-post-button"
                >
                    <BriefcaseBusiness size={18} />
                    Post a job
                </Link>
            </section>

            {/* TOTAL POSTED */}

            <section className="my-jobs-stats">
                <div className="my-jobs-stat">
                    <div className="my-jobs-stat-icon">
                        <BriefcaseBusiness size={22} />
                    </div>

                    <div>
                        <span>Total posted</span>
                        <strong>{jobs.length}</strong>
                    </div>
                </div>
            </section>

            {/* EDIT FORM */}

            {editingJob && (
                <section
                    className="my-job-edit-panel"
                    id="my-job-edit-panel"
                >
                    <div className="my-job-edit-heading">
                        <div>
                            <span className="my-jobs-eyebrow">
                                MANAGE YOUR LISTING
                            </span>

                            <h2>Edit Daily Job / ዕለታዊ ሥራ ያርሙ</h2>

                            <p>
                                Update your work information and date.
                            </p>
                        </div>

                        <button
                            type="button"
                            className="my-job-close-button"
                            onClick={closeEdit}
                            disabled={saving}
                            aria-label="Close edit form"
                        >
                            <X size={21} />
                        </button>
                    </div>

                    <form
                        className="my-job-edit-form"
                        onSubmit={saveJob}
                    >
                        {/* 1. WORK INFORMATION */}

                        <div className="my-job-edit-section">
                            <h3>
                                1. Work Information / የሥራ መረጃ
                            </h3>

                            <div className="my-job-field">
                                <label>
                                    Name of the work / የሥራው ስም *
                                </label>

                                <input
                                    name="title"
                                    value={editForm.title}
                                    onChange={updateField}
                                    placeholder="Example: Carry construction materials"
                                    maxLength={120}
                                    required
                                />
                            </div>

                            <div className="my-job-field">
                                <label>
                                    Describe the work / የሥራው መግለጫ *
                                </label>

                                <textarea
                                    name="description"
                                    value={editForm.description}
                                    onChange={updateField}
                                    placeholder="Explain what workers will do..."
                                    rows={5}
                                    maxLength={3000}
                                    required
                                />
                            </div>
                        </div>

                        {/* 2. WORK LOCATION */}

                        <div className="my-job-edit-section">
                            <h3>
                                2. Work Location / የሥራ ቦታ
                            </h3>

                            <div className="my-job-edit-grid">
                                <div className="my-job-field">
                                    <label>
                                        Region (Optional) / ክልል
                                    </label>

                                    <input
                                        name="region"
                                        value={editForm.region}
                                        onChange={updateField}
                                        placeholder="Example: Oromia"
                                    />
                                </div>

                                <div className="my-job-field">
                                    <label>
                                        City / Area / ከተማ / አካባቢ *
                                    </label>

                                    <input
                                        name="city"
                                        value={editForm.city}
                                        onChange={updateField}
                                        placeholder="Example: Haramaya"
                                        required
                                    />
                                </div>
                            </div>

                            <div className="my-job-field">
                                <label>
                                    Specific place or landmark (Optional)
                                </label>

                                <input
                                    name="location_detail"
                                    value={editForm.location_detail}
                                    onChange={updateField}
                                    placeholder="Example: Near the university gate"
                                />
                            </div>
                        </div>

                        {/* 3. DATE AND TIME */}

                        <div className="my-job-edit-section">
                            <h3>
                                3. Date and Time / ቀን እና ሰዓት
                            </h3>

                            <EthiopianDateFields
                                label="Work Date / የሥራ ቀን"
                                value={editForm.startDate}
                                onChange={(value) =>
                                    setEditForm((previous) => ({
                                        ...previous,
                                        startDate: value,
                                    }))
                                }
                                required
                            />

                            <EthiopianDateFields
                                label="Application Deadline / የማመልከቻ የመጨረሻ ቀን"
                                value={editForm.deadlineDate}
                                onChange={(value) =>
                                    setEditForm((previous) => ({
                                        ...previous,
                                        deadlineDate: value,
                                    }))
                                }
                                required
                            />

                            <div className="my-job-edit-grid">
                                <div className="my-job-field">
                                    <label>
                                        Starting Time / የመጀመሪያ ሰዓት *
                                    </label>

                                    <input
                                        type="time"
                                        name="start_time"
                                        value={editForm.start_time}
                                        onChange={updateField}
                                        required
                                    />
                                </div>

                                <div className="my-job-field">
                                    <label>
                                        Work Duration / የሥራ ቆይታ *
                                    </label>

                                    <input
                                        name="duration_text"
                                        value={editForm.duration_text}
                                        onChange={updateField}
                                        placeholder="Example: 5 hours, 1 day"
                                        maxLength={80}
                                        required
                                    />
                                </div>
                            </div>

                            <p className="my-job-help">
                                The application closes automatically
                                after the selected deadline.
                            </p>
                        </div>

                        {/* 4. WORKERS AND PAYMENT */}

                        <div className="my-job-edit-section">
                            <h3>
                                4. Workers and Payment / ሠራተኞች እና ክፍያ
                            </h3>

                            <div className="my-job-edit-grid">
                                <div className="my-job-field">
                                    <label>
                                        Number of Workers / የሠራተኞች ብዛት *
                                    </label>

                                    <input
                                        type="number"
                                        name="workers_needed"
                                        min="1"
                                        max="500"
                                        step="1"
                                        value={editForm.workers_needed}
                                        onChange={updateField}
                                        required
                                    />
                                </div>

                                <div className="my-job-field">
                                    <label>
                                        Payment per Worker (ETB) / ክፍያ (ብር)
                                    </label>

                                    <input
                                        type="number"
                                        name="budget_etb"
                                        min="0"
                                        step="0.01"
                                        value={editForm.budget_etb}
                                        onChange={updateField}
                                        placeholder="Example: 500"
                                    />
                                </div>
                            </div>

                            <label className="my-job-checkbox">
                                <input
                                    type="checkbox"
                                    name="budget_negotiable"
                                    checked={editForm.budget_negotiable}
                                    onChange={updateField}
                                />

                                <span>
                                    Payment is negotiable / ክፍያው ሊደራደር ይችላል
                                </span>
                            </label>

                            <p className="my-job-help">
                                Leave the payment empty if you have
                                not decided the amount.
                            </p>
                        </div>

                        {/* 5. CONTACT INFORMATION */}

                        <div className="my-job-edit-section">
                            <h3>
                                5. Contact Information / የመገናኛ መረጃ
                            </h3>

                            <div className="my-job-field">
                                <label>
                                    Phone Number (Optional) / ስልክ ቁጥር
                                </label>

                                <input
                                    type="tel"
                                    name="contact_phone"
                                    value={editForm.contact_phone}
                                    onChange={updateField}
                                    placeholder="Example: 09XXXXXXXX"
                                    maxLength={20}
                                />

                                <p className="my-job-help">
                                    Workers can also contact you through
                                    the app.
                                </p>
                            </div>
                        </div>

                        {/* SAVE AND CANCEL */}

                        <div className="my-job-edit-actions">
                            <button
                                type="button"
                                className="my-job-cancel-button"
                                onClick={closeEdit}
                                disabled={saving}
                            >
                                Cancel
                            </button>

                            <button
                                type="submit"
                                className="my-job-save-button"
                                disabled={saving}
                            >
                                <Save size={17} />

                                {saving
                                    ? "Saving..."
                                    : "Save changes"}
                            </button>
                        </div>
                    </form>
                </section>
            )}

            {/* SEARCH AND REFRESH */}

            <section className="my-jobs-toolbar">
                <div className="my-jobs-search">
                    <Search size={19} />

                    <input
                        type="search"
                        placeholder="Search your daily jobs..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />

                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch("")}
                            aria-label="Clear search"
                        >
                            <X size={17} />
                        </button>
                    )}
                </div>

                <button
                    type="button"
                    className="my-jobs-refresh"
                    onClick={loadMyJobs}
                    disabled={loading}
                >
                    <RefreshCw
                        size={16}
                        className={loading ? "refresh-spinning" : ""}
                    />
                    Refresh
                </button>
            </section>

            {/* ERROR */}

            {error && (
                <div className="my-jobs-error">
                    <span>{error}</span>

                    <button
                        type="button"
                        onClick={loadMyJobs}
                        disabled={loading}
                    >
                        Try again
                    </button>
                </div>
            )}

            {/* LOADING */}

            {loading ? (
                <div className="my-jobs-loading">
                    <div className="my-jobs-loader" />
                    <p>Loading your daily jobs...</p>
                </div>
            ) : filteredJobs.length > 0 ? (
                <section className="my-jobs-list">
                    <div className="my-jobs-results">
                        Showing {filteredJobs.length} of {jobs.length} jobs
                    </div>

                    <div className="my-jobs-grid">
                        {filteredJobs.map((job) => (
                            <article
                                className="my-job-card"
                                key={job.id}
                            >
                                <div className="my-job-content">
                                    <div className="my-job-card-date">
                                        <CalendarDays size={14} />
                                        Posted {formatEthiopianDate(
                                            job.created_at
                                        )}
                                    </div>

                                    <h2>{job.title}</h2>

                                    <p className="my-job-description">
                                        {job.description}
                                    </p>

                                    <div className="my-job-meta">
                                        <span>
                                            <MapPin size={15} />
                                            {[
                                                job.city,
                                                job.region,
                                                job.location_detail,
                                            ]
                                                .filter(Boolean)
                                                .join(", ") ||
                                                "Location not specified"}
                                        </span>

                                        <span>
                                            <CalendarDays size={15} />
                                            Work date:{" "}
                                            {formatEthiopianDate(
                                                job.start_date
                                            )}
                                        </span>

                                        <span>
                                            <Clock3 size={15} />
                                            {job.start_time || "Time not specified"}
                                        </span>

                                        <span>
                                            <Timer size={15} />
                                            {job.duration_text || "Duration not specified"}
                                        </span>

                                        <span>
                                            <Users size={15} />
                                            {job.workers_needed || 1} worker(s)
                                        </span>

                                        <span>
                                            {job.budget_etb !== null &&
                                                job.budget_etb !== undefined
                                                ? `${Number(
                                                    job.budget_etb
                                                ).toLocaleString()} ETB per worker`
                                                : "Payment not specified"}
                                        </span>

                                        {job.budget_negotiable && (
                                            <span className="my-job-negotiable">
                                                Negotiable
                                            </span>
                                        )}

                                        {job.contact_phone && (
                                            <span>
                                                <Phone size={15} />
                                                {job.contact_phone}
                                            </span>
                                        )}
                                    </div>

                                    <div className="my-job-deadline">
                                        Application deadline:{" "}
                                        <strong>
                                            {formatEthiopianDate(
                                                job.deadline_date
                                            )}
                                        </strong>
                                    </div>

                                    <div className="my-job-actions">
                                        <button
                                            type="button"
                                            className="my-job-action edit"
                                            onClick={() => openEdit(job)}
                                        >
                                            <Pencil size={16} />
                                            Edit
                                        </button>

                                        <button
                                            type="button"
                                            className="my-job-action delete"
                                            onClick={() => deleteJob(job)}
                                            disabled={deletingId !== null}
                                        >
                                            <Trash2 size={16} />

                                            {deletingId === job.id
                                                ? "Deleting..."
                                                : "Delete"}
                                        </button>
                                    </div>
                                </div>
                            </article>
                        ))}
                    </div>
                </section>
            ) : (
                <div className="my-jobs-empty">
                    <div className="my-jobs-empty-icon">
                        <BriefcaseBusiness size={35} />
                    </div>

                    <h2>
                        {jobs.length === 0
                            ? "You haven't posted any daily jobs yet"
                            : "No matching jobs found"}
                    </h2>

                    <p>
                        {jobs.length === 0
                            ? "Your daily job posts will appear here after you publish them."
                            : "Try another search to find your jobs."}
                    </p>

                    {jobs.length === 0 ? (
                        <Link
                            to="/post-job?type=daily-job"
                            className="my-jobs-post-button"
                        >
                            <BriefcaseBusiness size={18} />
                            Post your first job
                        </Link>
                    ) : (
                        <button
                            type="button"
                            className="my-job-cancel-button"
                            onClick={() => setSearch("")}
                        >
                            Clear search
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
