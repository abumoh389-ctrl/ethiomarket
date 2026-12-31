import { useEffect, useRef, useState } from "react";
import {
    ChevronLeft,
    ChevronRight,
    ShoppingBag,
} from "lucide-react";

import ProductCard from "./ProductCard";
import NewPostCard from "./NewPostCard";
import "./ProductStackCarousel.css";

const AUTO_SLIDE_INTERVAL = 4500;
const MANUAL_PAUSE_TIME = 2000;
const SWIPE_THRESHOLD = 45;
const MAX_VISIBLE_LAYERS = 50;

export default function ProductStackCarousel({
    products = [],
    onFavoriteChange,
}) {
    const [activeIndex, setActiveIndex] = useState(0);
    const [isHovered, setIsHovered] = useState(false);
    const [isFocused, setIsFocused] = useState(false);
    const [isPageVisible, setIsPageVisible] = useState(
        typeof document === "undefined" || !document.hidden
    );

    const pointerStartX = useRef(null);
    const pauseUntil = useRef(0);

    const productCount = products.length;

    const productSignature = products
        .map((product) => product.id)
        .join("|");

    /* Reset carousel when the products change */
    useEffect(() => {
        setActiveIndex(0);
    }, [productSignature]);

    /* Keep active index valid */
    useEffect(() => {
        setActiveIndex((index) =>
            productCount > 0 ? index % productCount : 0
        );
    }, [productCount]);

    /* Detect whether browser tab is visible */
    useEffect(() => {
        const handleVisibility = () => {
            setIsPageVisible(!document.hidden);
        };

        document.addEventListener(
            "visibilitychange",
            handleVisibility
        );

        return () => {
            document.removeEventListener(
                "visibilitychange",
                handleVisibility
            );
        };
    }, []);

    /* Pause autoplay after manual interaction */
    const pauseAutoplay = () => {
        pauseUntil.current =
            Date.now() + MANUAL_PAUSE_TIME;
    };

    /* Next product */
    const next = () => {
        if (productCount <= 1) return;

        pauseAutoplay();

        setActiveIndex((index) =>
            (index + 1) % productCount
        );
    };

    /* Previous product */
    const previous = () => {
        if (productCount <= 1) return;

        pauseAutoplay();

        setActiveIndex((index) =>
            (index - 1 + productCount) % productCount
        );
    };

    /* Navigate to selected product */
    const goTo = (index) => {
        if (productCount <= 1) return;

        pauseAutoplay();
        setActiveIndex(index);
    };

    /* Automatic carousel movement */
    useEffect(() => {
        if (
            productCount <= 1 ||
            isHovered ||
            isFocused ||
            !isPageVisible
        ) {
            return;
        }

        const timer = window.setInterval(() => {
            if (Date.now() >= pauseUntil.current) {
                setActiveIndex((index) =>
                    (index + 1) % productCount
                );
            }
        }, AUTO_SLIDE_INTERVAL);

        return () => window.clearInterval(timer);
    }, [
        productCount,
        isHovered,
        isFocused,
        isPageVisible,
    ]);

    /* Swipe start */
    const handlePointerDown = (event) => {
        if (
            event.target.closest(
                "button, a, input, textarea, select, [role='button']"
            )
        ) {
            pointerStartX.current = null;
            return;
        }

        pointerStartX.current = event.clientX;
    };

    /* Swipe end */
    const handlePointerUp = (event) => {
        if (pointerStartX.current === null) return;

        const difference =
            event.clientX - pointerStartX.current;

        pointerStartX.current = null;

        if (Math.abs(difference) < SWIPE_THRESHOLD) {
            return;
        }

        if (difference < 0) {
            next();
        } else {
            previous();
        }
    };

    const handlePointerCancel = () => {
        pointerStartX.current = null;
    };

    /* Empty state */
    if (!productCount) {
        return (
            <section className="product-stack-section">
                <div className="product-stack-empty">
                    <ShoppingBag size={30} />

                    <h3>No products available</h3>

                    <p>
                        New products will appear here when available.
                    </p>
                </div>
            </section>
        );
    }

    return (
        <section className="product-stack-section">
            <div
                className="product-stack-stage"
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={() => setIsHovered(false)}
                onFocusCapture={() => setIsFocused(true)}
                onBlurCapture={(event) => {
                    if (
                        !event.currentTarget.contains(
                            event.relatedTarget
                        )
                    ) {
                        setIsFocused(false);
                    }
                }}
                onPointerDown={handlePointerDown}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerCancel}
            >
                <div className="product-stack-glow" />

                <div className="product-stack-cards">
                    {products.map((product, index) => {
                        /*
                         * Calculate forward distance from active card.
                         * The next product is layer 1, then layer 2, etc.
                         */
                        const offset =
                            (index - activeIndex + productCount) %
                            productCount;

                        const isActive = offset === 0;

                        const isVisible =
                            offset < MAX_VISIBLE_LAYERS;

                        const positionClass = isActive
                            ? "product-stack-active"
                            : isVisible
                                ? "product-stack-layer"
                                : "product-stack-hidden";

                        /*
                         * Every rear card moves a little farther
                         * to the right, exposing its edge.
                         */
                        const cardStyle = isVisible
                            ? {
                                zIndex: 100 - offset,
                                transform: isActive
                                    ? "translate3d(0, 0, 0)"
                                    : `translate3d(
                                        calc(var(--ps-edge-step) * ${offset}),
                                        0,
                                        0
                                    )`,
                            }
                            : undefined;

                        return (
                            <div
                                key={product.id || index}
                                className={`product-stack-item ${positionClass}`}
                                style={cardStyle}
                                aria-hidden={!isActive}
                                inert={!isActive}
                            >
                                {/* New-post treatment: entrance animation and
                                    NEW badge wrap the existing ProductCard
                                    without touching its real fields. Only the
                                    active layer animates its entrance so hidden
                                    stack layers stay still. */}
                                <NewPostCard
                                    itemId={product.id}
                                    createdAt={product.created_at}
                                    className="product-stack-newpost"
                                    animateEntrance={isActive}
                                >
                                    <ProductCard
                                        product={product}
                                        onFavoriteChange={onFavoriteChange}
                                    />
                                </NewPostCard>
                            </div>
                        );
                    })}
                </div>

                {productCount > 1 && (
                    <>
                        <button
                            type="button"
                            className="product-stack-arrow product-stack-arrow-left"
                            onClick={previous}
                            aria-label="Previous product"
                        >
                            <ChevronLeft size={20} />
                        </button>

                        <button
                            type="button"
                            className="product-stack-arrow product-stack-arrow-right"
                            onClick={next}
                            aria-label="Next product"
                        >
                            <ChevronRight size={20} />
                        </button>
                    </>
                )}
            </div>

            {productCount > 1 && (
                <div className="product-stack-bottom">
                    <span className="product-stack-counter">
                        {activeIndex + 1} / {productCount}
                    </span>

                    <div className="product-stack-dots">
                        {products.map((product, index) => (
                            <button
                                key={product.id || index}
                                type="button"
                                className={`product-stack-dot ${
                                    activeIndex === index
                                        ? "active"
                                        : ""
                                }`}
                                onClick={() => goTo(index)}
                                aria-label={`Go to product ${index + 1}`}
                                aria-current={
                                    activeIndex === index
                                        ? "true"
                                        : undefined
                                }
                            />
                        ))}
                    </div>
                </div>
            )}
        </section>
    );
}