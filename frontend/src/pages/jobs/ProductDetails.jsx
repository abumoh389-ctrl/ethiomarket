import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import {
  MapPin, Heart, Share2, Flag, ChevronLeft, ChevronRight,
  X, Phone, MessageCircle, BadgeCheck, ImageOff, ArrowLeft,
} from "lucide-react";

import { supabase, getSignedImage, startConversation } from "../../services/supabase";
import useAuth from "../../hooks/useAuth";
import useViewTracking from "../../hooks/useViewTracking";
import AuthGateDialog from "../../components/AuthGateDialog";
import {
  getAttributeSchema,
  normaliseCategorySlug,
  renderableAttributes,
  formatAttributeValue,
  CONDITION_LABELS,
  DELIVERY_LABELS,
} from "../../lib/productAttributes";
import "./ProductDetails.css";

// ── Relative time helper (uses dayjs if available, else simple fallback) ──────
function relativeTime(dateStr) {
  if (!dateStr) return "";
  try {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins  = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days  = Math.floor(diff / 86400000);
    if (mins  <  2) return "just now";
    if (mins  < 60) return `${mins} minutes ago`;
    if (hours < 24) return `${hours} hours ago`;
    if (days  <  7) return `${days} day${days !== 1 ? "s" : ""} ago`;
    return new Date(dateStr).toLocaleDateString("en-ET", { year: "numeric", month: "short", day: "numeric" });
  } catch { return ""; }
}

function formatPrice(price) {
  const n = Number(price);
  if (!Number.isFinite(n)) return "Price unavailable";
  return `${n.toLocaleString("en-ET")} ETB`;
}

// ── Mini card for "More from seller" ─────────────────────────────────────────
function SellerMiniCard({ product }) {
  const [imgUrl, setImgUrl] = useState("");
  const imgPath = product?.images?.[0]?.image_url || "";

  useEffect(() => {
    if (!imgPath) return;
    getSignedImage("product-images", imgPath).then(url => setImgUrl(url || "")).catch(() => {});
  }, [imgPath]);

  return (
    <Link to={`/products/${product.id}`} className="pd-mini-card">
      {imgUrl
        ? <img src={imgUrl} alt={product.title} className="pd-mini-img" />
        : <div className="pd-mini-img pd-mini-img-placeholder"><ImageOff size={22} /></div>
      }
      <div className="pd-mini-info">
        <p className="pd-mini-title">{product.title}</p>
        <p className="pd-mini-price">{formatPrice(product.price_etb)}</p>
      </div>
    </Link>
  );
}

// ── Similar product card ──────────────────────────────────────────────────────
function SimilarCard({ product }) {
  const [imgUrl, setImgUrl] = useState("");
  const imgPath = product?.images?.[0]?.image_url || "";

  useEffect(() => {
    if (!imgPath) return;
    getSignedImage("product-images", imgPath).then(url => setImgUrl(url || "")).catch(() => {});
  }, [imgPath]);

  return (
    <Link to={`/products/${product.id}`} className="pd-sim-card">
      {imgUrl
        ? <img src={imgUrl} alt={product.title} className="pd-sim-img" />
        : <div className="pd-sim-img pd-sim-img-placeholder"><ImageOff size={28} /></div>
      }
      <div className="pd-sim-info">
        <p className="pd-sim-title">{product.title}</p>
        <p className="pd-sim-price">{formatPrice(product.price_etb)}</p>
        <p className="pd-sim-loc">{[product.city, product.region].filter(Boolean).join(", ")}</p>
      </div>
    </Link>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
export default function ProductDetails() {
  const { id }     = useParams();
  const navigate   = useNavigate();
  const { user }   = useAuth();
  useViewTracking("product", id);

  // ── Data state ───────────────────────────────────────────────────────────
  const [product,         setProduct]         = useState(null);
  const [images,          setImages]          = useState([]);
  const [category,        setCategory]        = useState(null);
  const [sellerProfile,   setSellerProfile]   = useState(null);
  const [sellerAvatarUrl, setSellerAvatarUrl] = useState("");
  const [publicPhone,     setPublicPhone]     = useState("");
  const [isFavorite,      setIsFavorite]      = useState(false);
  const [morePosts,       setMorePosts]       = useState([]);
  const [similarProducts, setSimilarProducts] = useState([]);
  const [loading,         setLoading]         = useState(true);
  const [error,           setError]           = useState("");

  // ── UI state ─────────────────────────────────────────────────────────────
  const [selectedIndex,  setSelectedIndex]  = useState(0);
  const [showFullscreen, setShowFullscreen] = useState(false);
  const [descExpanded,   setDescExpanded]   = useState(false);
  const [favoriteLoading,setFavoriteLoading]= useState(false);
  const [messageLoading, setMessageLoading] = useState(false);
  const [showAuthGate,   setShowAuthGate]   = useState(false);
  const [authGateReason, setAuthGateReason] = useState("");

  // ── Touch/swipe ───────────────────────────────────────────────────────────
  const touchStartX = useRef(null);

  // ── Load all product data ─────────────────────────────────────────────────
  useEffect(() => {
    if (!id) { setError("Invalid product."); setLoading(false); return; }
    let active = true;

    async function load() {
      setLoading(true);
      setError("");

      try {
        // 1. Product
        let { data: prod, error: prodErr } = await supabase
          .from("products")
          .select("*, attributes")
          .eq("id", id)
          .eq("availability", "active")
          .eq("moderation_status", "approved")
          .maybeSingle();

        // Graceful fallback if attributes column missing
        if (prodErr?.code === "42703" || prodErr?.message?.includes("attributes")) {
          ({ data: prod, error: prodErr } = await supabase
            .from("products")
            .select("*")
            .eq("id", id)
            .eq("availability", "active")
            .eq("moderation_status", "approved")
            .maybeSingle());
        }
        if (prodErr) throw prodErr;
        if (!prod)   throw new Error("Product not found or unavailable.");
        if (!active) return;
        setProduct(prod);

        // 2. Images
        const { data: imgRows } = await supabase
          .from("product_images")
          .select("image_url, display_order")
          .eq("product_id", id)
          .order("display_order", { ascending: true });

        const resolvedImages = await Promise.all(
          (imgRows || []).map(r =>
            getSignedImage("product-images", r.image_url).catch(() => null)
          )
        );
        if (!active) return;
        setImages(resolvedImages.filter(Boolean));

        // 3. Category
        if (prod.category_id) {
          const { data: cat } = await supabase
            .from("categories")
            .select("name, slug")
            .eq("id", prod.category_id)
            .maybeSingle();
          if (active) setCategory(cat);
        }

        // 4. Seller profile
        if (prod.seller_id) {
          const { data: seller } = await supabase
            .from("profiles")
            .select("full_name, avatar_path, is_verified, region, city, created_at")
            .eq("id", prod.seller_id)
            .maybeSingle();
          if (active && seller) {
            setSellerProfile(seller);
            if (seller.avatar_path) {
              const avi = await getSignedImage("avatars", seller.avatar_path).catch(() => null);
              if (active && avi) setSellerAvatarUrl(avi);
            }
          }

          // 5. Phone visibility
          const { data: settings } = await supabase
            .from("user_settings")
            .select("phone_visibility")
            .eq("user_id", prod.seller_id)
            .maybeSingle();
          const phoneVisible = settings?.phone_visibility === "public";
          if (active) setPublicPhone(phoneVisible && prod.contact_phone ? prod.contact_phone : "");

          // 6. More from seller (excluding current)
          const { data: more } = await supabase
            .from("products")
            .select("id, title, price_etb, images:product_images(image_url, display_order)")
            .eq("seller_id", prod.seller_id)
            .neq("id", id)
            .eq("availability", "active")
            .eq("moderation_status", "approved")
            .order("created_at", { ascending: false })
            .limit(4);
          if (active) setMorePosts(more || []);
        }

        // 7. Favorite status
        if (user?.id) {
          const { data: fav } = await supabase
            .from("favorites")
            .select("id")
            .eq("user_id", user.id)
            .eq("product_id", id)
            .maybeSingle();
          if (active) setIsFavorite(Boolean(fav));
        }

        // 8. Similar products
        if (prod.category_id) {
          const { data: similar } = await supabase
            .from("products")
            .select("id, title, price_etb, condition, city, region, images:product_images(image_url, display_order)")
            .eq("category_id", prod.category_id)
            .neq("id", id)
            .eq("availability", "active")
            .eq("moderation_status", "approved")
            .order("created_at", { ascending: false })
            .limit(6);
          if (active) setSimilarProducts(similar || []);
        }

      } catch (err) {
        console.error("ProductDetails error:", err);
        if (active) setError(err.message || "Unable to load product.");
      } finally {
        if (active) setLoading(false);
      }
    }

    load();
    return () => { active = false; };
  }, [id, user?.id]);

  // ── Computed specs ────────────────────────────────────────────────────────
  const categorySlug = normaliseCategorySlug(category?.slug || category?.name || "");
  const schema       = getAttributeSchema(categorySlug);
  const specs        = renderableAttributes(product, schema);

  // ── Image navigation ──────────────────────────────────────────────────────
  const prevImage = useCallback(() =>
    setSelectedIndex(i => (i > 0 ? i - 1 : images.length - 1)), [images.length]);
  const nextImage = useCallback(() =>
    setSelectedIndex(i => (i < images.length - 1 ? i + 1 : 0)), [images.length]);

  function onTouchStart(e) { touchStartX.current = e.touches[0].clientX; }
  function onTouchEnd(e) {
    if (touchStartX.current === null) return;
    const delta = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 50) { delta < 0 ? nextImage() : prevImage(); }
  }

  useEffect(() => {
    function onKey(e) {
      if (!showFullscreen) return;
      if (e.key === "Escape") setShowFullscreen(false);
      if (e.key === "ArrowLeft") prevImage();
      if (e.key === "ArrowRight") nextImage();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showFullscreen, prevImage, nextImage]);

  // ── Favorite toggle ───────────────────────────────────────────────────────
  async function toggleFavorite() {
    if (!user) {
      setAuthGateReason("Sign in to save this product to your favorites.");
      setShowAuthGate(true);
      return;
    }
    setFavoriteLoading(true);
    try {
      if (isFavorite) {
        await supabase.from("favorites").delete()
          .eq("user_id", user.id).eq("product_id", id);
        setIsFavorite(false);
      } else {
        await supabase.from("favorites").insert({ user_id: user.id, product_id: id });
        setIsFavorite(true);
      }
    } catch (err) { console.error("Favorite error:", err); }
    finally { setFavoriteLoading(false); }
  }

  // ── Share ─────────────────────────────────────────────────────────────────
  async function shareProduct() {
    const url = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: product?.title, url }).catch(() => {});
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
    }
  }

  // ── Message ───────────────────────────────────────────────────────────────
  async function handleMessage() {
    if (!user) {
      setAuthGateReason("Sign in to message this seller.");
      setShowAuthGate(true);
      return;
    }
    setMessageLoading(true);
    try {
      await startConversation({ otherUserId: product.seller_id, productId: id });
      navigate("/messages");
    } catch (err) {
      console.error("Message error:", err);
    } finally {
      setMessageLoading(false);
    }
  }

  // ── Loading / error states ────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="pd-loading">
        <div className="pd-spinner" />
        <p>Loading product…</p>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="pd-error-page">
        <div className="pd-error-box">
          <span className="pd-error-icon">!</span>
          <h2>Product unavailable</h2>
          <p>{error || "This product could not be found."}</p>
          <button className="pd-back-btn" onClick={() => navigate("/products")}>
            Back to products
          </button>
        </div>
      </div>
    );
  }

  const selectedImage = images[selectedIndex] || "";
  const conditionLabel = CONDITION_LABELS[product.condition] || product.condition || "";
  const deliveryLabel  = DELIVERY_LABELS[product.delivery_option]  || "";

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="pd-page">

      {/* BREADCRUMB */}
      <nav className="pd-breadcrumb" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span>
        <Link to="/products">Products</Link>
        {category && <><span>/</span><span>{category.name}</span></>}
        <span>/</span>
        <span>{product.title}</span>
      </nav>

      {/* BACK */}
      <button className="pd-back" onClick={() => navigate(-1)} aria-label="Go back">
        <ArrowLeft size={17} /> Back
      </button>

      {/* TWO-COLUMN LAYOUT */}
      <div className="pd-layout">

        {/* LEFT — IMAGE GALLERY */}
        <section className="pd-gallery" aria-label="Product images">
          <div
            className="pd-main-image-wrap"
            onTouchStart={onTouchStart}
            onTouchEnd={onTouchEnd}
          >
            {selectedImage
              ? <img src={selectedImage} alt={product.title} onClick={() => setShowFullscreen(true)} />
              : <div className="pd-no-image"><ImageOff size={48} /><span>No image</span></div>
            }

            {/* NAV ARROWS */}
            {images.length > 1 && (
              <>
                <button className="pd-nav-btn pd-nav-prev" onClick={prevImage} aria-label="Previous image">
                  <ChevronLeft size={20} />
                </button>
                <button className="pd-nav-btn pd-nav-next" onClick={nextImage} aria-label="Next image">
                  <ChevronRight size={20} />
                </button>
              </>
            )}

            {/* COUNTER */}
            {images.length > 1 && (
              <span className="pd-counter">{selectedIndex + 1} / {images.length}</span>
            )}
          </div>

          {/* THUMBNAILS */}
          {images.length > 1 && (
            <div className="pd-thumbs" role="list">
              {images.map((img, i) => (
                <button
                  key={i}
                  role="listitem"
                  className={`pd-thumb${i === selectedIndex ? " active" : ""}`}
                  onClick={() => setSelectedIndex(i)}
                  aria-label={`View image ${i + 1}`}
                >
                  <img src={img} alt={`${product.title} ${i + 1}`} />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* RIGHT — PRODUCT INFO */}
        <div className="pd-info">

          {/* AVAILABILITY */}
          <span className="pd-avail-badge">
            <span className="pd-avail-dot" /> Available
          </span>

          <h1 className="pd-title">{product.title}</h1>

          {/* PRICE */}
          <div className="pd-price-row">
            <span className="pd-price">{formatPrice(product.price_etb)}</span>
            {product.price_negotiable && (
              <span className="pd-negotiable-badge">Price negotiable</span>
            )}
          </div>

          {/* CONDITION + DELIVERY CHIPS */}
          <div className="pd-chips">
            {conditionLabel && <span className="pd-chip">{conditionLabel}</span>}
            {deliveryLabel  && <span className="pd-chip">{deliveryLabel}</span>}
          </div>

          {/* ACTION BUTTONS */}
          <div className="pd-actions">
            <button
              className={`pd-action-btn${isFavorite ? " saved" : ""}`}
              onClick={toggleFavorite}
              disabled={favoriteLoading}
              aria-pressed={isFavorite}
              aria-label={isFavorite ? "Remove from favorites" : "Save to favorites"}
            >
              <Heart size={16} fill={isFavorite ? "currentColor" : "none"} />
              {isFavorite ? "Saved" : "Save"}
            </button>
            <button className="pd-action-btn" onClick={shareProduct} aria-label="Share product">
              <Share2 size={16} /> Share
            </button>
            <button className="pd-action-btn" onClick={() => alert("Report coming soon")} aria-label="Report product">
              <Flag size={16} /> Report
            </button>
          </div>

          {/* DESCRIPTION */}
          <div className="pd-section">
            <h2 className="pd-section-title">Description</h2>
            <p className={`pd-description${descExpanded ? "" : " pd-description-collapsed"}`}>
              {product.description || "No description provided."}
            </p>
            {(product.description?.length || 0) > 400 && (
              <button className="pd-show-more" onClick={() => setDescExpanded(e => !e)}>
                {descExpanded ? "Show less" : "Show more"}
              </button>
            )}
          </div>

          {/* DYNAMIC SPECIFICATIONS */}
          {specs.length > 0 && (
            <div className="pd-section">
              <h2 className="pd-section-title">Product details</h2>
              <div className="pd-specs-grid">
                {specs.map(s => (
                  <div key={s.label} className="pd-spec-row">
                    <span className="pd-spec-label">{s.label}</span>
                    <span className="pd-spec-value">{formatAttributeValue(s.value, s.unit)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* LOCATION */}
          {(product.city || product.region || product.zone || product.area) && (
            <div className="pd-location">
              <MapPin size={15} />
              {[product.city || product.zone, product.area, product.region, "Ethiopia"]
                .filter(Boolean).join(", ")}
            </div>
          )}

          {/* SELLER CARD */}
          <div className="pd-seller-card">
            <div className="pd-seller-avi" aria-hidden="true">
              {sellerAvatarUrl
                ? <img src={sellerAvatarUrl} alt={sellerProfile?.full_name} />
                : (sellerProfile?.full_name || "S").charAt(0).toUpperCase()
              }
            </div>
            <div className="pd-seller-info">
              <div className="pd-seller-name">
                <strong>{sellerProfile?.full_name || "Seller"}</strong>
                {sellerProfile?.is_verified && (
                  <BadgeCheck size={15} className="pd-seller-verified" aria-label="Verified seller" />
                )}
              </div>
              <small>
                Member since {sellerProfile?.created_at
                  ? new Date(sellerProfile.created_at).getFullYear()
                  : "—"}
              </small>
            </div>
            {product.seller_id && (
              <Link to={`/profile/${product.seller_id}`} className="pd-seller-link">
                View profile →
              </Link>
            )}
          </div>

          {/* CONTACT BUTTONS */}
          <div className="pd-contact-buttons">
            {publicPhone && (
              <a
                href={`tel:${publicPhone.replace(/[^\d+]/g, "")}`}
                className="pd-call-btn"
                aria-label={`Call seller at ${publicPhone}`}
              >
                <Phone size={18} /> Call Seller
              </a>
            )}
            {product.seller_id && product.seller_id !== user?.id && (
              <button
                className="pd-msg-btn"
                onClick={handleMessage}
                disabled={messageLoading}
                aria-label="Send message to seller"
              >
                <MessageCircle size={18} />
                {messageLoading ? "Opening…" : "Message Seller"}
              </button>
            )}
          </div>

        </div> {/* end pd-info */}
      </div> {/* end pd-layout */}

      {/* MORE FROM THIS SELLER */}
      {morePosts.length > 0 && (
        <section className="pd-more-section" aria-label="More from this seller">
          <h2 className="pd-section-title">More from this seller</h2>
          <div className="pd-more-scroll">
            {morePosts.map(p => <SellerMiniCard key={p.id} product={p} />)}
          </div>
        </section>
      )}

      {/* SIMILAR PRODUCTS */}
      {similarProducts.length > 0 && (
        <section className="pd-similar-section" aria-label="Similar products">
          <h2 className="pd-section-title">Similar products</h2>
          <div className="pd-similar-grid">
            {similarProducts.map(p => <SimilarCard key={p.id} product={p} />)}
          </div>
        </section>
      )}

      {/* METADATA */}
      <div className="pd-metadata">
        Posted {relativeTime(product.created_at)}
        {product.id && <> · ID: {product.id.substring(0, 8)}…</>}
      </div>

      {/* AUTH GATE DIALOG */}
      <AuthGateDialog
        open={showAuthGate}
        onClose={() => setShowAuthGate(false)}
        reason={authGateReason}
      />

      {/* FULLSCREEN OVERLAY */}
      {showFullscreen && selectedImage && (
        <div
          className="pd-fullscreen"
          onClick={() => setShowFullscreen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Full-size product image"
        >
          <button className="pd-fullscreen-close" aria-label="Close">
            <X size={24} />
          </button>
          <img
            src={selectedImage}
            alt={product.title}
            onClick={e => e.stopPropagation()}
          />
          {images.length > 1 && (
            <>
              <button
                className="pd-nav-btn pd-nav-prev"
                onClick={e => { e.stopPropagation(); prevImage(); }}
                aria-label="Previous image"
              >
                <ChevronLeft size={24} />
              </button>
              <button
                className="pd-nav-btn pd-nav-next"
                onClick={e => { e.stopPropagation(); nextImage(); }}
                aria-label="Next image"
              >
                <ChevronRight size={24} />
              </button>
              <span className="pd-counter">{selectedIndex + 1} / {images.length}</span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
