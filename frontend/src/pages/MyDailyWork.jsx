
import { useEffect, useState } from "react";
import { supabase } from "../services/supabase";
import {
    Pencil,
    Trash2,
    X,
    Save,
    MapPin,
    CalendarDays,
    Clock,
    Users,
    Plus,
    BriefcaseBusiness,
} from "lucide-react";
import { Link } from "react-router-dom";
import "./MyDailyWork.css";

// ==========================================
// EMPTY EDIT FORM
// ==========================================

const EMPTY_FORM = {
    title: "",
    description: "",
    region: "",
    city: "",
    location_detail: "",
    start_date: "",
    deadline_date: "",
    start_time: "",
    duration_text: "",
    workers_needed: "1",
    budget_etb: "",
    budget_negotiable: false,
    contact_phone: "",
};

// ==========================================
// ETHIOPIAN LOCAL DATE
// ==========================================

function getTodayInEthiopia() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        timeZone: "Africa/Addis_Ababa",
    }).formatToParts(new Date());

    const values = Object.fromEntries(
        parts.map((part) => [part.type, part.value])
    );

    return `${values.year}-${values.month}-${values.day}`;
}

// ==========================================
// FORMAT DATE
// ==========================================

function formatDate(date) {
    if (!date) return "Not provided";

    const [year, month, day] = date.split("-");

    return new Date(
        Number(year),
        Number(month) - 1,
        Number(day)
    ).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

// ==========================================
// POST STATUS
// ==========================================

function getPostStatus(job) {
    if (
        job.deadline_date &&
        job.deadline_date < getTodayInEthiopia()
    ) {
        return "Expired";
    }

    return job.job_status || "Open";
}

// ==========================================
// CREATE EDIT FORM
// ==========================================

function createEditForm(job) {
    return {
        title: job.title || "",
        description: job.description || "",
        region: job.region || "",
        city: job.city || "",
        location_detail: job.location_detail || "",
        start_date: job.start_date || "",
        deadline_date: job.deadline_date || "",
        start_time: job.start_time || "",
        duration_text: job.duration_text || "",
        workers_needed: String(job.workers_needed ?? 1),

        budget_etb:
            job.budget_etb === null ||
                job.budget_etb === undefined
                ? ""
                : String(job.budget_etb),

        budget_negotiable: Boolean(job.budget_negotiable),
        contact_phone: job.contact_phone || "",
    };
}

// ==========================================
// MY DAILY WORK PAGE
// ==========================================

export default function MyDailyWork() {
    const [jobs, setJobs] = useState([]);
    const [userId, setUserId] = useState(null);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState(null);

    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);

    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    // ======================================
    // LOAD USER'S DAILY WORK
    // ======================================

    useEffect(() => {
        loadMyDailyWork();
    }, []);

    async function loadMyDailyWork() {
        setLoading(true);
        setError("");

        try {
            const {
                data: { user },
                error: authError,
            } = await supabase.auth.getUser();

            if (authError) throw authError;

            if (!user) {
                setUserId(null);
                setJobs([]);
                setError(
                    "Please log in to view your daily-work posts."
                );
                return;
            }

            setUserId(user.id);

            const { data, error: fetchError } = await supabase
                .from("jobs")
                .select("*")
                .eq("user_id", user.id)
                .order("created_at", { ascending: false });

            if (fetchError) throw fetchError;

            setJobs(data || []);
        } catch (err) {
            console.error(
                "Loading my daily work failed:",
                err
            );

            setError(
                err.message ||
                "Could not load your daily-work posts."
            );
        } finally {
            setLoading(false);
        }
    }

    // ======================================
    // HANDLE FORM INPUT
    // ======================================

    function handleChange(event) {
        const {
            name,
            value,
            type,
            checked,
        } = event.target;

        setForm((previous) => ({
            ...previous,
            [name]: type === "checkbox" ? checked : value,
        }));
    }

    // ======================================
    // START EDITING
    // ======================================

    function startEditing(job) {
        setEditingId(job.id);
        setForm(createEditForm(job));

        setError("");
        setMessage("");

        window.scrollTo({
            top: 0,
            behavior: "smooth",
        });
    }

    // ======================================
    // CANCEL EDITING
    // ======================================

    function cancelEditing() {
        setEditingId(null);
        setForm(EMPTY_FORM);
        setError("");
    }

    // ======================================
    // UPDATE DAILY WORK
    // ======================================

    async function handleUpdate(event) {
        event.preventDefault();

        setError("");
        setMessage("");

        if (!form.title.trim()) {
            setError("Please enter the work name.");
            return;
        }

        if (!form.description.trim()) {
            setError("Please enter the work description.");
            return;
        }

        if (!form.city.trim()) {
            setError("Please enter the city or area.");
            return;
        }

        if (!form.start_date || !form.deadline_date) {
            setError(
                "Please select the work date and application deadline."
            );
            return;
        }

        if (form.deadline_date > form.start_date) {
            setError(
                "The application deadline must be on or before the work date."
            );
            return;
        }

        if (!form.start_time || !form.duration_text.trim()) {
            setError(
                "Please enter the starting time and work duration."
            );
            return;
        }

        const workers = Number(form.workers_needed);

        if (
            !Number.isInteger(workers) ||
            workers < 1 ||
            workers > 500
        ) {
            setError("Enter a valid number of workers.");
            return;
        }

        if (
            form.budget_etb.trim() !== "" &&
            (
                !Number.isFinite(Number(form.budget_etb)) ||
                Number(form.budget_etb) < 0
            )
        ) {
            setError("Enter a valid payment amount.");
            return;
        }

        setSaving(true);

        try {
            const updateData = {
                title: form.title.trim(),
                description: form.description.trim(),

                region: form.region.trim() || null,
                city: form.city.trim(),

                location_detail:
                    form.location_detail.trim() || null,

                start_date: form.start_date,
                deadline_date: form.deadline_date,
                start_time: form.start_time,

                duration_text: form.duration_text.trim(),
                workers_needed: workers,

                budget_etb:
                    form.budget_etb.trim() === ""
                        ? null
                        : Number(form.budget_etb),

                budget_negotiable: form.budget_negotiable,

                contact_phone:
                    form.contact_phone.trim() || null,
            };

            const {
                data,
                error: updateError,
            } = await supabase
                .from("jobs")
                .update(updateData)
                .eq("id", editingId)
                .eq("user_id", userId)
                .select()
                .single();

            if (updateError) throw updateError;

            setJobs((previous) =>
                previous.map((job) =>
                    job.id === editingId ? data : job
                )
            );

            setEditingId(null);
            setForm(EMPTY_FORM);

            setMessage(
                "Your daily-work post was updated successfully."
            );
        } catch (err) {
            console.error(
                "Updating daily work failed:",
                err
            );

            setError(
                err.message ||
                "Could not update this post."
            );
        } finally {
            setSaving(false);
        }
    }

    // ======================================
    // DELETE DAILY WORK
    // ======================================

    async function handleDelete(job) {
        const confirmed = window.confirm(
            `Are you sure you want to delete "${job.title}"? This action cannot be undone.`
        );

        if (!confirmed) return;

        setDeletingId(job.id);
        setError("");
        setMessage("");

        try {
            const { error: deleteError } = await supabase
                .from("jobs")
                .delete()
                .eq("id", job.id)
                .eq("user_id", userId);

            if (deleteError) throw deleteError;

            setJobs((previous) =>
                previous.filter(
                    (item) => item.id !== job.id
                )
            );

            if (editingId === job.id) {
                cancelEditing();
            }

            setMessage(
                "Your daily-work post was deleted successfully."
            );
        } catch (err) {
            console.error(
                "Deleting daily work failed:",
                err
            );

            setError(
                err.message ||
                "Could not delete this post."
            );
        } finally {
            setDeletingId(null);
        }
    }

    // ======================================
    // LOADING SCREEN
    // ======================================

    if (loading) {
        return (
            <div className="my-daily-work-page">
                <div className="my-daily-work-loading">
                    Loading your daily-work posts...
                </div>
            </div>
        );
    }

    // ======================================
    // MAIN PAGE
    // ======================================

    return (
        <div className="my-daily-work-page">

            {/* PAGE HEADER */}

            <div className="my-daily-work-header">
                <div>
                    <h1>My Daily Work</h1>

                    <p>
                        View, edit, and manage the daily-work
                        posts you have published.
                    </p>
                </div>

                <Link
                    to="/post-job"
                    className="my-daily-work-create"
                >
                    <Plus size={18} />
                    Create Post
                </Link>
            </div>

            {/* ALERT MESSAGES */}

            {error && (
                <div className="my-daily-work-alert error">
                    {error}
                </div>
            )}

            {message && (
                <div className="my-daily-work-alert success">
                    {message}
                </div>
            )}

            {/* EDIT FORM */}

            {editingId && (
                <form
                    className="my-daily-work-edit-form"
                    onSubmit={handleUpdate}
                >
                    <div className="my-daily-work-edit-heading">
                        <div>
                            <h2>Edit Daily Work</h2>
                            <p>
                                Update the information for your post.
                            </p>
                        </div>

                        <button
                            type="button"
                            className="my-daily-work-icon-button"
                            onClick={cancelEditing}
                            aria-label="Close edit form"
                        >
                            <X size={20} />
                        </button>
                    </div>

                    <div className="my-daily-work-form-grid">

                        <div className="my-daily-work-field full">
                            <label>Work Name *</label>
                            <input
                                name="title"
                                value={form.title}
                                onChange={handleChange}
                                maxLength={120}
                                required
                            />
                        </div>

                        <div className="my-daily-work-field full">
                            <label>Description *</label>
                            <textarea
                                name="description"
                                value={form.description}
                                onChange={handleChange}
                                rows={4}
                                maxLength={3000}
                                required
                            />
                        </div>

                        <div className="my-daily-work-field">
                            <label>Region</label>
                            <input
                                name="region"
                                value={form.region}
                                onChange={handleChange}
                            />
                        </div>

                        <div className="my-daily-work-field">
                            <label>City / Area *</label>
                            <input
                                name="city"
                                value={form.city}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="my-daily-work-field full">
                            <label>Specific Location</label>
                            <input
                                name="location_detail"
                                value={form.location_detail}
                                onChange={handleChange}
                            />
                        </div>

                        <div className="my-daily-work-field">
                            <label>Work Date *</label>
                            <input
                                type="date"
                                name="start_date"
                                value={form.start_date}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="my-daily-work-field">
                            <label>Application Deadline *</label>
                            <input
                                type="date"
                                name="deadline_date"
                                value={form.deadline_date}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="my-daily-work-field">
                            <label>Starting Time *</label>
                            <input
                                type="time"
                                name="start_time"
                                value={form.start_time}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="my-daily-work-field">
                            <label>Work Duration *</label>
                            <input
                                name="duration_text"
                                value={form.duration_text}
                                onChange={handleChange}
                                maxLength={80}
                                required
                            />
                        </div>

                        <div className="my-daily-work-field">
                            <label>Number of Workers *</label>
                            <input
                                type="number"
                                name="workers_needed"
                                min="1"
                                max="500"
                                step="1"
                                value={form.workers_needed}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="my-daily-work-field">
                            <label>Payment per Worker (ETB)</label>
                            <input
                                type="number"
                                name="budget_etb"
                                min="0"
                                step="0.01"
                                value={form.budget_etb}
                                onChange={handleChange}
                            />
                        </div>

                        <div className="my-daily-work-field full">
                            <label>Contact Phone (Optional)</label>
                            <input
                                type="tel"
                                name="contact_phone"
                                value={form.contact_phone}
                                onChange={handleChange}
                                maxLength={20}
                            />
                        </div>

                    </div>

                    <label className="my-daily-work-checkbox">
                        <input
                            type="checkbox"
                            name="budget_negotiable"
                            checked={form.budget_negotiable}
                            onChange={handleChange}
                        />
                        Payment is negotiable
                    </label>

                    <div className="my-daily-work-form-actions">

                        <button
                            type="button"
                            className="my-daily-work-cancel"
                            onClick={cancelEditing}
                            disabled={saving}
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            className="my-daily-work-save"
                            disabled={saving}
                        >
                            <Save size={17} />
                            {saving
                                ? "Saving..."
                                : "Save Changes"}
                        </button>

                    </div>
                </form>
            )}

            {/* POST COUNT */}

            <div className="my-daily-work-summary">
                <BriefcaseBusiness size={20} />

                <span>
                    You have <strong>{jobs.length}</strong>{" "}
                    daily-work{" "}
                    {jobs.length === 1 ? "post" : "posts"}.
                </span>
            </div>

            {/* EMPTY STATE OR POSTS */}

            {jobs.length === 0 ? (

                <div className="my-daily-work-empty">

                    <div className="my-daily-work-empty-icon">
                        <BriefcaseBusiness size={32} />
                    </div>

                    <h2>No Daily Work Yet</h2>

                    <p>
                        You have not published any daily-work posts.
                        Your posts will appear here after you publish them.
                    </p>

                    <Link
                        to="/post-job"
                        className="my-daily-work-create"
                    >
                        <Plus size={18} />
                        Post Daily Work
                    </Link>

                </div>

            ) : (

                <div className="my-daily-work-list">

                    {jobs.map((job) => {
                        const status = getPostStatus(job);
                        const isEditing = editingId === job.id;

                        return (
                            <article
                                className="my-daily-work-card"
                                key={job.id}
                            >

                                {/* CARD HEADER */}

                                <div className="my-daily-work-card-top">

                                    <div>
                                        <h2>{job.title}</h2>

                                        <p className="my-daily-work-location">
                                            <MapPin size={15} />

                                            {[
                                                job.city,
                                                job.region,
                                            ]
                                                .filter(Boolean)
                                                .join(", ")}
                                        </p>
                                    </div>

                                    <span
                                        className={`my-daily-work-status ${status
                                            .toLowerCase()
                                            .replace(/\s+/g, "-")}`}
                                    >
                                        {status}
                                    </span>

                                </div>

                                {/* DESCRIPTION */}

                                <p className="my-daily-work-description">
                                    {job.description}
                                </p>

                                {/* WORK DETAILS */}

                                <div className="my-daily-work-details">

                                    <span>
                                        <CalendarDays size={16} />
                                        {formatDate(job.start_date)}
                                    </span>

                                    <span>
                                        <Clock size={16} />
                                        {job.start_time || "Time not set"}
                                    </span>

                                    <span>
                                        <Users size={16} />
                                        {job.workers_needed || 1} workers
                                    </span>

                                </div>

                                {/* PAYMENT */}

                                <div className="my-daily-work-payment">

                                    {job.budget_etb !== null &&
                                        job.budget_etb !== undefined
                                        ? `ETB ${Number(
                                            job.budget_etb
                                        ).toLocaleString()} per worker`
                                        : "Payment not specified"}

                                    {job.budget_negotiable && (
                                        <span> • Negotiable</span>
                                    )}

                                </div>

                                {/* SPECIFIC LOCATION */}

                                {job.location_detail && (
                                    <p className="my-daily-work-extra">
                                        Specific place:{" "}
                                        {job.location_detail}
                                    </p>
                                )}

                                {/* ACTION BUTTONS */}

                                <div className="my-daily-work-card-actions">

                                    <button
                                        type="button"
                                        className="my-daily-work-edit-button"
                                        onClick={() => startEditing(job)}
                                        disabled={
                                            Boolean(editingId) && !isEditing
                                        }
                                    >
                                        <Pencil size={16} />
                                        Edit
                                    </button>

                                    <button
                                        type="button"
                                        className="my-daily-work-delete-button"
                                        onClick={() => handleDelete(job)}
                                        disabled={
                                            deletingId === job.id
                                        }
                                    >
                                        <Trash2 size={16} />

                                        {deletingId === job.id
                                            ? "Deleting..."
                                            : "Delete"}
                                    </button>

                                </div>

                            </article>
                        );
                    })}

                </div>
            )}

        </div>
    );
}
