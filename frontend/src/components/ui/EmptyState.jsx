export default function EmptyState({
    icon,
    title,
    description,
    action,
}) {
    return (
        <div className="em-empty-state" role="status">
            {icon}
            {title && <h3>{title}</h3>}
            {description && <p>{description}</p>}
            {action}
        </div>
    );
}
