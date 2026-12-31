
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
    Plus, Search, Pencil, Trash2, X, MapPin,
    RefreshCw, Clock, ImageOff, Building2
} from "lucide-react";

import { supabase } from "../services/supabase";
import useAuth from "../hooks/useAuth";
import "./MyJobOpportunities.css";

const INITIAL_FORM = {
    organization_name: "",
    title: "",
    description: "",
    qualifications: "",
    region: "",
    city: "",
    application_deadline: "",
    application_method: "",
    application_link: "",
    contact_email: "",
    contact_phone: "",
    post_type: "text",
    poster_url: "",
};

function getStatus(job) {
    if (job.application_deadline &&
        job.application_deadline < new Date().toISOString().slice(0, 10)) {
        return "expired";
    }

    return job.status || "pending";
}

export default function MyJobOpportunities() {
    const { user } = useAuth();

    const [jobs, setJobs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [search, setSearch] = useState("");
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");
    const [editingJob, setEditingJob] = useState(null);
    const [form, setForm] = useState(INITIAL_FORM);
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState(null);

    async function loadJobs(refresh = false) {
        if (!user?.id) {
            setJobs([]);
            setLoading(false);
            return;
        }

        refresh ? setRefreshing(true) : setLoading(true);
        setError("");

        const { data, error: fetchError } = await supabase
            .from("job_posts")
            .select("*")
            .eq("publisher_id", user.id)
            .order("created_at", { ascending: false });

        if (fetchError) {
            setError(fetchError.message);
            setJobs([]);
        } else {
            setJobs(data || []);
        }

        setLoading(false);
        setRefreshing(false);
    }

    useEffect(() => {
        loadJobs();
    }, [user?.id]);

    const filteredJobs = useMemo(() => {
        const value = search.trim().toLowerCase();

        if (!value) return jobs;

        return jobs.filter((job) =>
            [
                job.title,
                job.organization_name,
                job.city,
                job.region,
            ].some((item) => item?.toLowerCase().includes(value))
        );
    }, [jobs, search]);

    function openEdit(job) {
        setEditingJob(job);
        setForm({
            ...INITIAL_FORM,
            ...job,
            application_deadline: job.application_deadline || "",
        });
        setError("");
    }

    function closeEdit() {
        if (saving) return;
        setEditingJob(null);
        setForm(INITIAL_FORM);
    }

    function changeForm(event) {
        const { name, value } = event.target;
        setForm((previous) => ({ ...previous, [name]: value }));
    }

    async function saveJob(event) {
        event.preventDefault();

        if (!form.organization_name.trim() || !form.title.trim() ||
            !form.region.trim() || !form.city.trim() ||
            !form.application_deadline) {
            setError("Please complete the required fields.");
            return;
        }

        setSaving(true);
        setError("");

        const updates = {
            organization_name: form.organization_name.trim(),
            title: form.title.trim(),
            description: form.description,
            qualifications: form.qualifications,
            region: form.region.trim(),
            city: form.city.trim(),
            application_deadline: form.application_deadline,
            application_method: form.application_method,
            application_link: form.application_link,
            contact_email: form.contact_email,
            contact_phone: form.contact_phone,
            post_type: form.post_type,
            poster_url: form.poster_url,
            updated_at: new Date().toISOString(),
        };

        const { error: updateError } = await supabase
            .from("job_posts")
            .update(updates)
            .eq("id", editingJob.id)
            .eq("publisher_id", user.id);

        setSaving(false);

        if (updateError) {
            setError(updateError.message);
            return;
        }

        setSuccess("Job opportunity updated successfully.");
        closeEdit();
        await loadJobs();
    }

    async function deleteJob(job) {
        const confirmed = window.confirm(
            `Delete "${job.title}"? This action cannot be undone.`
        );

        if (!confirmed) return;

        setDeletingId(job.id);
        setError("");

        const { error: deleteError } = await supabase
            .from("job_posts")
            .delete()
            .eq("id", job.id)
            .eq("publisher_id", user.id);

        setDeletingId(null);

        if (deleteError) {
            setError(deleteError.message);
            return;
        }

        setJobs((previous) =>
            previous.filter((item) => item.id !== job.id)
        );
        setSuccess("Job opportunity deleted successfully.");
    }

    function statusLabel(job) {
        const status = getStatus(job);

        if (status === "pending") return "Waiting for approval";
        if (status === "approved") return "Approved";
        if (status === "rejected") return "Rejected";
        return "Expired";
    }

    return (
        <main className="my-opportunities">
            <header className="opportunities-header">
                <div>
                    <span className="opportunities-eyebrow">
                        ORGANIZATION POSTS
                    </span>
                    <h1>My Job Opportunities</h1>
                    <p>Manage the job opportunities you have published.</p>
                </div>

                <div className="opportunities-header-actions">
                    <button
                        className="opportunity-refresh"
                        onClick={() => loadJobs(true)}
                        disabled={refreshing}
                        type="button"
                    >
                        <RefreshCw size={17} />
                        {refreshing ? "Refreshing..." : "Refresh"}
                    </button>

                    <Link to="/post-job" className="opportunity-add">
                        <Plus size={18} />
                        Post Opportunity
                    </Link>
                </div>
            </header>

            {error && <div className="opportunity-alert error">{error}</div>}
            {success && (
                <div className="opportunity-alert success">
                    {success}
                    <button onClick={() => setSuccess("")} type="button">
                        <X size={16} />
                    </button>
                </div>
            )}

            <section className="opportunity-toolbar">
                <div className="opportunity-total">
                    <Building2 size={21} />
                    <div>
                        <strong>{jobs.length}</strong>
                        <span>Total opportunities</span>
                    </div>
                </div>

                <div className="opportunity-search">
                    <Search size={18} />
                    <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search job title, organization or location..."
                    />
                    {search && (
                        <button onClick={() => setSearch("")} type="button">
                            <X size={16} />
                        </button>
                    )}
                </div>
            </section>

            {loading ? (
                <div className="opportunity-message">
                    <RefreshCw className="opportunity-spinner" size={25} />
                    <p>Loading your job opportunities...</p>
                </div>
            ) : filteredJobs.length === 0 ? (
                <div className="opportunity-message">
                    <Building2 size={42} />
                    <h3>{search ? "No matching opportunities" : "No job opportunities yet"}</h3>
                    <p>
                        {search
                            ? "Try another search term."
                            : "Your published job opportunities will appear here."}
                    </p>
                    {!search && (
                        <Link to="/post-job" className="opportunity-add">
                            <Plus size={18} />
                            Post Opportunity
                        </Link>
                    )}
                </div>
            ) : (
                <>
                    <div className="opportunity-list-heading">
                        <h2>All Opportunities</h2>
                        <span>
                            Showing {filteredJobs.length} of {jobs.length}
                        </span>
                    </div>

                    <section className="opportunity-grid">
                        {filteredJobs.map((job) => {
                            const status = getStatus(job);

                            return (
                                <article className="opportunity-card" key={job.id}>
                                    <div className="opportunity-poster">
                                        {job.poster_url ? (
                                            <img
                                                src={job.poster_url}
                                                alt={`${job.title} poster`}
                                            />
                                        ) : (
                                            <div className="opportunity-no-image">
                                                <ImageOff size={30} />
                                                <span>No poster image</span>
                                            </div>
                                        )}

                                        <span className={`opportunity-status ${status}`}>
                                            {statusLabel(job)}
                                        </span>
                                    </div>

                                    <div className="opportunity-card-body">
                                        <span className="opportunity-organization">
                                            {job.organization_name}
                                        </span>

                                        <h3>{job.title}</h3>

                                        <div className="opportunity-location">
                                            <MapPin size={16} />
                                            {job.city}, {job.region}
                                        </div>

                                        <div className="opportunity-deadline">
                                            <Clock size={16} />
                                            Deadline: {job.application_deadline || "Not set"}
                                        </div>

                                        <div className="opportunity-card-actions">
                                            <button
                                                type="button"
                                                className="opportunity-edit"
                                                onClick={() => openEdit(job)}
                                            >
                                                <Pencil size={16} />
                                                Edit
                                            </button>

                                            <button
                                                type="button"
                                                className="opportunity-delete"
                                                onClick={() => deleteJob(job)}
                                                disabled={deletingId === job.id}
                                            >
                                                <Trash2 size={16} />
                                                {deletingId === job.id ? "Deleting..." : "Delete"}
                                            </button>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </section>
                </>
            )}

            {editingJob && (
                <div className="opportunity-modal-backdrop" onClick={closeEdit}>
                    <form
                        className="opportunity-modal"
                        onSubmit={saveJob}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="opportunity-modal-header">
                            <div>
                                <h2>Edit Job Opportunity</h2>
                                <p>Update your job announcement details.</p>
                            </div>
                            <button type="button" onClick={closeEdit}>
                                <X size={21} />
                            </button>
                        </div>

                        {error && (
                            <div className="opportunity-alert error">{error}</div>
                        )}

                        <div className="opportunity-form-grid">
                            <label>
                                Organization name *
                                <input
                                    name="organization_name"
                                    value={form.organization_name}
                                    onChange={changeForm}
                                    required
                                />
                            </label>

                            <label>
                                Job title *
                                <input
                                    name="title"
                                    value={form.title}
                                    onChange={changeForm}
                                    required
                                />
                            </label>

                            <label>
                                Region *
                                <input
                                    name="region"
                                    value={form.region}
                                    onChange={changeForm}
                                    required
                                />
                            </label>

                            <label>
                                City *
                                <input
                                    name="city"
                                    value={form.city}
                                    onChange={changeForm}
                                    required
                                />
                            </label>

                            <label>
                                Application deadline *
                                <input
                                    type="date"
                                    name="application_deadline"
                                    value={form.application_deadline}
                                    onChange={changeForm}
                                    required
                                />
                            </label>

                            <label>
                                Application method
                                <input
                                    name="application_method"
                                    value={form.application_method || ""}
                                    onChange={changeForm}
                                />
                            </label>

                            <label className="opportunity-full-width">
                                Description
                                <textarea
                                    name="description"
                                    value={form.description || ""}
                                    onChange={changeForm}
                                    rows="4"
                                />
                            </label>

                            <label className="opportunity-full-width">
                                Qualifications
                                <textarea
                                    name="qualifications"
                                    value={form.qualifications || ""}
                                    onChange={changeForm}
                                    rows="3"
                                />
                            </label>

                            <label>
                                Application link
                                <input
                                    type="url"
                                    name="application_link"
                                    value={form.application_link || ""}
                                    onChange={changeForm}
                                />
                            </label>

                            <label>
                                Contact email
                                <input
                                    type="email"
                                    name="contact_email"
                                    value={form.contact_email || ""}
                                    onChange={changeForm}
                                />
                            </label>

                            <label>
                                Contact phone
                                <input
                                    name="contact_phone"
                                    value={form.contact_phone || ""}
                                    onChange={changeForm}
                                />
                            </label>

                            <label>
                                Post type
                                <select
                                    name="post_type"
                                    value={form.post_type}
                                    onChange={changeForm}
                                >
                                    <option value="text">Text only</option>
                                    <option value="image">Poster only</option>
                                    <option value="both">Text and poster</option>
                                </select>
                            </label>

                            <label className="opportunity-full-width">
                                Poster image URL
                                <input
                                    type="url"
                                    name="poster_url"
                                    value={form.poster_url || ""}
                                    onChange={changeForm}
                                    placeholder="https://..."
                                />
                            </label>
                        </div>

                        <div className="opportunity-modal-actions">
                            <button
                                type="button"
                                className="opportunity-cancel"
                                onClick={closeEdit}
                                disabled={saving}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="opportunity-save"
                                disabled={saving}
                            >
                                {saving ? "Saving..." : "Save Changes"}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </main>
    );
}
