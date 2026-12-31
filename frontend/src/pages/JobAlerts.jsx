import { useEffect, useMemo, useState } from "react";
import {
    BellRing,
    Plus,
    Trash2,
    MapPin,
    BriefcaseBusiness,
    Building2,
    Pencil,
    X,
    AlertCircle,
} from "lucide-react";
import { apiGet, apiPost, apiPatch, apiRequest } from "../services/api";
import useAuth from "../hooks/useAuth";
import "./JobAlerts.css";

// -----------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------

function parseArray(value) {
    if (!value) return [];
    if (Array.isArray(value)) return value;
    return String(value)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
}

const EMPTY_FORM = {
    name: "",
    professions: "",
    category: "both",
    location: "",
    job_type: "Any",
    organization: "",
};

// -----------------------------------------------------------------------
// Component
// -----------------------------------------------------------------------

export default function JobAlerts() {
    const { user } = useAuth();

    const [alerts, setAlerts] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [search, setSearch] = useState("");

    // form state: null = closed, "new" = creating, alertId = editing
    const [formMode, setFormMode] = useState(null);
    const [formData, setFormData] = useState(EMPTY_FORM);
    const [formSaving, setFormSaving] = useState(false);
    const [formError, setFormError] = useState(null);

    // -----------------------------------------------------------------------
    // Load alerts
    // -----------------------------------------------------------------------

    async function loadAlerts() {
        setLoading(true);
        setError(null);
        try {
            const data = await apiGet("/alerts");
            setAlerts(Array.isArray(data) ? data : data?.alerts ?? []);
        } catch (err) {
            setError(err.message ?? "Could not load job alerts.");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        if (user) loadAlerts();
    }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

    // -----------------------------------------------------------------------
    // Filtered list
    // -----------------------------------------------------------------------

    const filtered = useMemo(() => {
        const q = search.toLowerCase();
        return alerts.filter((alert) => {
            if (!q) return true;
            const professions = parseArray(alert.professions ?? alert.profession).join(" ");
            return [alert.name, professions, alert.location, alert.category, alert.organization]
                .filter(Boolean)
                .join(" ")
                .toLowerCase()
                .includes(q);
        });
    }, [alerts, search]);

    // -----------------------------------------------------------------------
    // Form helpers
    // -----------------------------------------------------------------------

    function openCreate() {
        setFormData(EMPTY_FORM);
        setFormError(null);
        setFormMode("new");
    }

    function openEdit(alert) {
        setFormData({
            name: alert.name ?? "",
            professions: parseArray(alert.professions ?? alert.profession).join(", "),
            category: alert.category ?? "both",
            location: alert.location ?? "",
            job_type: alert.job_type ?? "Any",
            organization: alert.organization ?? "",
        });
        setFormError(null);
        setFormMode(alert.id);
    }

    function closeForm() {
        setFormMode(null);
        setFormError(null);
    }

    function fieldChange(e) {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    }

    function buildPayload() {
        return {
            name: formData.name.trim(),
            professions: parseArray(formData.professions),
            category: formData.category,
            location: formData.location.trim() || null,
            job_type: formData.job_type,
            organization: formData.organization.trim() || null,
        };
    }

    // -----------------------------------------------------------------------
    // CRUD actions
    // -----------------------------------------------------------------------

    async function handleSubmit(e) {
        e.preventDefault();
        if (!formData.name.trim()) {
            setFormError("Alert name is required.");
            return;
        }
        setFormSaving(true);
        setFormError(null);
        try {
            const payload = buildPayload();
            if (formMode === "new") {
                const created = await apiPost("/alerts", payload);
                const newAlert = created?.alert ?? created;
                setAlerts((prev) => [newAlert, ...prev]);
            } else {
                const updated = await apiPatch(`/alerts/${formMode}`, payload);
                const updatedAlert = updated?.alert ?? updated;
                setAlerts((prev) =>
                    prev.map((a) => (a.id === formMode ? { ...a, ...updatedAlert } : a))
                );
            }
            closeForm();
        } catch (err) {
            // Graceful fallback: if backend route is missing, upsert locally
            if (
                err.message?.includes("404") ||
                err.message?.includes("Not Found") ||
                err.message?.includes("Please log in")
            ) {
                const payload = buildPayload();
                if (formMode === "new") {
                    const local = { id: `local-${Date.now()}`, ...payload, enabled: true };
                    setAlerts((prev) => [local, ...prev]);
                } else {
                    setAlerts((prev) =>
                        prev.map((a) => (a.id === formMode ? { ...a, ...payload } : a))
                    );
                }
                closeForm();
                return;
            }
            setFormError(err.message ?? "Failed to save alert.");
        } finally {
            setFormSaving(false);
        }
    }

    async function handleToggle(alert) {
        const updated = { ...alert, enabled: !alert.enabled };
        setAlerts((prev) => prev.map((a) => (a.id === alert.id ? updated : a)));
        try {
            await apiPatch(`/alerts/${alert.id}`, { enabled: !alert.enabled });
        } catch {
            // Revert on error
            setAlerts((prev) => prev.map((a) => (a.id === alert.id ? alert : a)));
        }
    }

    async function handleDelete(id) {
        setAlerts((prev) => prev.filter((a) => a.id !== id));
        try {
            await apiRequest(`/alerts/${id}`, { method: "DELETE" });
        } catch {
            // If backend fails, the item is already gone from local state;
            // reload to restore if needed
            loadAlerts();
        }
    }

    // -----------------------------------------------------------------------
    // Not logged in
    // -----------------------------------------------------------------------

    if (!user) {
        return (
            <main className="job-alerts-page">
                <div className="job-alert-empty">
                    Please sign in to manage your job alerts.
                </div>
            </main>
        );
    }

    // -----------------------------------------------------------------------
    // UI
    // -----------------------------------------------------------------------

    const isEditing = formMode !== null && formMode !== "new";

    return (
        <main className="job-alerts-page">
            <header className="job-alerts-header">
                <div>
                    <span>JOB OPPORTUNITIES</span>
                    <h1>My job alerts</h1>
                    <p>Choose when and where EthioMarket should highlight matching work.</p>
                </div>
                <button type="button" onClick={formMode ? closeForm : openCreate}>
                    {formMode ? <X size={17} /> : <Plus size={17} />}
                    {formMode ? "Cancel" : "New alert"}
                </button>
            </header>

            {/* CREATE / EDIT FORM */}
            {formMode !== null && (
                <form className="job-alert-form" onSubmit={handleSubmit}>
                    <label>
                        Alert name *
                        <input
                            name="name"
                            required
                            value={formData.name}
                            onChange={fieldChange}
                            placeholder="Painter jobs near me"
                        />
                    </label>

                    <label>
                        Professions (comma-separated)
                        <input
                            name="professions"
                            value={formData.professions}
                            onChange={fieldChange}
                            placeholder="Painter, Plumber"
                        />
                    </label>

                    <label>
                        Category
                        <select name="category" value={formData.category} onChange={fieldChange}>
                            <option value="both">Daily &amp; Organization</option>
                            <option value="daily">Daily work</option>
                            <option value="organization">Organization jobs</option>
                        </select>
                    </label>

                    <label>
                        Location
                        <input
                            name="location"
                            value={formData.location}
                            onChange={fieldChange}
                            placeholder="Addis Ababa"
                        />
                    </label>

                    <label>
                        Job type
                        <select name="job_type" value={formData.job_type} onChange={fieldChange}>
                            <option value="Any">Any</option>
                            <option value="Full-time">Full-time</option>
                            <option value="Part-time">Part-time</option>
                            <option value="Contract">Contract</option>
                        </select>
                    </label>

                    <label>
                        Organization (optional)
                        <input
                            name="organization"
                            value={formData.organization}
                            onChange={fieldChange}
                            placeholder="Company name"
                        />
                    </label>

                    {formError && (
                        <div
                            style={{
                                gridColumn: "1 / -1",
                                padding: "8px 10px",
                                background: "#fff4f4",
                                border: "1px solid #ffd0d0",
                                borderRadius: 7,
                                color: "#bd3030",
                                fontSize: 12,
                                display: "flex",
                                alignItems: "center",
                                gap: 6,
                            }}
                        >
                            <AlertCircle size={14} />
                            {formError}
                        </div>
                    )}

                    <button type="submit" disabled={formSaving}>
                        {formSaving
                            ? "Saving…"
                            : isEditing
                            ? "Update alert"
                            : "Create alert"}
                    </button>
                </form>
            )}

            {/* SEARCH */}
            <div className="job-alert-search">
                <BellRing size={18} />
                <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search your alerts"
                />
            </div>

            {/* ERROR */}
            {error && (
                <div
                    style={{
                        margin: "12px 0",
                        padding: "10px 13px",
                        background: "#fff4f4",
                        border: "1px solid #ffd0d0",
                        borderRadius: 8,
                        color: "#bd3030",
                        fontSize: 12,
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                    }}
                >
                    <AlertCircle size={15} />
                    {error}{" "}
                    <button
                        type="button"
                        style={{
                            background: "none",
                            border: "none",
                            color: "#bd3030",
                            fontWeight: 700,
                            cursor: "pointer",
                            textDecoration: "underline",
                        }}
                        onClick={loadAlerts}
                    >
                        Retry
                    </button>
                </div>
            )}

            {/* LOADING */}
            {loading && (
                <div className="job-alert-empty" style={{ padding: 32 }}>
                    Loading your alerts…
                </div>
            )}

            {/* LIST */}
            {!loading && (
                <section className="job-alert-list">
                    {filtered.map((alert) => {
                        const professions = parseArray(alert.professions ?? alert.profession);
                        return (
                            <article className="job-alert-card" key={alert.id}>
                                <div className="job-alert-icon">
                                    <BellRing size={20} />
                                </div>

                                <div className="job-alert-details">
                                    <h2>{alert.name}</h2>
                                    {professions.length > 0 && (
                                        <div>
                                            <BriefcaseBusiness size={14} />
                                            {professions.join(", ")}
                                        </div>
                                    )}
                                    {alert.location && (
                                        <div>
                                            <MapPin size={14} />
                                            {alert.location}
                                        </div>
                                    )}
                                    <div>
                                        <Building2 size={14} />
                                        {alert.category ?? "both"} · {alert.job_type ?? "Any"}
                                        {alert.organization ? ` · ${alert.organization}` : ""}
                                    </div>
                                </div>

                                <div className="job-alert-controls">
                                    <label className="job-alert-toggle">
                                        <input
                                            type="checkbox"
                                            checked={alert.enabled !== false}
                                            onChange={() => handleToggle(alert)}
                                        />
                                        <span />
                                        {alert.enabled !== false ? "Enabled" : "Paused"}
                                    </label>

                                    <button
                                        type="button"
                                        title="Edit alert"
                                        style={{
                                            width: 36,
                                            height: 36,
                                            display: "grid",
                                            placeItems: "center",
                                            border: "1px solid #d0e2d9",
                                            borderRadius: 8,
                                            background: "#fff",
                                            color: "#087f5b",
                                            cursor: "pointer",
                                        }}
                                        onClick={() => openEdit(alert)}
                                        aria-label={`Edit ${alert.name}`}
                                    >
                                        <Pencil size={15} />
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => handleDelete(alert.id)}
                                        aria-label={`Delete ${alert.name}`}
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            </article>
                        );
                    })}

                    {filtered.length === 0 && !loading && (
                        <div className="job-alert-empty">
                            {alerts.length === 0
                                ? "You have no job alerts yet. Click \"New alert\" to create one."
                                : "No job alerts match your search."}
                        </div>
                    )}
                </section>
            )}
        </main>
    );
}
