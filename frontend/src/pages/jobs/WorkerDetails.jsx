
import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { supabase } from "../../services/supabase";
import useViewTracking from "../../hooks/useViewTracking";
import "./WorkerDetails.css";

export default function WorkerDetails() {
    const { id } = useParams();
    const navigate = useNavigate();

    useViewTracking("worker_service", id);

    const [service, setService] = useState(null);
    const [profile, setProfile] = useState(null);
    const [portfolio, setPortfolio] = useState([]);

    const [selectedImage, setSelectedImage] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let active = true;

        const fetchWorkerDetails = async () => {
            setLoading(true);
            setError("");

            try {
                // 1. Get worker service.
                const { data: serviceData, error: serviceError } =
                    await supabase
                        .from("worker_services")
                        .select("*")
                        .eq("id", id)
                        .eq("moderation_status", "approved")
                        .maybeSingle();

                if (serviceError) throw serviceError;

                if (!serviceData) {
                    throw new Error(
                        "Worker service not found or not approved."
                    );
                }

                // 2. Get worker profile.
                const { data: profileData, error: profileError } =
                    await supabase
                        .from("worker_profiles")
                        .select("*")
                        .eq("user_id", serviceData.user_id)
                        .maybeSingle();

                if (profileError) throw profileError;

                // 3. Get portfolio images in display order.
                const { data: imageData, error: imageError } =
                    await supabase
                        .from("worker_portfolio_images")
                        .select("id, image_url, display_order")
                        .eq("service_id", serviceData.id)
                        .order("display_order", {
                            ascending: true,
                        });

                if (imageError) throw imageError;

                // 4. Convert storage paths into public image URLs.
                const formattedImages = (imageData || []).map((item) => {
                    const { data } = supabase.storage
                        .from("worker-portfolio")
                        .getPublicUrl(item.image_url);

                    return {
                        ...item,
                        publicUrl: data.publicUrl,
                        label:
                            Number(item.display_order) === 0
                                ? "Completed Work"
                                : "In Progress Work",
                    };
                });

                if (!active) return;

                setService(serviceData);
                setProfile(profileData);
                setPortfolio(formattedImages);
            } catch (err) {
                console.error("Worker details error:", err);

                if (active) {
                    setError(
                        err.message || "Unable to load worker details."
                    );
                }
            } finally {
                if (active) setLoading(false);
            }
        };

        if (id) {
            fetchWorkerDetails();
        }

        return () => {
            active = false;
        };
    }, [id]);

    const formatPrice = () => {
        if (service?.price === null || service?.price === undefined) {
            return "Price negotiable";
        }

        return `ETB ${Number(service.price).toLocaleString()}`;
    };

    const formatPriceUnit = () => {
        const units = {
            hour: "per hour",
            day: "per day",
            task: "per task",
            project: "per project",
        };

        return units[service?.price_unit] || "";
    };

    const skills = Array.isArray(service?.skills)
        ? service.skills
        : Array.isArray(profile?.skills)
            ? profile.skills
            : [];

    if (loading) {
        return (
            <div className="worker-details-loading">
                <div className="worker-spinner"></div>
                <p>Loading worker details...</p>
            </div>
        );
    }

    if (error || !service) {
        return (
            <div className="worker-details-error">
                <h2>Worker service unavailable</h2>
                <p>{error || "This worker service could not be found."}</p>

                <button onClick={() => navigate(-1)}>
                    Go Back
                </button>
            </div>
        );
    }

    const displayName =
        service.display_name ||
        profile?.display_name ||
        "Professional Worker";

    const location =
        service.location ||
        profile?.location ||
        "Location not provided";

    return (
        <main className="worker-details-page">

            {/* Back navigation */}
            <button
                type="button"
                className="worker-back-button"
                onClick={() => navigate(-1)}
            >
                ← Back
            </button>

            {/* Worker heading */}
            <section className="worker-details-header">
                <div className="worker-heading-info">
                    <span className="worker-category">
                        {service.category}
                    </span>

                    <h1>{displayName}</h1>

                    <p className="worker-location">
                        📍 {location}
                    </p>

                    <span
                        className={`worker-availability ${service.availability || "unavailable"
                            }`}
                    >
                        {service.availability || "Availability unknown"}
                    </span>
                </div>

                <div className="worker-price-card">
                    <span>Service price</span>

                    <strong>{formatPrice()}</strong>

                    {formatPriceUnit() && (
                        <small>{formatPriceUnit()}</small>
                    )}
                </div>
            </section>

            {/* Main content */}
            <div className="worker-details-layout">

                <section className="worker-main-content">

                    {/* Description */}
                    <div className="worker-info-card">
                        <h2>About This Service</h2>

                        <p className="worker-description">
                            {service.description ||
                                "No service description provided."}
                        </p>
                    </div>

                    {/* Skills */}
                    <div className="worker-info-card">
                        <h2>Professional Skills</h2>

                        {skills.length > 0 ? (
                            <div className="worker-skills-list">
                                {skills.map((skill, index) => (
                                    <span key={`${skill}-${index}`}>
                                        {skill}
                                    </span>
                                ))}
                            </div>
                        ) : (
                            <p>No skills provided.</p>
                        )}
                    </div>

                    {/* Experience */}
                    <div className="worker-info-card">
                        <h2>Work Experience</h2>

                        <p>
                            {service.experience ||
                                profile?.experience ||
                                "Experience not provided."}
                        </p>
                    </div>

                    {/* Portfolio */}
                    <div className="worker-info-card">
                        <h2>Work Portfolio</h2>

                        <p className="worker-portfolio-intro">
                            Examples of completed and ongoing work.
                        </p>

                        {portfolio.length > 0 ? (
                            <div className="worker-portfolio-grid">
                                {portfolio.map((item) => (
                                    <button
                                        type="button"
                                        className="worker-portfolio-item"
                                        key={item.id}
                                        onClick={() =>
                                            setSelectedImage(item)
                                        }
                                    >
                                        <img
                                            src={item.publicUrl}
                                            alt={item.label}
                                        />

                                        <span>{item.label}</span>
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <p>No portfolio images available.</p>
                        )}
                    </div>
                </section>

                {/* Sidebar */}
                <aside className="worker-details-sidebar">

                    <div className="worker-info-card">
                        <h2>Service Information</h2>

                        <div className="worker-detail-row">
                            <span>Category</span>
                            <strong>{service.category}</strong>
                        </div>

                        <div className="worker-detail-row">
                            <span>Location</span>
                            <strong>{location}</strong>
                        </div>

                        <div className="worker-detail-row">
                            <span>Availability</span>
                            <strong>
                                {service.availability || "Not specified"}
                            </strong>
                        </div>

                        <div className="worker-detail-row">
                            <span>Phone visibility</span>
                            <strong>
                                {service.phone_visibility || "On request"}
                            </strong>
                        </div>

                        <div className="worker-detail-row">
                            <span>Price unit</span>
                            <strong>
                                {formatPriceUnit() || "Not specified"}
                            </strong>
                        </div>
                    </div>

                    <div className="worker-info-card worker-profile-card">
                        <h2>Worker Profile</h2>

                        <p>
                            View more information about this worker.
                        </p>

                        <Link
                            to={`/profile/${service.user_id}`}
                            className="worker-profile-link"
                        >
                            View Public Profile
                        </Link>
                    </div>
                </aside>
            </div>

            {/* Full image viewer */}
            {selectedImage && (
                <div
                    className="worker-image-modal"
                    onClick={() => setSelectedImage(null)}
                >
                    <button
                        type="button"
                        className="worker-modal-close"
                        onClick={() => setSelectedImage(null)}
                        aria-label="Close image"
                    >
                        ×
                    </button>

                    <div
                        className="worker-modal-content"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <img
                            src={selectedImage.publicUrl}
                            alt={selectedImage.label}
                        />

                        <p>{selectedImage.label}</p>
                    </div>
                </div>
            )}
        </main>
    );
}
