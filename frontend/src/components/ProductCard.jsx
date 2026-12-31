
import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";

import {
    MapPin,
    Heart,
    ThumbsUp,
    BadgeCheck,
    ImageOff,
    Eye,
    MessageCircle,
    X,
    ZoomIn,
    Truck,
    Phone,
    Share2,
    UserPlus,
    Minus,
} from "lucide-react";

import {
    getSignedImage,
    supabase,
    startConversation,
} from "../services/supabase";

import useAuth from "../hooks/useAuth";

import "./ProductCard.css";

export default function ProductCard({ product, onFavoriteChange }) {
    const { user } = useAuth();
    const navigate = useNavigate();

    /* =========================================
       STATE
    ========================================= */

    const [imageUrl, setImageUrl] = useState("");
    const [imageLoading, setImageLoading] = useState(true);
    const [imageError, setImageError] = useState(false);

    const [isFavorite, setIsFavorite] = useState(false);
    const [favoriteLoading, setFavoriteLoading] = useState(false);

    const [isLiked, setIsLiked] = useState(false);
    const [likeCount, setLikeCount] = useState(0);
    const [likeLoading, setLikeLoading] = useState(false);

    const [contactLoading, setContactLoading] = useState(false);
    const [showImageViewer, setShowImageViewer] = useState(false);
    const [imageViewerScale, setImageViewerScale] = useState(1);
    const [isFollowingSeller, setIsFollowingSeller] = useState(false);
    const [showContactOptions, setShowContactOptions] = useState(false);

    /* =========================================
       PRODUCT DATA
    ========================================= */

    const productId = product?.id;
    const sellerId = product?.seller_id;

    const title = product?.title || "Untitled product";

    const description =
        product?.description || "No description available.";

    const price = Number(product?.price_etb || 0);

    const priceText = `${price.toLocaleString("en-US")} ETB`;

    const locationText = [product?.city, product?.region]
        .filter(Boolean)
        .join(", ");

    const sellerName = product?.seller_name || "Seller";

    const deliveryText = {
        pickup: "Pickup available",
        delivery: "Delivery available",
        both: "Pickup and delivery",
    }[product?.delivery_option] || product?.delivery_option || "";

    const productImagePath =
        product?.images?.[0]?.image_url ||
        product?.cover_image ||
        product?.image_url ||
        "";

    const phoneVisibility =
        product?.seller_phone_visibility ||
        product?.phone_visibility ||
        "";

    const publicPhone =
        String(phoneVisibility).toLowerCase() === "public"
            ? (
                product?.seller_phone ||
                product?.phone ||
                ""
            )
            : "";

    /* =========================================
       LOAD PRODUCT IMAGE
    ========================================= */

    useEffect(() => {
        let isMounted = true;

        async function loadImage() {
            setImageLoading(true);
            setImageError(false);
            setImageUrl("");

            if (!productImagePath) {
                if (isMounted) {
                    setImageLoading(false);
                    setImageError(true);
                }
                return;
            }

            try {
                const signedUrl = await getSignedImage(
                    "product-images",
                    productImagePath
                );

                if (!isMounted) return;

                setImageUrl(signedUrl || "");
                setImageError(!signedUrl);
            } catch (error) {
                console.error("Product image loading error:", error);

                if (isMounted) {
                    setImageError(true);
                }
            } finally {
                if (isMounted) {
                    setImageLoading(false);
                }
            }
        }

        loadImage();

        return () => {
            isMounted = false;
        };
    }, [productImagePath]);

    /* =========================================
       LOAD FAVORITE STATUS
    ========================================= */

    useEffect(() => {
        let isMounted = true;

        async function loadFavorite() {
            if (!user?.id || !productId) {
                setIsFavorite(false);
                return;
            }

            const { data, error } = await supabase
                .from("favorites")
                .select("id")
                .eq("user_id", user.id)
                .eq("product_id", productId)
                .maybeSingle();

            if (error) {
                console.error("Favorite loading error:", error);
                return;
            }

            if (isMounted) {
                setIsFavorite(Boolean(data));
            }
        }

        loadFavorite();

        return () => {
            isMounted = false;
        };
    }, [user?.id, productId]);

    /* =========================================
       LOAD LIKE STATUS AND COUNT
    ========================================= */

    useEffect(() => {
        let isMounted = true;

        async function loadLikes() {
            if (!productId) {
                setLikeCount(0);
                setIsLiked(false);
                return;
            }

            const { count, error: countError } = await supabase
                .from("product_likes")
                .select("id", {
                    count: "exact",
                    head: true,
                })
                .eq("product_id", productId);

            if (countError) {
                console.error("Like count loading error:", countError);
            } else if (isMounted) {
                setLikeCount(count || 0);
            }

            if (!user?.id) {
                if (isMounted) {
                    setIsLiked(false);
                }
                return;
            }

            const { data, error } = await supabase
                .from("product_likes")
                .select("id")
                .eq("product_id", productId)
                .eq("user_id", user.id)
                .maybeSingle();

            if (error) {
                console.error("Like status loading error:", error);
                return;
            }

            if (isMounted) {
                setIsLiked(Boolean(data));
            }
        }

        loadLikes();

        return () => {
            isMounted = false;
        };
    }, [productId, user?.id]);

    /* =========================================
       TOGGLE FAVORITE
    ========================================= */

    const toggleFavorite = useCallback(async () => {
        if (!user?.id) {
            navigate("/login");
            return;
        }

        if (!productId || favoriteLoading) return;

        setFavoriteLoading(true);

        try {
            if (isFavorite) {
                const { error } = await supabase
                    .from("favorites")
                    .delete()
                    .eq("user_id", user.id)
                    .eq("product_id", productId);

                if (error) throw error;

                setIsFavorite(false);

                onFavoriteChange?.(productId, false);
            } else {
                const { error } = await supabase
                    .from("favorites")
                    .insert({
                        user_id: user.id,
                        product_id: productId,
                    });

                if (error) throw error;

                setIsFavorite(true);

                onFavoriteChange?.(productId, true);
            }
        } catch (error) {
            console.error("Favorite update error:", error);
        } finally {
            setFavoriteLoading(false);
        }
    }, [
        user?.id,
        productId,
        favoriteLoading,
        isFavorite,
        navigate,
        onFavoriteChange,
    ]);

    /* =========================================
       TOGGLE LIKE
    ========================================= */

    const toggleLike = useCallback(async () => {
        if (!user?.id) {
            navigate("/login");
            return;
        }

        if (!productId || likeLoading) return;

        setLikeLoading(true);

        try {
            if (isLiked) {
                const { error } = await supabase
                    .from("product_likes")
                    .delete()
                    .eq("user_id", user.id)
                    .eq("product_id", productId);

                if (error) throw error;

                setIsLiked(false);

                setLikeCount((count) => Math.max(0, count - 1));
            } else {
                const { error } = await supabase
                    .from("product_likes")
                    .insert({
                        user_id: user.id,
                        product_id: productId,
                    });

                if (error) throw error;

                setIsLiked(true);

                setLikeCount((count) => count + 1);
            }
        } catch (error) {
            console.error("Product like error:", error);
        } finally {
            setLikeLoading(false);
        }
    }, [
        user?.id,
        productId,
        likeLoading,
        isLiked,
        navigate,
    ]);

    const toggleFollowSeller = useCallback(() => {
        if (!sellerId) return;
        setIsFollowingSeller((current) => !current);
    }, [sellerId]);

    const shareProduct = useCallback(async () => {
        const url = `${window.location.origin}/products/${productId}`;

        try {
            if (navigator.share) {
                await navigator.share({
                    title,
                    text: description,
                    url,
                });
            } else if (navigator.clipboard) {
                await navigator.clipboard.writeText(url);
            }
        } catch (error) {
            if (error?.name !== "AbortError") {
                console.error("Product share error:", error);
            }
        }
    }, [productId, title, description]);

    /* =========================================
       CONTACT SELLER
    ========================================= */

    const handleContactSeller = useCallback(async () => {
        if (!user?.id) {
            navigate("/login");
            return;
        }

        if (!sellerId || !productId || contactLoading) return;

        if (user.id === sellerId) return;

        setContactLoading(true);

        try {
            const conversationId = await startConversation({
                otherUserId: sellerId,
                productId,
            });

            if (!conversationId) {
                throw new Error("Could not start the conversation.");
            }

            navigate(
                `/messages?conversation=${encodeURIComponent(
                    conversationId
                )}&productId=${encodeURIComponent(productId)}`
            );
        } catch (error) {
            console.error("Contact seller error:", error);
        } finally {
            setContactLoading(false);
        }
    }, [
        user?.id,
        sellerId,
        productId,
        contactLoading,
        navigate,
    ]);

    /* =========================================
       FULLSCREEN IMAGE VIEWER
    ========================================= */

    useEffect(() => {
        if (!showImageViewer) return;

        const previousOverflow = document.body.style.overflow;

        document.body.style.overflow = "hidden";

        const handleKeyDown = (event) => {
            if (event.key === "Escape") {
                setShowImageViewer(false);
            }
        };

        window.addEventListener("keydown", handleKeyDown);

        return () => {
            document.body.style.overflow = previousOverflow;

            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [showImageViewer]);

    const openImageViewer = () => {
        if (imageUrl && !imageError) {
            setImageViewerScale(1);
            setShowImageViewer(true);
        }
    };

    /* =========================================
       FULLSCREEN VIEWER PORTAL
    ========================================= */

    const viewer =
        showImageViewer && imageUrl
            ? createPortal(
                <div
                    className="product-image-viewer"
                    onClick={() => setShowImageViewer(false)}
                    role="presentation"
                >
                    <button
                        type="button"
                        className="product-viewer-close"
                        onClick={() => setShowImageViewer(false)}
                        aria-label="Close image viewer"
                    >
                        <X size={24} />
                    </button>

                    <div className="product-viewer-controls">
                        <button
                            type="button"
                            onClick={(event) => {
                                event.stopPropagation();
                                setImageViewerScale((scale) => Math.max(0.5, scale - 0.25));
                            }}
                            aria-label="Zoom out"
                        >
                            <Minus size={18} />
                        </button>
                        <button
                            type="button"
                            onClick={(event) => {
                                event.stopPropagation();
                                setImageViewerScale(1);
                            }}
                            aria-label="Reset zoom"
                        >
                            {Math.round(imageViewerScale * 100)}%
                        </button>
                        <button
                            type="button"
                            onClick={(event) => {
                                event.stopPropagation();
                                setImageViewerScale((scale) => Math.min(3, scale + 0.25));
                            }}
                            aria-label="Zoom in"
                        >
                            +
                        </button>
                    </div>

                    <div className="product-viewer-scroll">
                        <img
                            src={imageUrl}
                            alt={title}
                            className="product-viewer-image"
                            style={{ transform: `scale(${imageViewerScale})` }}
                            onClick={(event) => event.stopPropagation()}
                        />
                    </div>

                    <p className="product-viewer-caption">
                        {title}
                    </p>
                </div>,
                document.body
            )
            : null;

    /* =========================================
       EMPTY PRODUCT GUARD
       Keep this AFTER all hooks.
    ========================================= */

    if (!product) return null;

    /* =========================================
       PRODUCT CARD
    ========================================= */

    return (
        <>
            <article className="listing-card product-card">

                {/* PRODUCT IMAGE */}

                <div className="product-card-image">

                    {!imageLoading && imageError && (
                        <div className="product-image-placeholder">
                            <ImageOff size={34} />
                            <span>Image unavailable</span>
                        </div>
                    )}

                    {imageLoading && (
                        <div className="product-image-loading">
                            <div className="product-image-spinner" />
                            <span>Loading image...</span>
                        </div>
                    )}

                    {imageUrl && !imageError && (
                        <button
                            type="button"
                            className="product-image-button"
                            onClick={openImageViewer}
                            aria-label={`View ${title} image`}
                        >
                            <img
                                src={imageUrl}
                                alt={title}
                                className="product-main-image"
                                loading="lazy"
                                onError={() => {
                                    setImageError(true);
                                    setImageUrl("");
                                }}
                            />
                        </button>
                    )}

                    {product.condition && (
                        <span className="product-condition">
                            {product.condition}
                        </span>
                    )}

                    {/* FAVORITE */}

                    <button
                        type="button"
                        className={`product-favorite ${isFavorite ? "active" : ""
                            }`}
                        onClick={toggleFavorite}
                        disabled={favoriteLoading}
                        aria-label={
                            isFavorite
                                ? "Remove from favorites"
                                : "Add to favorites"
                        }
                    >
                        <Heart
                            size={19}
                            fill={
                                isFavorite
                                    ? "currentColor"
                                    : "none"
                            }
                        />
                    </button>

                    {/* IMAGE ZOOM */}

                    {imageUrl && !imageError && (
                        <button
                            type="button"
                            className="product-image-zoom"
                            onClick={openImageViewer}
                            aria-label="Zoom product image"
                        >
                            <ZoomIn size={18} />
                        </button>
                    )}
                </div>

                {/* REAL SELLER IDENTITY */}

                <div className="product-poster-row">
                    {sellerId ? (
                        <Link
                            to={`/profile/${sellerId}`}
                            className="product-poster-profile"
                            aria-label={`View ${sellerName}'s public profile`}
                        >
                            <span className="product-poster-avatar">
                                {sellerName.charAt(0).toUpperCase()}
                            </span>
                            <span className="product-poster-copy">
                                <strong>{sellerName}</strong>
                                <small>Seller · {locationText || "Location not specified"}</small>
                            </span>
                        </Link>
                    ) : (
                        <div className="product-poster-profile">
                            <span className="product-poster-avatar">
                                {sellerName.charAt(0).toUpperCase()}
                            </span>
                            <span className="product-poster-copy">
                                <strong>{sellerName}</strong>
                                <small>Seller · {locationText || "Location not specified"}</small>
                            </span>
                        </div>
                    )}

                    {product.seller_verified && (
                        <BadgeCheck size={16} className="product-verified" aria-label="Verified seller" />
                    )}
                </div>

                {/* PRODUCT INFORMATION */}

                <div className="product-card-content">

                    {(product.category_name || product.condition || product.availability || product.created_at) && (
                        <div className="product-card-meta">
                            {product.category_name && (
                                <span>{product.category_name}</span>
                            )}
                            {product.condition && (
                                <span>{product.condition}</span>
                            )}
                            {product.availability && (
                                <span className={`product-status product-status-${String(product.availability).toLowerCase()}`}>
                                    {product.availability}
                                </span>
                            )}
                            {product.created_at && (
                                <time dateTime={product.created_at}>
                                    {new Date(product.created_at).toLocaleDateString()}
                                </time>
                            )}
                        </div>
                    )}

                    {/* TITLE AND PRICE */}

                    <div className="product-heading">
                        <h3 className="product-title">
                            {title}
                        </h3>

                        <div className="product-price">
                            <span>{priceText}</span>

                            {product.price_negotiable && (
                                <span className="product-negotiable">
                                    Negotiable
                                </span>
                            )}
                        </div>
                    </div>

                    {/* DESCRIPTION */}

                    <p className="product-description">
                        {description}
                    </p>

                    {/* DELIVERY */}

                    {deliveryText && (
                        <div className="product-delivery">
                            <Truck size={15} />
                            <span>{deliveryText}</span>
                        </div>
                    )}

                    {/* LOCATION */}

                    {locationText && (
                        <div className="product-location">
                            <MapPin size={15} />
                            <span>{locationText}</span>
                        </div>
                    )}

                    {/* ACTION BUTTONS */}

                    <div className="product-card-actions">

                        {/* LIKE */}

                        <button
                            type="button"
                            className={`product-like-button ${isLiked ? "active" : ""
                                }`}
                            onClick={toggleLike}
                            disabled={likeLoading}
                            aria-label={
                                isLiked
                                    ? "Unlike product"
                                    : "Like product"
                            }
                        >
                            <ThumbsUp
                                size={15}
                                fill={
                                    isLiked
                                        ? "currentColor"
                                        : "none"
                                }
                            />

                            <span>{likeCount}</span>
                        </button>

                        {/* VIEW PRODUCT */}

                        <Link
                            to={`/products/${productId}`}
                            className="product-view-button"
                        >
                            <Eye size={15} />
                            <span>View</span>
                        </Link>

                        <button
                            type="button"
                            className="product-share-button"
                            onClick={shareProduct}
                            aria-label={`Share ${title}`}
                        >
                            <Share2 size={15} />
                            <span>Share</span>
                        </button>

                        {sellerId && user?.id !== sellerId && (
                            <button
                                type="button"
                                className={`product-follow-button ${isFollowingSeller ? "active" : ""}`}
                                onClick={toggleFollowSeller}
                            >
                                <UserPlus size={15} />
                                <span>{isFollowingSeller ? "Following" : "Follow"}</span>
                            </button>
                        )}

                        {/* CONTACT SELLER */}

                        {user?.id !== sellerId && (
                            <div className="product-contact-actions">
                                <button
                                    type="button"
                                    className="product-message-button"
                                    onClick={handleContactSeller}
                                    disabled={contactLoading}
                                >
                                    <MessageCircle size={15} />
                                    <span>{contactLoading ? "Opening..." : "Message"}</span>
                                </button>

                                <button
                                    type="button"
                                    className="product-contact-button"
                                    onClick={() => setShowContactOptions((visible) => !visible)}
                                    aria-expanded={showContactOptions}
                                >
                                    <Phone size={15} />
                                    <span>Contact</span>
                                </button>

                                {showContactOptions && (
                                    <div className="product-contact-menu">
                                        {publicPhone ? (
                                            <a href={`tel:${publicPhone.replace(/[^\d+]/g, "")}`}>
                                                <Phone size={14} />
                                                {publicPhone}
                                            </a>
                                        ) : (
                                            <button type="button" onClick={handleContactSeller}>
                                                <MessageCircle size={14} />
                                                Request contact
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}

                    </div>
                </div>
            </article>

            {viewer}
        </>
    );
}
