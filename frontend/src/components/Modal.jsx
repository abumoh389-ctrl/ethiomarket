import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import "./Modal.css";

export default function Modal({
    open,
    onClose,
    title,
    children,
    className = "",
    closeLabel = "Close",
}) {
    const closeRef = useRef(null);

    useEffect(() => {
        if (!open) return undefined;

        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        function handleKeyDown(event) {
            if (event.key === "Escape") onClose();

            // Focus trap: keep Tab cycles inside the dialog while open.
            if (event.key === "Tab") {
                const dialog = document.querySelector(
                    ".ethiomarket-modal[role='dialog']"
                );

                if (!dialog) return;

                const focusables = dialog.querySelectorAll(
                    "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"
                );

                if (focusables.length === 0) return;

                const first = focusables[0];
                const last = focusables[focusables.length - 1];

                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first.focus();
                }
            }
        }

        document.addEventListener("keydown", handleKeyDown);
        window.setTimeout(() => closeRef.current?.focus(), 0);

        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [open, onClose]);

    if (!open) return null;

    return createPortal(
        <div
            className="ethiomarket-modal-backdrop"
            role="presentation"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <section
                className={`ethiomarket-modal ${className}`}
                role="dialog"
                aria-modal="true"
                aria-label={title}
            >
                <header className="ethiomarket-modal-header">
                    <h2>{title}</h2>
                    <button ref={closeRef} type="button" onClick={onClose} aria-label={closeLabel}>
                        <X size={20} />
                    </button>
                </header>
                <div className="ethiomarket-modal-body">{children}</div>
            </section>
        </div>,
        document.body
    );
}
