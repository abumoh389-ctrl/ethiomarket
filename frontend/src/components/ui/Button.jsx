export default function Button({
    children,
    variant = "primary",
    iconOnly = false,
    className = "",
    type = "button",
    ...props
}) {
    const variantClass = variant === "secondary"
        ? "em-button-secondary"
        : variant === "danger"
            ? "em-button-danger"
            : "em-button-primary";

    return (
        <button
            type={type}
            className={`em-button ${variantClass}${iconOnly ? " em-button-icon" : ""}${className ? ` ${className}` : ""}`}
            {...props}
        >
            {children}
        </button>
    );
}
