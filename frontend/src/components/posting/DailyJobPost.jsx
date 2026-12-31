
import { useEffect, useState } from "react";
import { supabase } from "../../services/supabase";
import "./DailyJobPost.css";

// ============================================
// ETHIOPIAN CALENDAR
// ============================================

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

// Get current Ethiopian date
function getEthiopianDate(date) {
    const parts = ethiopianFormatter.formatToParts(date);

    return {
        year: Number(parts.find(p => p.type === "year").value),
        month: Number(parts.find(p => p.type === "month").value),
        day: Number(parts.find(p => p.type === "day").value),
    };
}

// Ethiopian month days
function getMonthDays(year, month) {
    if (month !== 13) return 30;

    return year % 4 === 3 ? 6 : 5;
}

// Default date:
// Current Ethiopian month and year,
// but the user selects the day.
function createEmptyDate() {
    const today = getEthiopianDate(new Date());

    return {
        year: String(today.year),
        month: String(today.month),
        day: "",
    };
}

// Convert Ethiopian date to Gregorian ISO date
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

// ============================================
// ETHIOPIAN DATE FIELDS
// ============================================

function EthiopianDateFields({
    label,
    value,
    onChange,
    required = false,
}) {
    const currentYear = getEthiopianDate(new Date()).year;

    // Allow current year and five future years
    const years = Array.from(
        { length: 6 },
        (_, index) => currentYear + index
    );

    const selectedYear = Number(value.year);
    const selectedMonth = Number(value.month);

    const monthDays =
        selectedYear && selectedMonth
            ? getMonthDays(selectedYear, selectedMonth)
            : 30;

    function update(part, newValue) {
        const updated = {
            ...value,
            [part]: newValue,
        };

        // Reset day when month or year changes
        if (part === "year" || part === "month") {
            updated.day = "";
        }

        onChange(updated);
    }

    return (
        <div className="daily-job-field">

            <label>
                {label} {required && "*"}
            </label>

            <div className="ethiopian-date-grid">

                {/* DAY */}
                <select
                    value={value.day}
                    onChange={(e) => update("day", e.target.value)}
                    required={required}
                >
                    <option value="">Day / ቀን</option>

                    {Array.from(
                        { length: monthDays },
                        (_, index) => index + 1
                    ).map(day => (
                        <option key={day} value={day}>
                            {day}
                        </option>
                    ))}
                </select>

                {/* MONTH */}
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

                {/* YEAR */}
                <select
                    value={value.year}
                    onChange={(e) => update("year", e.target.value)}
                    required={required}
                >
                    <option value="">Year / ዓመት</option>

                    {years.map(year => (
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

// ============================================
// MAIN COMPONENT
// ============================================

export default function DailyJobPost() {

    const [form, setForm] = useState(createInitialForm);

    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    // ========================================
    // EXPIRE OLD JOBS
    // ========================================

    useEffect(() => {

        async function expireJobs() {
            const { error } = await supabase.rpc("expire_daily_jobs");

            if (error) {
                console.error("Job expiration error:", error);
            }
        }

        expireJobs();

    }, []);

    // ========================================
    // UPDATE FORM FIELDS
    // ========================================

    function updateField(event) {

        const { name, value, type, checked } = event.target;

        setForm(previous => ({
            ...previous,
            [name]: type === "checkbox" ? checked : value,
        }));
    }

    // ========================================
    // VALIDATION
    // ========================================

    function validateForm() {

        if (!form.title.trim()) {
            return "Please enter the work name / እባክዎ የሥራውን ስም ያስገቡ።";
        }

        if (!form.description.trim()) {
            return "Please describe the work / እባክዎ የሥራውን መግለጫ ያስገቡ።";
        }

        if (!form.city.trim()) {
            return "Please enter the city or area / ከተማውን ወይም አካባቢውን ያስገቡ።";
        }

        const startDate = ethiopianToGregorian(form.startDate);
        const deadlineDate = ethiopianToGregorian(form.deadlineDate);

        if (!startDate) {
            return "Please select a valid work date / ትክክለኛ የሥራ ቀን ይምረጡ።";
        }

        if (!deadlineDate) {
            return "Please select an application deadline / የማመልከቻ የመጨረሻ ቀን ይምረጡ።";
        }

        // Compare using Ethiopia's calendar date
        const today = new Intl.DateTimeFormat("en-CA", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            timeZone: "Africa/Addis_Ababa",
        }).format(new Date());

        if (startDate < today) {
            return "The work date cannot be in the past / የሥራ ቀኑ ያለፈ መሆን አይችልም።";
        }

        if (deadlineDate < today) {
            return "The deadline cannot be in the past / የማመልከቻ ቀኑ ያለፈ መሆን አይችልም።";
        }

        if (deadlineDate > startDate) {
            return "The application deadline must be on or before the work date / የማመልከቻ ቀኑ ከሥራው ቀን በፊት ወይም በዚያው ቀን መሆን አለበት።";
        }

        if (!form.start_time) {
            return "Please select the starting time / የመጀመሪያ ሰዓት ይምረጡ።";
        }

        if (!form.duration_text.trim()) {
            return "Please enter the work duration / የሥራውን ቆይታ ያስገቡ።";
        }

        const workers = Number(form.workers_needed);

        if (
            !Number.isInteger(workers) ||
            workers < 1 ||
            workers > 500
        ) {
            return "Enter a valid number of workers / ትክክለኛ የሠራተኞች ብዛት ያስገቡ።";
        }

        if (
            form.budget_etb &&
            (
                !Number.isFinite(Number(form.budget_etb)) ||
                Number(form.budget_etb) < 0
            )
        ) {
            return "Enter a valid payment amount / ትክክለኛ የክፍያ መጠን ያስገቡ።";
        }

        return "";
    }

    // ========================================
    // SUBMIT FORM
    // ========================================

    async function handleSubmit(event) {

        event.preventDefault();

        setMessage("");
        setError("");

        const validationError = validateForm();

        if (validationError) {
            setError(validationError);
            return;
        }

        setLoading(true);

        try {

            const {
                data: { user },
                error: userError,
            } = await supabase.auth.getUser();

            if (userError) throw userError;

            if (!user) {
                throw new Error("Please log in before posting a job.");
            }

            const jobData = {

                user_id: user.id,

                title: form.title.trim(),
                description: form.description.trim(),

                region: form.region.trim() || null,

                city: form.city.trim(),
                location_detail: form.location_detail.trim() || null,

                // Gregorian dates stored in Supabase
                start_date: ethiopianToGregorian(form.startDate),
                deadline_date: ethiopianToGregorian(form.deadlineDate),

                start_time: form.start_time,
                duration_text: form.duration_text.trim(),

                workers_needed: Number(form.workers_needed),

                budget_etb: form.budget_etb
                    ? Number(form.budget_etb)
                    : null,

                budget_negotiable: form.budget_negotiable,

                contact_phone: form.contact_phone.trim() || null,

                job_status: "open",
                moderation_status: "approved",
            };

            const { error: insertError } = await supabase
                .from("jobs")
                .insert(jobData);

            if (insertError) throw insertError;

            // Reset form with current Ethiopian month and year
            setForm(createInitialForm());

            setMessage(
                "Your daily job has been published successfully! / የዕለት ሥራዎ በተሳካ ሁኔታ ታትሟል!"
            );

        } catch (err) {

            console.error("Daily job posting error:", err);

            setError(
                err.message ||
                "Could not publish your job. Please try again."
            );

        } finally {

            setLoading(false);

        }
    }

    // ========================================
    // UI
    // ========================================

    return (

        <div className="daily-job-page">

            <form
                className="daily-job-form"
                onSubmit={handleSubmit}
            >

                {/* HEADING */}

                <div className="daily-job-heading">

                    <h2>
                        Post a Daily Job / የዕለት ሥራ ያስታውቁ
                    </h2>

                    <p>
                        Tell people what work you need, where it is,
                        and when workers should come.
                        <br />
                        የሚያስፈልግዎትን ሥራ፣ ቦታውን እና ሠራተኞች
                        መቼ መምጣት እንዳለባቸው ይግለጹ።
                    </p>

                </div>

                {/* ALERTS */}

                {error && (
                    <div className="daily-job-alert error">
                        {error}
                    </div>
                )}

                {message && (
                    <div className="daily-job-alert success">
                        {message}
                    </div>
                )}

                {/* 1. WORK INFORMATION */}

                <div className="daily-job-section">

                    <h3>1. Work Information / የሥራ መረጃ</h3>

                    <div className="daily-job-field">

                        <label htmlFor="daily-title">
                            Name of the work / የሥራው ስም *
                        </label>

                        <input
                            id="daily-title"
                            name="title"
                            value={form.title}
                            onChange={updateField}
                            placeholder="Example: Carry construction materials / የግንባታ ዕቃዎችን ማጓጓዝ"
                            maxLength={120}
                            required
                        />

                    </div>

                    <div className="daily-job-field">

                        <label htmlFor="daily-description">
                            Describe the work / የሥራው መግለጫ *
                        </label>

                        <textarea
                            id="daily-description"
                            name="description"
                            value={form.description}
                            onChange={updateField}
                            placeholder="Explain what workers will do... / ሠራተኞች ምን ማድረግ እንዳለባቸው ይግለጹ..."
                            rows={5}
                            maxLength={3000}
                            required
                        />

                    </div>

                </div>

                {/* 2. LOCATION */}

                <div className="daily-job-section">

                    <h3>2. Work Location / የሥራ ቦታ</h3>

                    <div className="daily-job-grid">

                        <div className="daily-job-field">

                            <label htmlFor="daily-region">
                                Region (Optional) / ክልል (አማራጭ)
                            </label>

                            <input
                                id="daily-region"
                                name="region"
                                value={form.region}
                                onChange={updateField}
                                placeholder="Example: Oromia / ኦሮሚያ"
                            />

                        </div>

                        <div className="daily-job-field">

                            <label htmlFor="daily-city">
                                City / Area / ከተማ / አካባቢ *
                            </label>

                            <input
                                id="daily-city"
                                name="city"
                                value={form.city}
                                onChange={updateField}
                                placeholder="Example: Haramaya / ሐረማያ"
                                required
                            />

                        </div>

                    </div>

                    <div className="daily-job-field">

                        <label htmlFor="daily-location-detail">
                            Specific place or landmark (Optional)
                            / የተለየ ቦታ ወይም መለያ (አማራጭ)
                        </label>

                        <input
                            id="daily-location-detail"
                            name="location_detail"
                            value={form.location_detail}
                            onChange={updateField}
                            placeholder="Example: Near the university gate / ከዩኒቨርሲቲው በር አጠገብ"
                        />

                    </div>

                </div>

                {/* 3. DATE AND TIME */}

                <div className="daily-job-section">

                    <h3>3. Date and Time / ቀን እና ሰዓት</h3>

                    <EthiopianDateFields
                        label="Work Date / የሥራ ቀን"
                        value={form.startDate}
                        onChange={(value) =>
                            setForm(previous => ({
                                ...previous,
                                startDate: value,
                            }))
                        }
                        required
                    />

                    <EthiopianDateFields
                        label="Application Deadline / የማመልከቻ የመጨረሻ ቀን"
                        value={form.deadlineDate}
                        onChange={(value) =>
                            setForm(previous => ({
                                ...previous,
                                deadlineDate: value,
                            }))
                        }
                        required
                    />

                    <div className="daily-job-field">

                        <label htmlFor="daily-time">
                            Starting Time / የመጀመሪያ ሰዓት *
                        </label>

                        <input
                            id="daily-time"
                            type="time"
                            name="start_time"
                            value={form.start_time}
                            onChange={updateField}
                            required
                        />

                    </div>

                    <div className="daily-job-field">

                        <label htmlFor="daily-duration">
                            Work Duration / የሥራው ቆይታ *
                        </label>

                        <input
                            id="daily-duration"
                            name="duration_text"
                            value={form.duration_text}
                            onChange={updateField}
                            placeholder="Example: 5 hours, 1 day / 5 ሰዓት፣ 1 ቀን"
                            maxLength={80}
                            required
                        />

                    </div>

                    <p className="daily-job-help">
                        The application closes automatically after
                        the selected deadline.
                        <br />
                        የማመልከቻ ጊዜው ሲያበቃ ማስታወቂያው
                        ወደ Expired ይቀየራል።
                    </p>

                </div>

                {/* 4. WORKERS AND PAYMENT */}

                <div className="daily-job-section">

                    <h3>4. Workers and Payment / ሠራተኞች እና ክፍያ</h3>

                    <div className="daily-job-grid">

                        <div className="daily-job-field">

                            <label htmlFor="daily-workers">
                                Number of Workers / የሠራተኞች ብዛት *
                            </label>

                            <input
                                id="daily-workers"
                                type="number"
                                name="workers_needed"
                                min="1"
                                max="500"
                                step="1"
                                value={form.workers_needed}
                                onChange={updateField}
                                required
                            />

                        </div>

                        <div className="daily-job-field">

                            <label htmlFor="daily-budget">
                                Payment per Worker (ETB)
                                / ለአንድ ሠራተኛ ክፍያ (ብር)
                            </label>

                            <input
                                id="daily-budget"
                                type="number"
                                name="budget_etb"
                                min="0"
                                step="0.01"
                                value={form.budget_etb}
                                onChange={updateField}
                                placeholder="Example: 500"
                            />

                        </div>

                    </div>

                    <label className="daily-job-checkbox">

                        <input
                            type="checkbox"
                            name="budget_negotiable"
                            checked={form.budget_negotiable}
                            onChange={updateField}
                        />

                        Payment is negotiable / ክፍያው ሊደራደር ይችላል

                    </label>

                    <p className="daily-job-help">
                        Leave the payment empty if you have not
                        decided the amount.
                        <br />
                        የክፍያውን መጠን ካልወሰኑ ባዶ መተው ይችላሉ።
                    </p>

                </div>

                {/* 5. CONTACT INFORMATION */}

                <div className="daily-job-section">

                    <h3>5. Contact Information / የመገናኛ መረጃ</h3>

                    <div className="daily-job-field">

                        <label htmlFor="daily-phone">
                            Phone Number (Optional)
                            / ስልክ ቁጥር (አማራጭ)
                        </label>

                        <input
                            id="daily-phone"
                            type="tel"
                            name="contact_phone"
                            value={form.contact_phone}
                            onChange={updateField}
                            placeholder="Example: 09XXXXXXXX"
                            maxLength={20}
                        />

                        <p className="daily-job-help">
                            Workers can also contact you through the app.
                            <br />
                            ሠራተኞች በመተግበሪያውም ሊያገኙዎት ይችላሉ።
                        </p>

                    </div>

                </div>

                {/* PUBLISH BUTTON */}

                <button
                    type="submit"
                    className="daily-job-submit"
                    disabled={loading}
                >
                    {loading
                        ? "Publishing... / በመለጠፍ ላይ..."
                        : "Publish Daily Job / ሥራውን ያስታውቁ"}
                </button>

            </form>

        </div>
    );
}
