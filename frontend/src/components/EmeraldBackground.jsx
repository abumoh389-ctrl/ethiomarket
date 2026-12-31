/**
 * EmeraldBackground
 *
 * CSS 3D + Framer Motion decorative layer. Renders behind content
 * (z-index 0, pointer-events none, position absolute, inset 0).
 *
 * Procedural decoratives (no uploaded assets): parallax atmospheric layers,
 * floating emerald glass spheres, rotating glass rings, perspective cubes,
 * marketplace-themed CSS glyphs (bag, briefcase, tag), decorative floating
 * UI cards with skeleton lines, and particle dots. Every position is
 * generated once per mount through deterministic seeded builders.
 *
 * Mount note: the host page should keep interactive content stacked above
 * this layer (for example position: relative with z-index: 1) so reading
 * controls are never covered; the layer itself never captures pointers.
 *
 * Props:
 *   intensity  "strong" | "subtle"  — "subtle" is the default.
 *
 * Respects prefers-reduced-motion: when the media-query matches, all
 * Framer Motion animations are skipped and static decoratives are shown.
 */

import { useMemo } from "react";
import { motion } from "framer-motion";
import "./EmeraldBackground.css";

// ---------------------------------------------------------------------------
// Deterministic pseudo-random helpers (seed-based so SSR/hydration is safe)
// ---------------------------------------------------------------------------
function seededRandom(seed) {
    const x = Math.sin(seed + 1) * 10000;
    return x - Math.floor(x);
}

function sr(seed) {
    return seededRandom(seed);
}

// ---------------------------------------------------------------------------
// Geometry data computed once at mount via useMemo
// ---------------------------------------------------------------------------
function buildSpheres(count) {
    return Array.from({ length: count }, (_, i) => ({
        id: i,
        size: 48 + sr(i * 7) * 72,          // 48–120 px
        left: 4 + sr(i * 11) * 90,           // 4–94 %
        top: 4 + sr(i * 13) * 88,            // 4–92 %
        duration: 4 + sr(i * 17) * 4,        // 4–8 s
        delay: -(sr(i * 19) * 6),            // 0–-6 s offset
    }));
}

function buildRings(count) {
    return Array.from({ length: count }, (_, i) => ({
        id: i,
        size: 80 + sr(i * 23 + 1) * 100,    // 80–180 px
        left: 5 + sr(i * 29 + 2) * 88,
        top: 5 + sr(i * 31 + 3) * 88,
        duration: 10 + sr(i * 37 + 4) * 14, // 10–24 s
        delay: -(sr(i * 41 + 5) * 8),
        direction: i % 2 === 0 ? 360 : -360,
    }));
}

function buildCubes(count) {
    return Array.from({ length: count }, (_, i) => ({
        id: i,
        size: 28 + sr(i * 43 + 6) * 32,     // 28–60 px
        left: 6 + sr(i * 47 + 7) * 86,
        top: 6 + sr(i * 53 + 8) * 86,
        duration: 6 + sr(i * 59 + 9) * 6,   // 6–12 s
        delay: -(sr(i * 61 + 10) * 8),
        rotX: 15 + sr(i * 67 + 11) * 25,
        rotY: -25 + sr(i * 71 + 12) * 50,
    }));
}

function buildParticles(count) {
    return Array.from({ length: count }, (_, i) => ({
        id: i,
        size: 3 + sr(i * 73 + 13) * 4,      // 3–7 px
        left: 2 + sr(i * 79 + 14) * 95,
        top: 2 + sr(i * 83 + 15) * 95,
        duration: 3 + sr(i * 89 + 16) * 5,  // 3–8 s
        delay: -(sr(i * 97 + 17) * 6),
    }));
}

/**
 * Marketplace-themed geometric icon shapes drawn purely in CSS:
 * shopping bag, briefcase, and price tag glyphs.
 */
function buildIcons(count) {
    const kinds = ["bag", "briefcase", "tag"];

    return Array.from({ length: count }, (_, i) => ({
        id: i,
        kind: kinds[i % kinds.length],
        size: 26 + sr(i * 101 + 18) * 26,   // 26–52 px
        left: 5 + sr(i * 103 + 19) * 88,
        top: 5 + sr(i * 107 + 20) * 88,
        duration: 7 + sr(i * 109 + 21) * 5,  // 7–12 s
        delay: -(sr(i * 113 + 22) * 8),
        rotate: -12 + sr(i * 127 + 23) * 24, // -12–12 deg
    }));
}

/**
 * Decorative floating UI cards rendered as glass panels with
 * procedurally sized skeleton lines — no image assets.
 */
function buildFloatCards(count) {
    return Array.from({ length: count }, (_, i) => ({
        id: i,
        width: 108 + Math.round(sr(i * 131 + 24) * 46),  // 108–154 px
        left: 6 + sr(i * 137 + 25) * 82,
        top: 8 + sr(i * 139 + 26) * 78,
        duration: 9 + sr(i * 149 + 27) * 6,               // 9–15 s
        delay: -(sr(i * 151 + 28) * 9),
    }));
}


// ---------------------------------------------------------------------------
// Sub-components
// ---------------------------------------------------------------------------
function Sphere({ item, animate }) {
    const gradient = `radial-gradient(circle at 32% 26%, rgba(255,255,255,0.72) 0%, transparent 18%),
        radial-gradient(circle at 68% 68%, rgba(45,212,191,0.18) 0%, transparent 42%),
        rgba(8,127,91,0.18)`;

    const style = {
        width: item.size,
        height: item.size,
        left: `${item.left}%`,
        top: `${item.top}%`,
        background: gradient,
        border: "1px solid rgba(167,232,200,0.40)",
        backdropFilter: "blur(6px)",
        boxShadow:
            "inset 10px 14px 24px rgba(167,243,208,0.14), inset -12px -16px 26px rgba(2,40,29,0.28), 0 18px 40px rgba(0,0,0,0.18)",
    };

    if (!animate) {
        return <div className="emerald-sphere" style={style} aria-hidden="true" />;
    }

    return (
        <motion.div
            className="emerald-sphere"
            style={style}
            aria-hidden="true"
            animate={{ y: [0, -20, 0] }}
            transition={{
                duration: item.duration,
                delay: item.delay,
                repeat: Infinity,
                ease: "easeInOut",
            }}
        />
    );
}

function Ring({ item, animate }) {
    const style = {
        width: item.size,
        height: item.size,
        left: `${item.left}%`,
        top: `${item.top}%`,
        border: "2px solid rgba(8,127,91,0.30)",
        boxShadow: "inset 0 0 14px rgba(167,243,208,0.14), 0 0 20px rgba(45,212,191,0.07)",
    };

    if (!animate) {
        return <div className="emerald-ring" style={style} aria-hidden="true" />;
    }

    return (
        <motion.div
            className="emerald-ring"
            style={style}
            aria-hidden="true"
            animate={{ rotate: item.direction }}
            transition={{
                duration: item.duration,
                delay: item.delay,
                repeat: Infinity,
                ease: "linear",
            }}
        />
    );
}

function Cube({ item, animate }) {
    const style = {
        width: item.size,
        height: item.size,
        left: `${item.left}%`,
        top: `${item.top}%`,
        background:
            "linear-gradient(145deg, rgba(167,232,200,0.22), rgba(8,127,91,0.10))",
        border: "1px solid rgba(167,232,200,0.30)",
        borderRadius: 8,
        boxShadow: "10px 14px 32px rgba(0,0,0,0.16)",
        transform: `perspective(600px) rotateX(${item.rotX}deg) rotateY(${item.rotY}deg)`,
    };

    if (!animate) {
        return <div className="emerald-cube" style={style} aria-hidden="true" />;
    }

    return (
        <motion.div
            className="emerald-cube"
            style={style}
            aria-hidden="true"
            animate={{
                y: [0, -16, 0],
                rotateX: [item.rotX, item.rotX + 20, item.rotX],
                rotateY: [item.rotY, item.rotY + 25, item.rotY],
            }}
            transition={{
                duration: item.duration,
                delay: item.delay,
                repeat: Infinity,
                ease: "easeInOut",
            }}
        />
    );
}

function Particle({ item, animate }) {
    const style = {
        width: item.size,
        height: item.size,
        left: `${item.left}%`,
        top: `${item.top}%`,
        background: "rgba(167,243,208,0.72)",
        boxShadow: "0 0 10px rgba(94,234,212,0.76)",
    };

    if (!animate) {
        return <div className="emerald-particle" style={style} aria-hidden="true" />;
    }

    return (
        <motion.div
            className="emerald-particle"
            style={style}
            aria-hidden="true"
            animate={{
                y: [0, -14, 0],
                opacity: [0.3, 0.9, 0.3],
            }}
            transition={{
                duration: item.duration,
                delay: item.delay,
                repeat: Infinity,
                ease: "easeInOut",
            }}
        />
    );
}

/**
 * Marketplace icon glyphs (bag, briefcase, tag). The shapes themselves are
 * built in EmeraldBackground.css with borders and pseudo-elements only.
 */
function IconShape({ item, animate }) {
    const style = {
        width: item.size,
        height: item.size,
        left: `${item.left}%`,
        top: `${item.top}%`,
    };

    if (!animate) {
        return (
            <div
                className={`emerald-icon emerald-icon--${item.kind}`}
                style={style}
                aria-hidden="true"
            />
        );
    }

    return (
        <motion.div
            className={`emerald-icon emerald-icon--${item.kind}`}
            style={style}
            aria-hidden="true"
            animate={{
                y: [0, -18, 0],
                rotate: [item.rotate, item.rotate + 10, item.rotate],
            }}
            transition={{
                duration: item.duration,
                delay: item.delay,
                repeat: Infinity,
                ease: "easeInOut",
            }}
        />
    );
}

/**
 * Floating decorative UI card with skeleton lines. Sized procedurally;
 * the lines themselves come from CSS child rules.
 */
function FloatCard({ item, animate }) {
    const style = {
        width: item.width,
        left: `${item.left}%`,
        top: `${item.top}%`,
    };

    const body = (
        <>
            <span className="emerald-float-line emerald-float-line--head" />
            <span className="emerald-float-line" />
            <span className="emerald-float-line emerald-float-line--short" />
        </>
    );

    if (!animate) {
        return (
            <div className="emerald-float-card" style={style} aria-hidden="true">
                {body}
            </div>
        );
    }

    return (
        <motion.div
            className="emerald-float-card"
            style={style}
            aria-hidden="true"
            animate={{ y: [0, -22, 0] }}
            transition={{
                duration: item.duration,
                delay: item.delay,
                repeat: Infinity,
                ease: "easeInOut",
            }}
        >
            {body}
        </motion.div>
    );
}

/**
 * Parallax atmospheric layer: layers drift at different speeds so the
 * background reads as separated depth planes.
 */
function ParallaxLayer({ layerClass, duration, offset, animate }) {
    if (!animate) {
        return <div className={`emerald-bg-layer ${layerClass}`} />;
    }

    return (
        <motion.div
            className={`emerald-bg-layer ${layerClass}`}
            animate={{ y: [0, -offset, 0], x: [0, offset / 2, 0] }}
            transition={{
                duration,
                repeat: Infinity,
                ease: "easeInOut",
            }}
        />
    );
}


// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------
export default function EmeraldBackground({ intensity = "subtle" }) {
    const isStrong = intensity === "strong";

    // Detect reduced-motion once at mount (not reactive — intentional)
    const reducedMotion = useMemo(
        () =>
            typeof window !== "undefined" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        []
    );

    const animate = !reducedMotion;

    // Counts differ by intensity
    const sphereCount = isStrong ? 8 : 4;
    const ringCount = isStrong ? 4 : 2;
    const cubeCount = isStrong ? 6 : 3;
    const particleCount = isStrong ? 20 : 10;
    const iconCount = isStrong ? 6 : 3;
    const floatCardCount = isStrong ? 4 : 2;

    const spheres = useMemo(() => buildSpheres(sphereCount), [sphereCount]);
    const rings = useMemo(() => buildRings(ringCount), [ringCount]);
    const cubes = useMemo(() => buildCubes(cubeCount), [cubeCount]);
    const particles = useMemo(() => buildParticles(particleCount), [particleCount]);
    const icons = useMemo(() => buildIcons(iconCount), [iconCount]);
    const floatCards = useMemo(() => buildFloatCards(floatCardCount), [floatCardCount]);


    const modifiers = [
        `emerald-bg--${intensity}`,
        reducedMotion ? "emerald-bg--reduced" : "",
    ]
        .filter(Boolean)
        .join(" ");

    return (
        <div className={`emerald-bg ${modifiers}`} aria-hidden="true">
            {/* Parallax atmospheric gradient layers */}
            <ParallaxLayer
                layerClass="emerald-bg-layer-base"
                duration={isStrong ? 18 : 26}
                offset={isStrong ? 26 : 14}
                animate={animate}
            />
            <ParallaxLayer
                layerClass="emerald-bg-layer-mid"
                duration={isStrong ? 13 : 20}
                offset={isStrong ? 40 : 22}
                animate={animate}
            />

            {/* Floating glass spheres */}
            {spheres.map((item) => (
                <Sphere key={item.id} item={item} animate={animate} />
            ))}

            {/* Rotating rings */}
            {rings.map((item) => (
                <Ring key={item.id} item={item} animate={animate} />
            ))}

            {/* Geometric cubes */}
            {cubes.map((item) => (
                <Cube key={item.id} item={item} animate={animate} />
            ))}

            {/* Marketplace icon glyphs: bag, briefcase, tag */}
            {icons.map((item) => (
                <IconShape key={item.id} item={item} animate={animate} />
            ))}

            {/* Decorative floating UI cards */}
            {floatCards.map((item) => (
                <FloatCard key={item.id} item={item} animate={animate} />
            ))}

            {/* Particle dots */}
            {particles.map((item) => (
                <Particle key={item.id} item={item} animate={animate} />
            ))}
        </div>
    );
}
