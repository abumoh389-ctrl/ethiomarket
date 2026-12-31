/**
 * WorkerCard.jsx — Premium Portfolio Showcase Card
 * Completely redesigned layout. Posting form is untouched.
 * All existing data connections, routes, auth, chat and
 * favorite functionality are fully preserved.
 */

import "./WorkerCard.css";

import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import {
  MapPin,
  Star,
  BadgeCheck,
  ImageOff,
  BriefcaseBusiness,
  Heart,
  MessageCircle,
  Share2,
  ChevronLeft,
  ChevronRight,
  X,
  Clock3,
  Banknote,
  FolderOpen,
  Phone,
} from "lucide-react";

import { getSignedImage, supabase } from "../services/supabase";
import useAuth from "../hooks/useAuth";
import FollowButton from "./FollowButton";
import NewPostCard from "./NewPostCard";
import SocialActionBar from "./SocialActionBar";

// ─── Constants ────────────────────────────────────────────
const UNIT_LABELS = { hour: "hr", day: "day", task: "task", project: "proj" };
const AVAIL_COLOR = { available: "avail-green", available_now: "avail-green", busy: "avail-amber", unavailable: "avail-gray" };
const AVAIL_TEXT  = { available: "Available", available_now: "Available", busy: "Busy", unavailable: "Unavailable" };
const MAX_PREVIEW = 4; // images in gallery strip

// ─── Helpers ──────────────────────────────────────────────
function formatPrice(price, unit) {
  const n = Number(price);
  if (!Number.isFinite(n)) return null;
  const u = UNIT_LABELS[unit] || unit || "task";
  return `${n.toLocaleString("en-ET")} ETB / ${u}`;
}
function normalizeSkills(skills) {
  if (!skills) return [];
  const arr = Array.isArray(skills) ? skills : String(skills).split(",");
  return arr.map(s => String(s).trim()).filter(Boolean);
}
function getLocation(w) {
  return [w?.city, w?.region].filter(Boolean).join(", ") || w?.location || "";
}

// ─── Main Component ───────────────────────────────────────
export default function WorkerCard({ worker, preview = false }) {
  const { user }   = useAuth();
  const navigate   = useNavigate();

  // gallery images [{url, id, caption}]
  const [galleryImages, setGalleryImages]     = useState([]);
  const [galleryLoading, setGalleryLoading]   = useState(true);
  const [activeIndex, setActiveIndex]         = useState(0);

  // fullscreen viewer
  const [viewerOpen, setViewerOpen]           = useState(false);
  const [viewerIndex, setViewerIndex]         = useState(0);

  // favorite
  const [favorite, setFavorite]               = useState(false);
  const [favLoading, setFavLoading]           = useState(false);

  // contact dropdown
  const [contactOpen, setContactOpen]         = useState(false);
  const contactRef                             = useRef(null);

  if (!worker) return null;

  const serviceId       = worker?.id || null;
  const workerProfileId = worker?.worker_profile_id || null;
  const userId          = worker?.user_id || null;
  const workerName      = worker?.display_name || "Skilled worker";
  const serviceTitle    = worker?.title || worker?.category || "Professional service";
  const location        = getLocation(worker);
  const skills          = normalizeSkills(worker?.skills);
  const rating          = Number(worker?.rating_avg || 0);
  const ratingCount     = Number(worker?.rating_count || 0);
  const priceText       = formatPrice(worker?.price, worker?.price_unit);
  const description     = String(worker?.description || "").trim();
  const avail           = worker?.availability || "";
  const availColor      = AVAIL_COLOR[avail] || "avail-gray";
  const availText       = AVAIL_TEXT[avail] || null;
  const publicPhone     = worker?.phone_visibility === "public" ? String(worker?.phone || "").trim() : "";
  const isVerified      = Boolean(worker?.is_verified);
  const profileUrl      = serviceId ? `/workers/${serviceId}` : "/workers";
  const portfolioUrl    = serviceId ? `/workers/${serviceId}/portfolio` : "/workers";

  // ── Load all gallery images ──────────────────────────────
  useEffect(() => {
    if (!serviceId) { setGalleryLoading(false); return; }
    let active = true;
    setGalleryLoading(true);

    async function load() {
      try {
        const { data, error } = await supabase
          .from("worker_portfolio_images")
          .select("id, image_url, caption, display_order")
          .eq("service_id", serviceId)
          .order("display_order", { ascending: true });

        if (error) throw error;
        const rows = (data || []).slice(0, MAX_PREVIEW + 2); // load a few extras for the strip

        const resolved = await Promise.all(
          rows.map(async (row) => {
            try {
              const url = await getSignedImage("worker-portfolio", row.image_url);
              return url ? { id: row.id, url, caption: row.caption || "" } : null;
            } catch { return null; }
          })
        );

        // Fallback to avatar if no portfolio images
        let images = resolved.filter(Boolean);
        if (images.length === 0 && worker?.avatar_path) {
          try {
            const url = await getSignedImage("avatars", worker.avatar_path);
            if (url) images = [{ id: "avatar", url, caption: "" }];
          } catch {}
        }

        if (active) {
          setGalleryImages(images);
          setGalleryLoading(false);
        }
      } catch {
        if (active) setGalleryLoading(false);
      }
    }

    load();
    return () => { active = false; };
  }, [serviceId, worker?.avatar_path]);

  // ── Favorite status ──────────────────────────────────────
  useEffect(() => {
    if (preview || !user?.id || !workerProfileId) return;
    let active = true;
    supabase.from("favorites").select("id")
      .eq("user_id", user.id).eq("worker_profile_id", workerProfileId)
      .maybeSingle()
      .then(({ data }) => { if (active) setFavorite(Boolean(data)); });
    return () => { active = false; };
  }, [preview, user?.id, workerProfileId]);

  // ── Close contact on outside click ──────────────────────
  useEffect(() => {
    if (!contactOpen) return;
    function handler(e) {
      if (contactRef.current && !contactRef.current.contains(e.target)) setContactOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [contactOpen]);

  // ── Viewer keyboard ──────────────────────────────────────
  useEffect(() => {
    if (!viewerOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e) {
      if (e.key === "Escape")      { setViewerOpen(false); }
      if (e.key === "ArrowLeft")   setViewerIndex(i => Math.max(0, i - 1));
      if (e.key === "ArrowRight")  setViewerIndex(i => Math.min(galleryImages.length - 1, i + 1));
    }
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
  }, [viewerOpen, galleryImages.length]);

  // ── Actions ──────────────────────────────────────────────
  async function toggleFav(e) {
    e.preventDefault(); e.stopPropagation();
    if (preview || !user?.id || !workerProfileId || favLoading) return;
    setFavLoading(true);
    try {
      if (favorite) {
        await supabase.from("favorites").delete().eq("user_id", user.id).eq("worker_profile_id", workerProfileId);
        setFavorite(false);
      } else {
        await supabase.from("favorites").insert({ user_id: user.id, worker_profile_id: workerProfileId });
        setFavorite(true);
      }
    } catch {}
    setFavLoading(false);
  }

  async function share(e) {
    e.preventDefault();
    const url = `${window.location.origin}${portfolioUrl}`;
    if (navigator.share) await navigator.share({ title: workerName, url }).catch(() => {});
    else if (navigator.clipboard) await navigator.clipboard.writeText(url);
  }

  function openViewer(idx) {
    setViewerIndex(idx);
    setViewerOpen(true);
  }

  // ── Preview (carousel peek card) ──────────────────────────
  if (preview) {
    const img = galleryImages[0];
    return (
      <article className="wc-preview" aria-hidden="true">
        <div className="wc-preview-img">
          {img ? <img src={img.url} alt="" loading="lazy" /> : <ImageOff size={28} />}
        </div>
        <div className="wc-preview-body">
          <span className="wc-preview-name">{workerName}</span>
          <span className="wc-preview-cat"><BriefcaseBusiness size={12} />{serviceTitle}</span>
          {location && <span className="wc-preview-loc"><MapPin size={11} />{location}</span>}
        </div>
      </article>
    );
  }

  // ── Normal card ───────────────────────────────────────────
  const previewImages = galleryImages.slice(0, MAX_PREVIEW);
  const extraCount    = galleryImages.length - MAX_PREVIEW;

  return (
    <>
      <NewPostCard itemId={serviceId} createdAt={worker.created_at} className="wc-newpost">
        <article className="wc-card">

          {/* ── A. IDENTITY HEADER ── */}
          <div className="wc-header">
            <div className="wc-avatar" aria-hidden="true">
              {galleryImages[0]
                ? <img src={galleryImages[0].url} alt={workerName} />
                : <span>{workerName.charAt(0).toUpperCase()}</span>
              }
            </div>

            <div className="wc-identity">
              <div className="wc-name-row">
                <Link to={profileUrl} className="wc-name">{workerName}</Link>
                {isVerified && <BadgeCheck size={14} className="wc-verified" aria-label="Verified" />}
              </div>
              <div className="wc-meta-row">
                <span className="wc-category"><BriefcaseBusiness size={11} />{serviceTitle}</span>
                {location && <span className="wc-location"><MapPin size={11} />{location}</span>}
              </div>
              <div className="wc-badges-row">
                {availText && (
                  <span className={`wc-avail ${availColor}`}>
                    <span className="wc-avail-dot" />
                    {availText}
                  </span>
                )}
                {rating > 0 && (
                  <span className="wc-rating">
                    <Star size={11} fill="currentColor" />
                    {rating.toFixed(1)} <small>({ratingCount})</small>
                  </span>
                )}
              </div>
            </div>

            <div className="wc-header-right">
              <FollowButton followedId={workerProfileId || userId || serviceId} compact />
              <button
                type="button"
                className={`wc-fav-btn${favorite ? " active" : ""}`}
                onClick={toggleFav}
                disabled={favLoading}
                aria-label={favorite ? "Remove from saved" : "Save worker"}
              >
                <Heart size={15} fill={favorite ? "currentColor" : "none"} />
              </button>
            </div>
          </div>

          {/* ── B. SERVICE TITLE + DESCRIPTION ── */}
          <div className="wc-info">
            {description && <p className="wc-desc">{description}</p>}
          </div>

          {/* ── C. PORTFOLIO GALLERY STRIP ── */}
          {galleryLoading ? (
            <div className="wc-gallery-loading">
              <span />
              <span />
              <span />
            </div>
          ) : previewImages.length > 0 ? (
            <div className="wc-gallery">
              {previewImages.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  className={`wc-gallery-item${idx === 0 ? " primary" : ""}`}
                  onClick={() => openViewer(idx)}
                  aria-label={`View image ${idx + 1}`}
                >
                  <img src={img.url} alt={img.caption || `${workerName} work ${idx + 1}`} loading="lazy" />
                  {idx === MAX_PREVIEW - 1 && extraCount > 0 && (
                    <span className="wc-gallery-more">+{extraCount}</span>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <div className="wc-gallery-empty">
              <ImageOff size={22} />
              <span>No portfolio images yet</span>
            </div>
          )}

          {/* ── D. PRICE + META ROW ── */}
          <div className="wc-price-row">
            {priceText && (
              <span className="wc-price">
                <Banknote size={14} />
                {priceText}
              </span>
            )}
            {skills.slice(0, 3).map((s, i) => (
              <span key={i} className="wc-skill-chip">{s}</span>
            ))}
          </div>

          {/* ── E. ACTION BAR ── */}
          <div className="wc-actions">
            <SocialActionBar
              itemType="worker_service"
              itemId={serviceId}
              initialLikes={worker.likes ?? 0}
              initialViews={worker.views ?? 0}
              compact
            />

            <div className="wc-action-right">
              {/* Contact dropdown */}
              <div className="wc-contact-wrap" ref={contactRef}>
                {user && user.id !== userId && (
                  <button
                    type="button"
                    className="wc-btn wc-btn-ghost"
                    onClick={() => setContactOpen(v => !v)}
                    aria-expanded={contactOpen}
                    aria-label="Contact worker"
                  >
                    <Phone size={14} />
                  </button>
                )}
                {contactOpen && (
                  <div className="wc-contact-menu">
                    {publicPhone && (
                      <a href={`tel:${publicPhone.replace(/[^\d+]/g, "")}`} className="wc-contact-item">
                        <Phone size={13} /> {publicPhone}
                      </a>
                    )}
                    <button type="button" className="wc-contact-item" onClick={() => { setContactOpen(false); navigate("/messages"); }}>
                      <MessageCircle size={13} /> Message
                    </button>
                  </div>
                )}
              </div>

              {user && user.id !== userId && (
                <button type="button" className="wc-btn wc-btn-ghost" onClick={() => navigate("/messages")} aria-label="Message worker">
                  <MessageCircle size={14} />
                </button>
              )}

              <button type="button" className="wc-btn wc-btn-ghost" onClick={share} aria-label="Share">
                <Share2 size={14} />
              </button>

              <Link to={portfolioUrl} className="wc-btn wc-btn-primary">
                <FolderOpen size={13} />
                Portfolio
              </Link>
            </div>
          </div>

        </article>
      </NewPostCard>

      {/* ── FULLSCREEN VIEWER ── */}
      {viewerOpen && galleryImages.length > 0 && (
        <div
          className="wc-viewer"
          onClick={() => setViewerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Portfolio image viewer"
        >
          <button type="button" className="wc-viewer-close" onClick={() => setViewerOpen(false)} aria-label="Close">
            <X size={22} />
          </button>

          {viewerIndex > 0 && (
            <button type="button" className="wc-viewer-nav wc-viewer-prev"
              onClick={e => { e.stopPropagation(); setViewerIndex(i => i - 1); }} aria-label="Previous">
              <ChevronLeft size={26} />
            </button>
          )}

          <div className="wc-viewer-img" onClick={e => e.stopPropagation()}>
            <img
              src={galleryImages[viewerIndex].url}
              alt={galleryImages[viewerIndex].caption || `${workerName} work`}
            />
            {galleryImages[viewerIndex].caption && (
              <p className="wc-viewer-caption">{galleryImages[viewerIndex].caption}</p>
            )}
          </div>

          {viewerIndex < galleryImages.length - 1 && (
            <button type="button" className="wc-viewer-nav wc-viewer-next"
              onClick={e => { e.stopPropagation(); setViewerIndex(i => i + 1); }} aria-label="Next">
              <ChevronRight size={26} />
            </button>
          )}

          <div className="wc-viewer-counter">{viewerIndex + 1} / {galleryImages.length}</div>
        </div>
      )}
    </>
  );
}
