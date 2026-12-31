export default function Badge({
    children,
    tone = "neutral",
    className = "",
}) {
    return (
        <span className={`em-badge em-badge-${tone}${className ? ` ${className}` : ""}`}>
            {children}
        </span>
    );
}
