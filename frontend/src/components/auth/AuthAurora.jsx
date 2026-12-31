import { useEffect } from "react";

import {
    Building2,
    BriefcaseBusiness,
    HardHat,
    ShoppingBag,
    Store,
    UserRound,
} from "lucide-react";

const cards = [
    {
        className: "auth-float-product",
        Icon: ShoppingBag,
        eyebrow: "Marketplace",
        title: "Smart phone",
        meta: "18,500 ETB",
    },
    {
        className: "auth-float-seller",
        Icon: Store,
        eyebrow: "Verified seller",
        title: "Addis Market",
        meta: "Addis Ababa",
    },
    {
        className: "auth-float-worker",
        Icon: UserRound,
        eyebrow: "Skilled worker",
        title: "Abel Tesfaye",
        meta: "4 years experience",
    },
    {
        className: "auth-float-service",
        Icon: HardHat,
        eyebrow: "Work service",
        title: "Interior painting",
        meta: "From 1,200 ETB",
    },
    {
        className: "auth-float-daily",
        Icon: BriefcaseBusiness,
        eyebrow: "Daily work",
        title: "Warehouse assistant",
        meta: "800 ETB / day",
    },
    {
        className: "auth-float-job",
        Icon: Building2,
        eyebrow: "Organization",
        title: "Finance officer",
        meta: "Deadline soon",
    },
];

export default function AuthAurora() {
    useEffect(() => {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;

        const handlePointerMove = (event) => {
            const x = (event.clientX / window.innerWidth - 0.5) * 18;
            const y = (event.clientY / window.innerHeight - 0.5) * 18;
            document.documentElement.style.setProperty("--auth-parallax-x", `${x}px`);
            document.documentElement.style.setProperty("--auth-parallax-y", `${y}px`);
        };

        window.addEventListener("pointermove", handlePointerMove, { passive: true });
        return () => {
            window.removeEventListener("pointermove", handlePointerMove);
            document.documentElement.style.removeProperty("--auth-parallax-x");
            document.documentElement.style.removeProperty("--auth-parallax-y");
        };
    }, []);

    return (
        <>
            <div className="auth-aurora" aria-hidden="true">
                <span className="auth-aurora-light auth-aurora-light-one" />
                <span className="auth-aurora-light auth-aurora-light-two" />
                <span className="auth-aurora-light auth-aurora-light-three" />
                <span className="auth-3d-sphere auth-3d-sphere-one" />
                <span className="auth-3d-sphere auth-3d-sphere-two" />
                <span className="auth-3d-ring auth-3d-ring-one" />
                <span className="auth-3d-ring auth-3d-ring-two" />
                <span className="auth-3d-cube auth-3d-cube-one" />
                <span className="auth-3d-cube auth-3d-cube-two" />
                {Array.from({ length: 14 }, (_, index) => (
                    <span
                        key={index}
                        className="auth-3d-particle"
                        style={{
                            "--particle-index": index,
                            left: `${8 + ((index * 29) % 84)}%`,
                            top: `${10 + ((index * 41) % 78)}%`,
                            animationDelay: `${-index * 0.7}s`,
                        }}
                    />
                ))}
            </div>

            <div className="auth-marketplace-art" aria-hidden="true">
                {cards.map(({ className, Icon, eyebrow, title, meta }) => (
                    <div className={`auth-floating-card ${className}`} key={className}>
                        <span className="auth-floating-icon">
                            <Icon size={18} strokeWidth={2} />
                        </span>
                        <span className="auth-floating-copy">
                            <small>{eyebrow}</small>
                            <strong>{title}</strong>
                            <span>{meta}</span>
                        </span>
                    </div>
                ))}
            </div>
        </>
    );
}
