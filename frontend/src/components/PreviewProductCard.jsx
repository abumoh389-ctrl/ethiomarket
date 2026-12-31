import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getSignedImage } from "../services/supabase";
import { previewImage } from "../lib/previewPlaceholders";
import { BadgeCheck } from "lucide-react";
import "./PreviewProductCard.css";

// ============================================================================
// PREVIEW PRODUCT CARD
// Seller header ABOVE product image (proposed improvement #4)
// ============================================================================

export default function PreviewProductCard({ product }) {
    const [imageSrc, setImageSrc] = useState(null);
    const [imageFailed, setImageFailed] = useState(false);
    const [mounted, setMounted] = useState(true);

    const title = product?.title || "Untitled product";
    const sellerName = product?.seller_name || "Seller";
    const sellerId = product?.seller_id;
    const price = Number(product?.price_etb || 0);
    const locationText = [product?.city, product?.region].filter(Boolean).join(", ");
    const verified = Boolean(product?.seller_verified);
    const category = product?.category_name || "";

    useEffect(() => {
        let active = mounted;
        async function load() {
            const path = product?.images?.[0]?.image_url || product?.image_url || "";
            if (!path) {
                if (active) { setImageSrc(null); setImageFailed(true); }
                return;
            }
            try {
                const { data, error } = await getSignedImage("product-images", path);
                if (!active) return;
                if (data) { setImageSrc(data); setImageFailed(false); }
                else { setImageSrc(null); setImageFailed(true); }
            } catch {
                if (active) { setImageSrc(null); setImageFailed(true); }
            }
        }
        load();
        return () => { active = false; };
    }, [product?.images?.[0]?.image_url, product?.image_url, mounted]);

    const isPlaceholder = !imageSrc || imageFailed;
    const resolvedSrc = isPlaceholder
        ? previewImage({ category: "product", width: 400, height: 300, label: "Product Photo" })
        : imageSrc;

    return (
        <article className="preview-product-card">
            {/* SELLER HEADER — ABOVE PRODUCT IMAGE */}
            <Link to={`/profile/${sellerId}`} className="preview-seller-header" aria-label={`View ${sellerName}'s profile`}>
                <span className="preview-seller-avatar">
                    {sellerName.charAt(0).toUpperCase()}
                </span>
                <span className="preview-seller-info">
                    <span className="preview-seller-name">{sellerName}</span>
                    {verified && <BadgeCheck size={14} className="preview-seller-verified" />}
                    <small>{locationText || "Ethiopia"}</small>
                </span>
            </Link>

            {/* PRODUCT IMAGE */}
            <Link to={`/products/${product?.id}`} className="preview-product-image-wrap" aria-label={`View ${title}`}>
                <img src={resolvedSrc} alt={title} className="preview-product-img" />
                {isPlaceholder && <span className="preview-placeholder-badge">PREVIEW IMAGE</span>}
                <span className="preview-product-fav" role="button" aria-label="Add to favorites">
                    <i data-lucide="heart" size={16} />
                </span>
            </Link>

            {/* PRODUCT INFO */}
            <div className="preview-product-body">
                <div className="preview-product-meta">
                    {category && <span>{category}</span>}
                    <span>{product?.condition || "used"}</span>
                </div>
                <Link to={`/products/${product?.id}`} className="preview-product-title">{title}</Link>
                <div className="preview-product-price">
                    <strong>{price.toLocaleString("en-US")} ETB</strong>
                    {product?.price_negotiable && <span className="preview-negotiable">Negotiable</span>}
                </div>
                <div className="preview-product-location">
                    <i data-lucide="map-pin" size={13} />
                    <span>{locationText || "Location not specified"}</span>
                </div>
                <div className="preview-product-actions">
                    <Link to={`/products/${product?.id}`} className="preview-product-view">
                        <i data-lucide="eye" size={13} /> View
                    </Link>
                    <button type="button" className="preview-product-share" aria-label="Share product">
                        <i data-lucide="share-2" size={13} />
                    </button>
                </div>
            </div>
        </article>
    );
}
