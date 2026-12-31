import { useMemo } from "react";
import { Link } from "react-router-dom";
import { BadgeCheck } from "lucide-react";
import "./PreviewSellerCollection.css";

// ============================================================================
// SELLER COLLECTION ROW (proposed improvement #5)
// Horizontal scrolling row: one seller header, up to 3 visible products
// ============================================================================

export default function PreviewSellerCollection({ seller, products }) {
    return (
        <section className="preview-seller-collection">
            <div className="preview-seller-collection-header">
                <Link to={`/profile/${seller.id}`} className="preview-seller-header">
                    <span className="preview-seller-avatar">{seller.name.charAt(0).toUpperCase()}</span>
                    <span className="preview-seller-info">
                        <span className="preview-seller-name">{seller.name}</span>
                        {seller.verified && <BadgeCheck size={14} className="preview-seller-verified" />}
                        <small>{seller.location || "Ethiopia"} · {products.length} product{products.length !== 1 ? "s" : ""}</small>
                    </span>
                </Link>
                <div className="preview-collection-actions">
                    <Link to={`/sellers/${seller.id}/products`} className="preview-view-all-link">
                        View all <i data-lucide="arrow-right" size={13} />
                    </Link>
                </div>
            </div>

            <div className="preview-seller-scroll">
                {products.map((p) => (
                    <PreviewProductCard key={p.id} product={p} />
                ))}
            </div>
        </section>
    );
}
