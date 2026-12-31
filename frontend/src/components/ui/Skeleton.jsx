export default function Skeleton({
    width = "100%",
    height = "16px",
    radius,
    className = "",
    style,
}) {
    return (
        <div
            className={`em-skeleton${className ? ` ${className}` : ""}`}
            style={{
                width,
                height,
                borderRadius: radius,
                ...style,
            }}
            aria-hidden="true"
        />
    );
}
