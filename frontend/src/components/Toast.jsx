
import { useEffect } from "react";
import {
    CheckCircle2,
    AlertCircle,
    Info,
    X,
} from "lucide-react";

const icons = {
    success: CheckCircle2,
    error: AlertCircle,
    info: Info,
};

export default function Toast({
    message,
    type = "success",
    onClose,
}) {
    useEffect(() => {
        if (!message) return;

        const timer = setTimeout(() => {
            onClose?.();
        }, 4000);

        return () => clearTimeout(timer);
    }, [message, onClose]);

    if (!message) return null;

    const Icon = icons[type] || Info;

    return (
        <div className={`toast toast-${type}`} role="status">
            <Icon size={20} />

            <span>{message}</span>

            <button
                type="button"
                onClick={onClose}
                aria-label="Close notification"
            >
                <X size={18} />
            </button>
        </div>
    );
}
