import { useRef, useState } from "react";
import { motion } from "framer-motion";

import useScrollParallax from "../../hooks/useScrollParallax";
import "./PhotoFrameObjects.css";

/**
 * PhotoFrameObjects
 *
 * Procedural CSS/Framer background layer for the PhotoScroll page (no WebGL /
 * React Three Fiber): floating photo-frame rectangles with emerald borders and
 * gradient fills, CSS-drawn camera glyphs, and particle dots. The layout is
 * memoized exactly once per mount so recomputation never happens across
 * re-renders, and scroll parallax comes from useScrollParallax.
 *
 * Accessibility/perf contract:
 *   - pointer-events: none; the layer never blocks feed scrolling;
 *   - absolute inset 0 at z-index 0 behind the feed content;
 *   - prefers-reduced-motion renders the same composition statically and the
 *     parallax offset stays 0.
 *
 * Props:
 *   intensity "subtle" (default) or "bold" — scales opacity and motion range.
 *
 * Requirement refs: 12.1, 12.2, 12.4
 */

const FRAME_COUNT = 6;
const PARTICLE_COUNT = 14;

const INTENSITY_PRESETS = {
  subtle: { opacity: 0.5, drift: 14, duration: 9 },
  bold: { opacity: 0.8, drift: 26, duration: 6 },
};

// Deterministic pseudo-random helpers keep the composition stable across
// re-renders without persisting anything.
function seededUnit(index, salt) {
  const value = Math.sin((index + 1) * 12.9898 * (salt + 1)) * 43758.5453;

  return value - Math.floor(value);
}

/**
 * Build the static layout once: frames with position/size/rotation, camera
 * glyph slots, and particle dot coordinates.
 */
function buildLayout() {
  const frames = [];

  for (let index = 0; index < FRAME_COUNT; index += 1) {
    frames.push({
      id: `frame-${index}`,
      left: 4 + seededUnit(index, 1) * 78,
      top: 6 + seededUnit(index, 2) * 74,
      width: 120 + Math.round(seededUnit(index, 3) * 120),
      height: 90 + Math.round(seededUnit(index, 4) * 110),
      rotate: -14 + seededUnit(index, 5) * 28,
      delay: seededUnit(index, 6) * 2.5,
      camera: seededUnit(index, 7) > 0.45,
    });
  }

  const particles = [];

  for (let index = 0; index < PARTICLE_COUNT; index += 1) {
    particles.push({
      id: `dot-${index}`,
      left: seededUnit(index, 11) * 96,
      top: seededUnit(index, 12) * 92,
      size: 3 + Math.round(seededUnit(index, 13) * 5),
      delay: seededUnit(index, 14) * 3,
    });
  }

  return { frames, particles };
}

export default function PhotoFrameObjects({ intensity = "subtle" }) {
  const layoutRef = useRef(null);

  if (!layoutRef.current) {
    layoutRef.current = buildLayout();
  }

  const { frames, particles } = layoutRef.current;

  const preset = INTENSITY_PRESETS[intensity] || INTENSITY_PRESETS.subtle;

  const [reducedMotion] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  const { ref, parallaxY } = useScrollParallax(0.25);

  return (
    <div
      ref={ref}
      className={`photo-frame-objects intensity-${intensity === "bold" ? "bold" : "subtle"}`}
      aria-hidden="true"
      style={{ transform: `translate3d(0, ${parallaxY}px, 0)` }}
    >
      {frames.map((frame) => {
        const frameStyle = {
          left: `${frame.left}%`,
          top: `${frame.top}%`,
          width: `${frame.width}px`,
          height: `${frame.height}px`,
          transform: `rotate(${frame.rotate}deg)`,
          opacity: preset.opacity,
        };

        if (reducedMotion) {
          return (
            <div key={frame.id} className="photo-frame-object" style={frameStyle}>
              {frame.camera && (
                <span className="photo-frame-camera" aria-hidden="true">
                  <span className="photo-frame-camera-lens" />
                  <span className="photo-frame-camera-flash" />
                </span>
              )}
              <span className="photo-frame-gradient" aria-hidden="true" />
            </div>
          );
        }

        return (
          <motion.div
            key={frame.id}
            className="photo-frame-object"
            style={frameStyle}
            animate={{ y: [0, -preset.drift, 0] }}
            transition={{
              duration: preset.duration,
              delay: frame.delay,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            {frame.camera && (
              <span className="photo-frame-camera" aria-hidden="true">
                <span className="photo-frame-camera-lens" />
                <span className="photo-frame-camera-flash" />
              </span>
            )}
            <span className="photo-frame-gradient" aria-hidden="true" />
          </motion.div>
        );
      })}

      {particles.map((particle) => {
        const dotStyle = {
          left: `${particle.left}%`,
          top: `${particle.top}%`,
          width: `${particle.size}px`,
          height: `${particle.size}px`,
          animationDelay: `${particle.delay}s`,
        };

        if (reducedMotion) {
          return <span key={particle.id} className="photo-frame-dot" style={dotStyle} />;
        }

        return (
          <motion.span
            key={particle.id}
            className="photo-frame-dot"
            style={dotStyle}
            animate={{ opacity: [0.25, preset.opacity, 0.25] }}
            transition={{
              duration: preset.duration,
              delay: particle.delay,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
        );
      })}
    </div>
  );
}
