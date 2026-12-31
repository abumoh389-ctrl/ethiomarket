import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import "./ImageViewer.css";

/**
 * ImageViewer — full-screen gallery viewer.
 *
 * - Keyboard navigation: ArrowLeft/ArrowRight move between images and Escape
 *   closes the viewer.
 * - Next/prev buttons and a position counter.
 * - Click zoom toggles a CSS scale on the image; the image is always rendered
 *   with `object-fit: contain` inside the viewport so originals are never
 *   cropped.
 * - Touch swipe navigates between images on mobile.
 *
 * Props:
 *   images      array of { url, caption?, alt? } entries (required)
 *   startIndex  index of the image to open on
 *   onClose     called when the viewer is dismissed
 *
 * Validating: Requirements 6.3, 6.4
 */
export default function ImageViewer({ images, startIndex = 0, onClose }) {
    const list = Array.isArray(images) ? images.filter((item) => item?.url) : [];
    const [index, setIndex] = useState(() =>
        Math.min(Math.max(Number(startIndex) || 0, 0), Math.max(list.length - 1, 0))
    );
    const [zoomed, setZoomed] = useState(false);
    const touchStartX = useRef(null);

    const count = list.length;

    const step = useCallback(
        (delta) => {
            if (count === 0) return;
            setIndex((current) => (current + delta + count) % count);
            setZoomed(false);
        },
        [count]
    );

    useEffect(() => {
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        return () => {
            document.body.style.overflow = previousOverflow;
        };
    }, []);

    useEffect(() => {
        function onKey(event) {
            if (event.key === "Escape") {
                onClose?.();
                return;
            }
            if (event.key === "ArrowRight") {
                event.preventDefault();
                step(1);
            }
            if (event.key === "ArrowLeft") {
                event.preventDefault();
                step(-1);
            }
        }

        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose, step]);

    if (count === 0) return null;

    const current = list[index];
    const label = current.caption || current.alt || `Portfolio image ${index + 1} of ${count}`;

    return (
        <div
            className="image-viewer"
            role="dialog"
            aria-modal="true"
            aria-label={label}
            onClick={onClose}
        >
            <button
                type="button"
                className="image-viewer-close"
                onClick={onClose}
                aria-label="Close image viewer"
            >
                <X size={22} />
            </button>

            <button
                type="button"
                className="image-viewer-nav prev"
                onClick={(event) => {
                    event.stopPropagation();
                    step(-1);
                }}
                aria-label="Previous image"
            >
                <ChevronLeft size={26} />
            </button>

            <figure
                className={`image-viewer-figure ${zoomed ? "zoomed" : ""}`}
                onClick={(event) => {
                    event.stopPropagation();
                    setZoomed((value) => !value);
                }}
                onTouchStart={(event) => {
                    touchStartX.current = event.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(event) => {
                    const start = touchStartX.current;
                    touchStartX.current = null;
                    if (start == null) return;
                    const delta = (event.changedTouches[0]?.clientX ?? start) - start;
                    if (Math.abs(delta) < 40) return;
                    step(delta > 0 ? -1 : 1);
                }}
            >
                <img src={current.url} alt={label} />
            </figure>

            <button
                type="button"
                className="image-viewer-nav next"
                onClick={(event) => {
                    event.stopPropagation();
                    step(1);
                }}
                aria-label="Next image"
            >
                <ChevronRight size={26} />
            </button>

            <div className="image-viewer-meta" onClick={(event) => event.stopPropagation()}>
                <button
                    type="button"
                    className="image-viewer-zoom"
                    onClick={() => setZoomed((value) => !value)}
                    aria-label={zoomed ? "Zoom out" : "Zoom in"}
                >
                    {zoomed ? <ZoomOut size={16} /> : <ZoomIn size={16} />}
                    {zoomed ? "Actual size" : "Zoom"}
                </button>
                <span className="image-viewer-counter">
                    {index + 1} / {count}
                </span>
                {current.caption && (
                    <span className="image-viewer-caption">{current.caption}</span>
                )}
            </div>
        </div>
    );
}
