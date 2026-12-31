
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../services/supabase";
import "./WorkerWorkCarousel.css";

const BUCKET_NAME = "worker-portfolio";
const AUTO_SLIDE_INTERVAL = 4500;
const MANUAL_PAUSE = 4000;

/* =====================================================
   A. 3D WORKER SERVICE CAROUSEL

   Shows the current service in front, with the previous
   and next services tilted behind it.

   Used by Home.jsx:
   <WorkerServiceCarousel workers={...} renderCard={...} />
===================================================== */

export function WorkerServiceCarousel({
    workers = [],
    renderCard,
}) {
    const [currentIndex, setCurrentIndex] = useState(0);
    const [hovered, setHovered] = useState(false);
    const [focused, setFocused] = useState(false);

    const pauseUntil = useRef(0);
    const pointerStart = useRef(null);

    const orderedWorkers = useMemo(() => {
        return [...workers]
            .filter(Boolean)
            .sort(
                (a, b) =>
                    new Date(b.created_at || 0).getTime() -
                    new Date(a.created_at || 0).getTime()
            );
    }, [workers]);

    const workerCount = orderedWorkers.length;
    const newestServiceId = orderedWorkers[0]?.id;

    // Reset to the newest service when a new service arrives.
    useEffect(() => {
        setCurrentIndex(0);
        pauseUntil.current = 0;
    }, [newestServiceId]);

    // Keep the selected index valid after deletion.
    useEffect(() => {
        if (currentIndex >= workerCount) {
            setCurrentIndex(0);
        }
    }, [currentIndex, workerCount]);

    const moveTo = useCallback(
        (direction) => {
            if (workerCount < 2) return;

            setCurrentIndex((previous) => {
                return (
                    previous + direction + workerCount
                ) % workerCount;
            });

            pauseUntil.current = Date.now() + MANUAL_PAUSE;
        },
        [workerCount]
    );

    // Automatic movement.
    useEffect(() => {
        if (
            workerCount < 2 ||
            hovered ||
            focused
        ) {
            return;
        }

        const timer = window.setInterval(() => {
            if (
                document.visibilityState === "visible" &&
                Date.now() >= pauseUntil.current
            ) {
                setCurrentIndex(
                    (previous) => (previous + 1) % workerCount
                );
            }
        }, AUTO_SLIDE_INTERVAL);

        return () => window.clearInterval(timer);
    }, [workerCount, hovered, focused]);

    if (
        workerCount === 0 ||
        typeof renderCard !== "function"
    ) {
        return null;
    }

    const activeWorker = orderedWorkers[currentIndex];

    const previousWorker =
        workerCount > 1
            ? orderedWorkers[
            (currentIndex - 1 + workerCount) % workerCount
            ]
            : null;

    const nextWorker =
        workerCount > 1
            ? orderedWorkers[
            (currentIndex + 1) % workerCount
            ]
            : null;

    // Swipe support.
    function handlePointerDown(event) {
        if (
            event.target.closest(
                "button, a, input, textarea, select"
            )
        ) {
            pointerStart.current = null;
            return;
        }

        pointerStart.current = event.clientX;
    }

    function handlePointerUp(event) {
        if (pointerStart.current === null) return;

        const distance =
            event.clientX - pointerStart.current;

        pointerStart.current = null;

        if (Math.abs(distance) > 45) {
            moveTo(distance < 0 ? 1 : -1);
        }
    }

    return (
        <section
            className="worker-stack-carousel"
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
            onFocus={() => setFocused(true)}
            onBlur={(event) => {
                if (
                    !event.currentTarget.contains(
                        event.relatedTarget
                    )
                ) {
                    setFocused(false);
                }
            }}
        >
            <div
                className="worker-stack-stage"
                onPointerDown={handlePointerDown}
                onPointerUp={handlePointerUp}
                onPointerCancel={() => {
                    pointerStart.current = null;
                }}
            >
                {/* PREVIOUS SERVICE - LEFT 3D LAYER */}
                {previousWorker && (
                    <div
                        key={`previous-${previousWorker.id}`}
                        className="worker-stack-card worker-stack-card--previous"
                        aria-hidden="true"
                    >
                        {renderCard(previousWorker, true)}
                    </div>
                )}

                {/* NEXT SERVICE - RIGHT 3D LAYER */}
                {nextWorker && (
                    <div
                        key={`next-${nextWorker.id}`}
                        className="worker-stack-card worker-stack-card--next"
                        aria-hidden="true"
                    >
                        {renderCard(nextWorker, true)}
                    </div>
                )}

                {/* CURRENT SERVICE - FRONT LAYER */}
                <div
                    key={`front-${activeWorker.id}`}
                    className="worker-stack-card worker-stack-card--front"
                >
                    {renderCard(activeWorker, false)}
                </div>
            </div>

            {/* NAVIGATION CONTROLS */}
            {workerCount > 1 && (
                <div className="worker-stack-controls">
                    <button
                        type="button"
                        className="worker-stack-arrow"
                        onClick={() => moveTo(-1)}
                        aria-label="Previous worker service"
                    >
                        &#8249;
                    </button>

                    <div className="worker-stack-indicators">
                        <span>
                            Service {currentIndex + 1} of{" "}
                            {workerCount}
                        </span>

                        <div className="worker-stack-dots">
                            {orderedWorkers.map((worker, index) => (
                                <button
                                    key={worker.id || index}
                                    type="button"
                                    className={
                                        currentIndex === index
                                            ? "active"
                                            : ""
                                    }
                                    onClick={() => {
                                        setCurrentIndex(index);
                                        pauseUntil.current =
                                            Date.now() + MANUAL_PAUSE;
                                    }}
                                    aria-label={`Show service ${index + 1}`}
                                    aria-current={
                                        currentIndex === index
                                            ? "true"
                                            : undefined
                                    }
                                />
                            ))}
                        </div>
                    </div>

                    <button
                        type="button"
                        className="worker-stack-arrow"
                        onClick={() => moveTo(1)}
                        aria-label="Next worker service"
                    >
                        &#8250;
                    </button>
                </div>
            )}

            {workerCount > 1 && (
                <div className="worker-stack-count">
                    {workerCount} services from this worker
                </div>
            )}
        </section>
    );
}

/* =====================================================
   B. 3D WORKER PORTFOLIO IMAGE CAROUSEL

   display_order 0 = Completed work
   display_order 1 = In-progress work

   Used inside WorkerCard.jsx:
   <WorkerWorkCarousel serviceId={worker.id} />
===================================================== */

export default function WorkerWorkCarousel({
    serviceId,
    showEmptyState = true,
}) {
    const [images, setImages] = useState([]);
    const [currentIndex, setCurrentIndex] = useState(0);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [hovered, setHovered] = useState(false);
    const [focused, setFocused] = useState(false);
    const [lightboxOpen, setLightboxOpen] = useState(false);

    const pauseUntil = useRef(0);
    const pointerStart = useRef(null);

    // LOAD PORTFOLIO IMAGES FROM SUPABASE
    useEffect(() => {
        let active = true;

        async function loadPortfolio() {
            if (!serviceId) {
                setImages([]);
                setLoading(false);
                return;
            }

            setLoading(true);
            setError("");
            setImages([]);
            setCurrentIndex(0);

            try {
                const { data: rows, error: queryError } =
                    await supabase
                        .from("worker_portfolio_images")
                        .select("image_url, display_order")
                        .eq("service_id", serviceId)
                        .in("display_order", [0, 1])
                        .order("display_order", {
                            ascending: true,
                        });

                if (queryError) throw queryError;

                const completedRow = rows?.find(
                    (row) => Number(row.display_order) === 0
                );

                const progressRow = rows?.find(
                    (row) => Number(row.display_order) === 1
                );

                // Both portfolio images are required.
                if (!completedRow || !progressRow) {
                    if (active) {
                        setImages([]);
                    }
                    return;
                }

                const orderedRows = [
                    completedRow,
                    progressRow,
                ];

                const signedImages = await Promise.all(
                    orderedRows.map(async (row) => {
                        const { data, error: imageError } =
                            await supabase.storage
                                .from(BUCKET_NAME)
                                .createSignedUrl(
                                    row.image_url,
                                    60 * 60
                                );

                        if (imageError) throw imageError;

                        const completed =
                            Number(row.display_order) === 0;

                        return {
                            image_url: row.image_url,
                            display_order: Number(row.display_order),
                            label: completed
                                ? "Completed work"
                                : "In-progress work",
                            type: completed
                                ? "completed"
                                : "in-progress",
                            src: data.signedUrl,
                        };
                    })
                );

                if (active) {
                    setImages(signedImages);
                }
            } catch (err) {
                console.error(
                    "Worker portfolio loading error:",
                    err
                );

                if (active) {
                    setError(
                        err.message ||
                        "Unable to load portfolio images."
                    );
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        }

        loadPortfolio();

        return () => {
            active = false;
        };
    }, [serviceId]);

    // MOVE BETWEEN PORTFOLIO IMAGES.
    const moveImage = useCallback(
        (direction) => {
            if (images.length !== 2) return;

            setCurrentIndex(
                (previous) => (previous + direction + 2) % 2
            );

            pauseUntil.current = Date.now() + MANUAL_PAUSE;
        },
        [images.length]
    );

    // AUTOMATIC 3D IMAGE ROTATION.
    useEffect(() => {
        if (
            images.length !== 2 ||
            lightboxOpen ||
            hovered ||
            focused
        ) {
            return;
        }

        const timer = window.setInterval(() => {
            if (
                document.visibilityState === "visible" &&
                Date.now() >= pauseUntil.current
            ) {
                setCurrentIndex(
                    (previous) => (previous + 1) % 2
                );
            }
        }, AUTO_SLIDE_INTERVAL);

        return () => window.clearInterval(timer);
    }, [
        images.length,
        lightboxOpen,
        hovered,
        focused,
    ]);

    // KEYBOARD CONTROLS FOR FULL-SCREEN VIEWER.
    useEffect(() => {
        if (!lightboxOpen) return;

        function handleKeyDown(event) {
            if (event.key === "Escape") {
                setLightboxOpen(false);
            }

            if (event.key === "ArrowLeft") {
                moveImage(-1);
            }

            if (event.key === "ArrowRight") {
                moveImage(1);
            }
        }

        window.addEventListener("keydown", handleKeyDown);

        return () => {
            window.removeEventListener(
                "keydown",
                handleKeyDown
            );
        };
    }, [lightboxOpen, moveImage]);

    // SWIPE SUPPORT.
    function handlePortfolioPointerDown(event) {
        if (
            event.target.closest(
                "button, a, input, textarea, select"
            )
        ) {
            pointerStart.current = null;
            return;
        }

        pointerStart.current = event.clientX;
    }

    function handlePortfolioPointerUp(event) {
        if (pointerStart.current === null) return;

        const distance =
            event.clientX - pointerStart.current;

        pointerStart.current = null;

        if (Math.abs(distance) > 45) {
            moveImage(distance < 0 ? 1 : -1);
        }
    }

    // LOADING STATE.
    if (loading) {
        return (
            <div className="worker-work-loading">
                <div className="worker-work-loading-image" />
                <span>Loading portfolio...</span>
            </div>
        );
    }

    // ERROR STATE.
    if (error) {
        return (
            <div className="worker-work-error">
                {error}
            </div>
        );
    }

    // BOTH IMAGES ARE REQUIRED.
    if (images.length !== 2) {
        if (!showEmptyState) return null;

        return (
            <div className="worker-work-empty">
                <strong>Work Portfolio</strong>
                Both completed and in-progress work photos
                are not available yet.
            </div>
        );
    }

    const activeImage = images[currentIndex];

    return (
        <>
            <section
                className="worker-work-carousel"
                onMouseEnter={() => setHovered(true)}
                onMouseLeave={() => setHovered(false)}
                onFocus={() => setFocused(true)}
                onBlur={(event) => {
                    if (
                        !event.currentTarget.contains(
                            event.relatedTarget
                        )
                    ) {
                        setFocused(false);
                    }
                }}
            >
                <div className="worker-work-heading">
                    <div>
                        <h3>Work Portfolio</h3>
                        <p>
                            See examples of this worker's actual work.
                        </p>
                    </div>

                    <span className="worker-work-counter">
                        {currentIndex + 1} / 2
                    </span>
                </div>

                {/* 3D PORTFOLIO STAGE */}
                <div
                    className="worker-work-stage"
                    onPointerDown={handlePortfolioPointerDown}
                    onPointerUp={handlePortfolioPointerUp}
                    onPointerCancel={() => {
                        pointerStart.current = null;
                    }}
                >
                    {images.map((image, index) => {
                        const isActive = index === currentIndex;

                        return (
                            <button
                                key={image.display_order}
                                type="button"
                                className={`worker-work-slide ${isActive
                                    ? "worker-work-slide--front"
                                    : "worker-work-slide--back"
                                    }`}
                                onClick={() => {
                                    if (!isActive) {
                                        setCurrentIndex(index);
                                        pauseUntil.current =
                                            Date.now() + MANUAL_PAUSE;
                                        return;
                                    }

                                    pauseUntil.current =
                                        Date.now() + MANUAL_PAUSE;
                                    setLightboxOpen(true);
                                }}
                                aria-label={
                                    isActive
                                        ? `View ${image.label} full screen`
                                        : `Show ${image.label}`
                                }
                                aria-hidden={!isActive}
                                tabIndex={isActive ? 0 : -1}
                            >
                                <img
                                    src={image.src}
                                    alt={image.label}
                                    draggable="false"
                                />

                                <span
                                    className={`worker-work-label ${image.type}`}
                                >
                                    {image.label}
                                </span>

                                {isActive && (
                                    <span className="worker-work-image-hint">
                                        View larger image
                                    </span>
                                )}
                            </button>
                        );
                    })}

                    {/* PREVIOUS IMAGE */}
                    <button
                        type="button"
                        className="worker-work-arrow left"
                        onClick={() => moveImage(-1)}
                        aria-label="Previous portfolio image"
                    >
                        &#8249;
                    </button>

                    {/* NEXT IMAGE */}
                    <button
                        type="button"
                        className="worker-work-arrow right"
                        onClick={() => moveImage(1)}
                        aria-label="Next portfolio image"
                    >
                        &#8250;
                    </button>
                </div>

                {/* PORTFOLIO INDICATORS */}
                <div className="worker-work-footer">
                    <div className="worker-work-dots">
                        {images.map((image, index) => (
                            <button
                                key={image.display_order}
                                type="button"
                                className={
                                    currentIndex === index
                                        ? "worker-work-dot active"
                                        : "worker-work-dot"
                                }
                                onClick={() => {
                                    setCurrentIndex(index);
                                    pauseUntil.current =
                                        Date.now() + MANUAL_PAUSE;
                                }}
                                aria-label={`Show ${image.label}`}
                                aria-current={
                                    currentIndex === index
                                        ? "true"
                                        : undefined
                                }
                            />
                        ))}
                    </div>

                    <span className="worker-work-current-label">
                        {activeImage.label}
                    </span>
                </div>
            </section>

            {/* FULL-SCREEN PORTFOLIO VIEWER */}
            {lightboxOpen && (
                <div
                    className="worker-work-lightbox"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Portfolio image viewer"
                    onClick={() => setLightboxOpen(false)}
                >
                    <button
                        type="button"
                        className="worker-work-close"
                        onClick={() => setLightboxOpen(false)}
                        aria-label="Close image viewer"
                    >
                        &times;
                    </button>

                    <button
                        type="button"
                        className="worker-work-lightbox-arrow left"
                        onClick={(event) => {
                            event.stopPropagation();
                            moveImage(-1);
                        }}
                        aria-label="Previous image"
                    >
                        &#8249;
                    </button>

                    <div
                        className="worker-work-lightbox-content"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <img
                            src={activeImage.src}
                            alt={activeImage.label}
                        />

                        <span className="worker-work-lightbox-caption">
                            {activeImage.label}
                        </span>
                    </div>

                    <button
                        type="button"
                        className="worker-work-lightbox-arrow right"
                        onClick={(event) => {
                            event.stopPropagation();
                            moveImage(1);
                        }}
                        aria-label="Next image"
                    >
                        &#8250;
                    </button>
                </div>
            )}
        </>
    );
}
