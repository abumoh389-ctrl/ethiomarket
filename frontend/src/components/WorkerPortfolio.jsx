/**
 * WorkerPortfolio.jsx — Premium Worker Portfolio Detail View
 * Route: /workers/:id/portfolio
 *
 * All existing data sources (worker_services, worker_profiles,
 * worker_portfolio_images, supabase storage) are preserved.
 * Posting form is completely untouched.
 */

import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft, BadgeCheck, BriefcaseBusiness,
  MapPin, MessageCircle, Phone, Share2,
  ChevronLeft, ChevronRight, X,
  Clock3, Banknote, Star, ImageOff,
  FolderOpen, Users,
} from "lucide-react";
import { supabase } from "../services/supabase";
import useAuth from "../hooks/useAuth";
import FollowButton from "./FollowButton";
import "./WorkerPortfolio.css";

function relativeTime(dateStr) {
  if (!dateStr) return "";
  const diff  = Date.now() - new Date(dateStr).getTime();
  const days  = Math.floor(diff / 86400000);
  if (days < 1)  return "Today";
  if (days < 7)  return `${days}d ago`;
  if (days < 30) return `${Math.floor(days / 7)}w ago`;
  return new Date(dateStr).toLocaleDateString("en-ET", { month: "short", year: "numeric" });
}

export default function WorkerPortfolio() {
  const { id }   = useParams();
  const navigate  = useNavigate();
  const { user }  = useAuth();

  const [service,  setService]  = useState(null);
  const [profile,  setProfile]  = useState(null);
  const [images,   setImages]   = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [error,    setError]    = useState("");

  // Viewer
  const [viewerOpen,  setViewerOpen]  = useState(false);
  const [viewerIndex, setViewerIndex] = useState(0);

  // Contact menu
  const [contactOpen, setContactOpen] = useState(false);

  // ── Load data ──────────────────────────────────────────────
  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true); setError("");

    async function load() {
      try {
        // 1. Service
        const { data: svc, error: svcErr } = await supabase
          .from("worker_services")
          .select("*")
          .eq("id", id)
          .eq("moderation_status", "approved")
          .maybeSingle();
        if (svcErr) throw svcErr;
        if (!svc)   throw new Error("Portfolio not found.");

        // 2. Profile
        const { data: prof } = await supabase
          .from("worker_profiles")
          .select("*")
          .eq("user_id", svc.user_id)
          .maybeSingle();

        // 3. Portfolio images
        const { data: imgRows, error: imgErr } = await supabase
          .from("worker_portfolio_images")
          .select("id, image_url, caption, display_order")
          .eq("service_id", svc.id)
          .order("display_order", { ascending: true });
        if (imgErr) throw imgErr;

        const formatted = (imgRows || []).map(row => {
          const { data } = supabase.storage
            .from("worker-portfolio")
            .getPublicUrl(row.image_url);
          return { id: row.id, url: data?.publicUrl || "", caption: row.caption || "", order: row.display_order };
        });

        if (!active) return;
        setService(svc);
        setProfile(prof || null);
        setImages(formatted.filter(i => i.url));
      } catch (e) {
        if (active) setError(e.message || "Unable to load portfolio.");
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => { active = false; };
  }, [id]);

  // ── Viewer keyboard / scroll lock ─────────────────────────
  useEffect(() => {
    if (!viewerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e) {
      if (e.key === "Escape")     setViewerOpen(false);
      if (e.key === "ArrowLeft")  setViewerIndex(i => Math.max(0, i - 1));
      if (e.key === "ArrowRight") setViewerIndex(i => Math.min(images.length - 1, i + 1));
    }
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [viewerOpen, images.length]);

  function openViewer(idx) { setViewerIndex(idx); setViewerOpen(true); }

  // ── Derived values ─────────────────────────────────────────
  const name = service?.display_name || profile?.display_name || "Professional Worker";
  const category = service?.category || "Professional Service";
  const location = [service?.city || profile?.city, service?.region || profile?.region].filter(Boolean).join(", ") || "Ethiopia";
  const description = String(service?.description || "").trim();
  const skills = (() => {
    const raw = service?.skills || profile?.skills;
    if (!raw) return [];
    return Array.isArray(raw) ? raw : String(raw).split(",").map(s => s.trim()).filter(Boolean);
  })();
  const price = service?.price;
  const priceUnit = service?.price_unit || "task";
  const avail = service?.availability;
  const availLabel = { available: "Available", available_now: "Available", busy: "Busy", unavailable: "Unavailable" }[avail];
  const availColor = { available: "avail-green", available_now: "avail-green", busy: "avail-amber", unavailable: "avail-gray" }[avail] || "avail-gray";
  const rating = Number(service?.rating_avg || 0);
  const ratingCount = Number(service?.rating_count || 0);
  const isVerified = Boolean(service?.is_verified);
  const publicPhone = service?.phone_visibility === "public" ? String(service?.phone || "").trim() : "";
  const isOwn = user?.id === service?.user_id;
  const experience = service?.experience_years ?? service?.experience ?? profile?.experience_years ?? null;
  const initials = name.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase();

  async function share() {
    const url = window.location.href;
    if (navigator.share) await navigator.share({ title: `${name} portfolio`, url }).catch(() => {});
    else if (navigator.clipboard) await navigator.clipboard.writeText(url);
  }

  // ── Loading / error ────────────────────────────────────────
  if (loading) return (
    <main className="wp-page">
      <div className="wp-loading">
        <div className="wp-spinner" />
        <span>Loading portfolio…</span>
      </div>
    </main>
  );

  if (error || !service) return (
    <main className="wp-page">
      <div className="wp-error">
        <ImageOff size={40} />
        <h2>Portfolio unavailable</h2>
        <p>{error || "This portfolio could not be found."}</p>
        <button type="button" onClick={() => navigate(-1)}>
          <ArrowLeft size={15} /> Go back
        </button>
      </div>
    </main>
  );

  return (
    <main className="wp-page">

      {/* ── Back ── */}
      <button type="button" className="wp-back" onClick={() => navigate(-1)}>
        <ArrowLeft size={15} /> Back
      </button>

      {/* ── Hero header ── */}
      <div className="wp-hero">
        {/* Cover strip using first image */}
        <div className="wp-hero-cover" aria-hidden="true">
          {images[0]?.url && <img src={images[0].url} alt="" />}
        </div>

        <div className="wp-hero-body">
          <div className="wp-hero-avatar" aria-hidden="true">
            {images[0]?.url
              ? <img src={images[0].url} alt={name} />
              : <span>{initials}</span>
            }
          </div>

          <div className="wp-hero-info">
            <div className="wp-hero-name-row">
              <h1>{name}</h1>
              {isVerified && <BadgeCheck size={18} className="wp-verified" aria-label="Verified" />}
            </div>

            <p className="wp-hero-category">
              <BriefcaseBusiness size={13} /> {category}
            </p>

            <div className="wp-hero-meta">
              <span><MapPin size={12} /> {location}</span>
              {availLabel && (
                <span className={`wp-avail ${availColor}`}>
                  <span className="wp-avail-dot" />{availLabel}
                </span>
              )}
              {rating > 0 && (
                <span className="wp-rating">
                  <Star size={12} fill="currentColor" /> {rating.toFixed(1)} ({ratingCount})
                </span>
              )}
              {experience && (
                <span><BriefcaseBusiness size={12} /> {experience}y exp.</span>
              )}
            </div>
          </div>

          <div className="wp-hero-actions">
            <FollowButton followedId={service.worker_profile_id || service.user_id || id} />

            {!isOwn && (
              <button type="button" className="wp-btn wp-btn-primary" onClick={() => navigate("/messages")}>
                <MessageCircle size={14} /> Message
              </button>
            )}

            {!isOwn && (
              <div className="wp-contact-wrap">
                <button type="button" className="wp-btn wp-btn-outline" onClick={() => setContactOpen(v => !v)}>
                  <Phone size={14} /> Contact
                </button>
                {contactOpen && (
                  <div className="wp-contact-menu">
                    {publicPhone && (
                      <a href={`tel:${publicPhone.replace(/[^\d+]/g, "")}`} className="wp-contact-item">
                        <Phone size={13} /> {publicPhone}
                      </a>
                    )}
                    <button type="button" className="wp-contact-item" onClick={() => { setContactOpen(false); navigate("/messages"); }}>
                      <MessageCircle size={13} /> Message
                    </button>
                  </div>
                )}
              </div>
            )}

            <button type="button" className="wp-btn wp-btn-ghost" onClick={share} aria-label="Share">
              <Share2 size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* ── Stats strip ── */}
      <div className="wp-stats-strip">
        {price && (
          <div className="wp-stat">
            <Banknote size={15} />
            <span>
              <strong>{Number(price).toLocaleString("en-ET")} ETB</strong>
              <small>per {priceUnit}</small>
            </span>
          </div>
        )}
        {images.length > 0 && (
          <div className="wp-stat">
            <FolderOpen size={15} />
            <span>
              <strong>{images.length}</strong>
              <small>portfolio {images.length === 1 ? "photo" : "photos"}</small>
            </span>
          </div>
        )}
        {rating > 0 && (
          <div className="wp-stat">
            <Star size={15} />
            <span>
              <strong>{rating.toFixed(1)}</strong>
              <small>{ratingCount} reviews</small>
            </span>
          </div>
        )}
        {skills.length > 0 && (
          <div className="wp-stat">
            <Users size={15} />
            <span>
              <strong>{skills.length}</strong>
              <small>skills</small>
            </span>
          </div>
        )}
      </div>

      {/* ── About ── */}
      {description && (
        <section className="wp-section">
          <h2 className="wp-section-title">About this service</h2>
          <p className="wp-about">{description}</p>
        </section>
      )}

      {/* ── Skills ── */}
      {skills.length > 0 && (
        <section className="wp-section">
          <h2 className="wp-section-title">Skills & specialties</h2>
          <div className="wp-skills">
            {skills.map((s, i) => <span key={i} className="wp-skill">{s}</span>)}
          </div>
        </section>
      )}

      {/* ── Portfolio gallery ── */}
      {images.length > 0 && (
        <section className="wp-section">
          <h2 className="wp-section-title">Portfolio work</h2>
          <div className="wp-gallery">
            {images.map((img, idx) => (
              <button
                key={img.id}
                type="button"
                className={`wp-gallery-item${idx === 0 ? " wp-gallery-featured" : ""}`}
                onClick={() => openViewer(idx)}
                aria-label={`View ${img.caption || "portfolio image " + (idx + 1)}`}
              >
                <img src={img.url} alt={img.caption || `${name} work ${idx + 1}`} loading={idx < 4 ? "eager" : "lazy"} />
                {img.caption && <span className="wp-gallery-caption">{img.caption}</span>}
                <span className="wp-gallery-overlay" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      )}

      {images.length === 0 && (
        <div className="wp-no-gallery">
          <ImageOff size={36} />
          <p>No portfolio images have been uploaded yet.</p>
        </div>
      )}

      {/* ── View service link ── */}
      <div className="wp-service-link">
        <Link to={`/workers/${id}`} className="wp-btn wp-btn-outline wp-btn-block">
          <BriefcaseBusiness size={15} />
          View service details
        </Link>
      </div>

      {/* ── Fullscreen viewer ── */}
      {viewerOpen && images.length > 0 && (
        <div
          className="wp-viewer"
          onClick={() => setViewerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Portfolio image viewer"
        >
          <button type="button" className="wp-viewer-close" onClick={() => setViewerOpen(false)} aria-label="Close">
            <X size={22} />
          </button>

          {viewerIndex > 0 && (
            <button type="button" className="wp-viewer-nav wp-viewer-prev"
              onClick={e => { e.stopPropagation(); setViewerIndex(i => i - 1); }} aria-label="Previous image">
              <ChevronLeft size={26} />
            </button>
          )}

          <div className="wp-viewer-content" onClick={e => e.stopPropagation()}>
            <img src={images[viewerIndex].url} alt={images[viewerIndex].caption || `${name} portfolio`} />
            {images[viewerIndex].caption && (
              <p className="wp-viewer-caption">{images[viewerIndex].caption}</p>
            )}
          </div>

          {viewerIndex < images.length - 1 && (
            <button type="button" className="wp-viewer-nav wp-viewer-next"
              onClick={e => { e.stopPropagation(); setViewerIndex(i => i + 1); }} aria-label="Next image">
              <ChevronRight size={26} />
            </button>
          )}

          <div className="wp-viewer-counter">{viewerIndex + 1} / {images.length}</div>
        </div>
      )}
    </main>
  );
}
