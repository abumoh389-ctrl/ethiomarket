
import "./WorkerPost.css";
import { useEffect, useState } from "react";
import { supabase } from "../../services/supabase";
import useAuth from "../../hooks/useAuth";

const MAX_SIZE = 5 * 1024 * 1024;

const ALLOWED_TYPES = [
    "image/jpeg",
    "image/png",
    "image/webp",
];

export default function WorkerPost() {
    const { user } = useAuth();

    const [form, setForm] = useState({
        display_name: "",
        category: "",
        description: "",
        skills: "",
        experience: "",
        region: "",
        city: "",
        price: "",
        price_unit: "task",
        availability: "available",
        phone_visibility: "on_request",
    });

    const [completedImage, setCompletedImage] = useState(null);
    const [inProgressImage, setInProgressImage] = useState(null);

    const [completedPreview, setCompletedPreview] = useState("");
    const [inProgressPreview, setInProgressPreview] = useState("");

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    // COMPLETED IMAGE PREVIEW
    useEffect(() => {
        if (!completedImage) {
            setCompletedPreview("");
            return;
        }

        const url = URL.createObjectURL(completedImage);
        setCompletedPreview(url);

        return () => URL.revokeObjectURL(url);
    }, [completedImage]);

    // IN-PROGRESS IMAGE PREVIEW
    useEffect(() => {
        if (!inProgressImage) {
            setInProgressPreview("");
            return;
        }

        const url = URL.createObjectURL(inProgressImage);
        setInProgressPreview(url);

        return () => URL.revokeObjectURL(url);
    }, [inProgressImage]);

    // UPDATE FORM
    const update = (name, value) => {
        setForm((prev) => ({
            ...prev,
            [name]: value,
        }));
    };

    // VALIDATE IMAGE
    const handleImageChange = (e, setImage) => {
        const file = e.target.files?.[0];

        setError("");
        e.target.value = "";

        if (!file) return;

        if (!ALLOWED_TYPES.includes(file.type)) {
            setError("Only JPG, PNG, and WebP images are allowed.");
            return;
        }

        if (file.size > MAX_SIZE) {
            setError("Each image must be smaller than 5 MB.");
            return;
        }

        setImage(file);
    };

    // UPLOAD PORTFOLIO IMAGES
    const uploadPortfolio = async (serviceId) => {
        const portfolioImages = [
            {
                file: completedImage,
                display_order: 0,
            },
            {
                file: inProgressImage,
                display_order: 1,
            },
        ];

        const records = [];
        const uploadedPaths = [];

        try {
            for (const item of portfolioImages) {
                const extension =
                    item.file.name.split(".").pop()?.toLowerCase() || "jpg";

                const uniqueName =
                    globalThis.crypto?.randomUUID?.() ||
                    `${Date.now()}-${item.display_order}`;

                const path =
                    `${user.id}/${serviceId}/${uniqueName}.${extension}`;

                const { error: uploadError } = await supabase.storage
                    .from("worker-portfolio")
                    .upload(path, item.file, {
                        contentType: item.file.type,
                        upsert: false,
                    });

                if (uploadError) throw uploadError;

                uploadedPaths.push(path);

                records.push({
                    service_id: serviceId,
                    image_url: path,
                    display_order: item.display_order,
                });
            }

            const { error: dbError } = await supabase
                .from("worker_portfolio_images")
                .insert(records);

            if (dbError) throw dbError;

        } catch (err) {
            if (uploadedPaths.length > 0) {
                await supabase.storage
                    .from("worker-portfolio")
                    .remove(uploadedPaths);
            }

            throw err;
        }
    };

    // PUBLISH WORKER SERVICE
    const handleSubmit = async (e) => {
        e.preventDefault();

        setError("");
        setSuccess("");

        if (!user) {
            setError("Please log in first.");
            return;
        }

        if (form.display_name.trim().length < 2) {
            setError("Enter your professional name.");
            return;
        }

        if (!form.category.trim()) {
            setError("Select or enter a service category.");
            return;
        }

        if (!form.description.trim()) {
            setError("Enter a service description.");
            return;
        }

        if (!form.skills.trim()) {
            setError("Enter at least one skill.");
            return;
        }

        if (!form.region.trim() || !form.city.trim()) {
            setError("Region and city are required.");
            return;
        }

        if (
            form.price !== "" &&
            (!Number.isFinite(Number(form.price)) ||
                Number(form.price) < 0)
        ) {
            setError("Enter a valid price.");
            return;
        }

        if (!completedImage) {
            setError("Upload your completed work image first.");
            return;
        }

        if (!inProgressImage) {
            setError("Upload your in-progress / not completed work image.");
            return;
        }

        setLoading(true);

        try {
            // VERIFY AUTHENTICATED USER
            const {
                data: { user: authenticatedUser },
                error: authError,
            } = await supabase.auth.getUser();

            if (authError) throw authError;

            if (!authenticatedUser) {
                throw new Error(
                    "Your login session has expired. Please log in again."
                );
            }

            // CHECK ACTIVE MEMBERSHIP
            const {
                data: isActiveMember,
                error: membershipError,
            } = await supabase.rpc("is_active_member");

            if (membershipError) throw membershipError;

            if (isActiveMember !== true) {
                throw new Error(
                    "Your account is not an active member."
                );
            }

            const skills = form.skills
                .split(",")
                .map((skill) => skill.trim())
                .filter(Boolean);

            const location =
                `${form.city.trim()}, ${form.region.trim()}`;

            // CREATE OR UPDATE WORKER PROFILE
            const { error: profileError } = await supabase
                .from("worker_profiles")
                .upsert(
                    {
                        user_id: authenticatedUser.id,
                        display_name: form.display_name.trim(),
                        location,
                        skills,
                        experience: form.experience.trim(),
                        availability: form.availability,
                        phone_visibility: form.phone_visibility,
                    },
                    {
                        onConflict: "user_id",
                    }
                );

            if (profileError) throw profileError;

            // WORKER SERVICE DATA
            const serviceData = {
                user_id: authenticatedUser.id,
                display_name: form.display_name.trim(),
                category: form.category.trim(),
                description: form.description.trim(),
                skills,
                experience: form.experience.trim(),
                location,
                price: form.price
                    ? Number(form.price)
                    : null,
                price_unit: form.price_unit,
                availability: form.availability,
                phone_visibility: form.phone_visibility,

                // MUST MATCH YOUR DATABASE POLICY
                moderation_status: "approved",
            };

            console.log("Worker service data:", serviceData);

            // INSERT WORKER SERVICE
            const {
                data: service,
                error: serviceError,
            } = await supabase
                .from("worker_services")
                .insert(serviceData)
                .select("id")
                .single();

            if (serviceError) throw serviceError;

            // UPLOAD BOTH REQUIRED PORTFOLIO IMAGES
            await uploadPortfolio(service.id);

            setSuccess(
                "Your worker service has been published successfully!"
            );

            // RESET FORM
            setForm({
                display_name: "",
                category: "",
                description: "",
                skills: "",
                experience: "",
                region: "",
                city: "",
                price: "",
                price_unit: "task",
                availability: "available",
                phone_visibility: "on_request",
            });

            setCompletedImage(null);
            setInProgressImage(null);

        } catch (err) {
            console.error("Worker posting error:", err);

            setError(
                err.message || "Unable to publish your service."
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="posting-form">
            <h2>Worker / Service Posting</h2>

            <p>
                Publish your professional skills and show customers
                examples of your work.
            </p>

            {error && (
                <div className="error-message">{error}</div>
            )}

            {success && (
                <div className="success-message">{success}</div>
            )}

            <label>Professional name *</label>
            <input
                value={form.display_name}
                onChange={(e) =>
                    update("display_name", e.target.value)
                }
                required
            />

            <label>Service category *</label>
            <input
                value={form.category}
                onChange={(e) =>
                    update("category", e.target.value)
                }
                placeholder="Electrician, plumber, designer..."
                required
            />

            <label>Description *</label>
            <textarea
                value={form.description}
                onChange={(e) =>
                    update("description", e.target.value)
                }
                required
            />

            <label>Skills (separate with commas) *</label>
            <textarea
                value={form.skills}
                onChange={(e) =>
                    update("skills", e.target.value)
                }
                placeholder="Electrical installation, wiring, maintenance"
                required
            />

            <label>Experience</label>
            <input
                value={form.experience}
                onChange={(e) =>
                    update("experience", e.target.value)
                }
                placeholder="e.g. 3 years"
            />

            <label>Region *</label>
            <input
                value={form.region}
                onChange={(e) =>
                    update("region", e.target.value)
                }
                required
            />

            <label>City *</label>
            <input
                value={form.city}
                onChange={(e) =>
                    update("city", e.target.value)
                }
                required
            />

            <label>Price (ETB)</label>
            <input
                type="number"
                min="0"
                step="0.01"
                value={form.price}
                onChange={(e) =>
                    update("price", e.target.value)
                }
            />

            <label>Price unit</label>
            <select
                value={form.price_unit}
                onChange={(e) =>
                    update("price_unit", e.target.value)
                }
            >
                <option value="hour">Per hour</option>
                <option value="day">Per day</option>
                <option value="task">Per task</option>
                <option value="project">Per project</option>
            </select>

            <label>Availability</label>
            <select
                value={form.availability}
                onChange={(e) =>
                    update("availability", e.target.value)
                }
            >
                <option value="available">Available</option>
                <option value="busy">Busy</option>
                <option value="unavailable">Unavailable</option>
            </select>

            <label>Phone visibility</label>
            <select
                value={form.phone_visibility}
                onChange={(e) =>
                    update("phone_visibility", e.target.value)
                }
            >
                <option value="on_request">On request</option>
                <option value="public">Public</option>
                <option value="hidden">Hidden</option>
            </select>

            {/* COMPLETED WORK IMAGE */}
            <div className="portfolio-upload-section">
                <h3>1. Completed work image *</h3>

                <p>
                    Upload a photo showing work you have already
                    finished.
                </p>

                <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) =>
                        handleImageChange(e, setCompletedImage)
                    }
                    required={!completedImage}
                />

                {completedPreview && (
                    <div className="image-preview-item">
                        <img
                            src={completedPreview}
                            alt="Completed work preview"
                        />

                        <button
                            type="button"
                            onClick={() => setCompletedImage(null)}
                            disabled={loading}
                        >
                            Remove image
                        </button>
                    </div>
                )}
            </div>

            {/* IN-PROGRESS WORK IMAGE */}
            <div className="portfolio-upload-section">
                <h3>2. In-progress / Not completed image *</h3>

                <p>
                    Upload a photo showing work that is still being
                    done or is not yet finished.
                </p>

                <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) =>
                        handleImageChange(e, setInProgressImage)
                    }
                    required={!inProgressImage}
                />

                {inProgressPreview && (
                    <div className="image-preview-item">
                        <img
                            src={inProgressPreview}
                            alt="In-progress work preview"
                        />

                        <button
                            type="button"
                            onClick={() => setInProgressImage(null)}
                            disabled={loading}
                        >
                            Remove image
                        </button>
                    </div>
                )}
            </div>

            <p className="portfolio-help-text">
                Both images are required. You cannot publish your
                worker service with only one image.
            </p>

            <button type="submit" disabled={loading}>
                {loading ? "Publishing..." : "Publish Service"}
            </button>
        </form>
    );
}
