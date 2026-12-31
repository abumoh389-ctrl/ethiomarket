/**
 * useScrollParallax(strength)
 *
 * Maps scroll position of a ref'd scroll container (falling back to the
 * window) into a vertical parallax offset for the PhotoScroll background
 * layers. `parallaxY` is always 0 while the Reduced Motion Preference is
 * active, so consumers can apply it unconditionally.
 *
 * @param {number} strength Parallax rate multiplier (default 0.3).
 * @returns {{ ref: import("react").RefObject<HTMLDivElement|null>, parallaxY: number }}
 */
import { useEffect, useRef, useState } from "react";

const MAX_PARALLAX_PX = 240;

export default function useScrollParallax(strength = 0.3) {
  const ref = useRef(null);
  const [parallaxY, setParallaxY] = useState(0);

  useEffect(() => {
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (reducedMotion) {
      setParallaxY(0);
      return undefined;
    }

    let frame = null;

    const read = () => {
      frame = null;

      const element = ref.current;

      const elementScroll = element ? element.scrollTop : 0;
      const windowScroll =
        typeof window === "undefined"
          ? 0
          : window.scrollY || document.documentElement.scrollTop || 0;

      // Prefer the scroll container when it actually scrolls; otherwise
      // follow the page scroll (PhotoScroll feeds scroll the window).
      const offset = elementScroll > 0 ? elementScroll : windowScroll;

      setParallaxY(-Math.min(Math.abs(offset * strength), MAX_PARALLAX_PX));
    };

    const schedule = () => {
      if (frame == null) {
        frame = window.requestAnimationFrame(read);
      }
    };

    const element = ref.current;

    window.addEventListener("scroll", schedule, { passive: true });

    if (element) {
      element.addEventListener("scroll", schedule, { passive: true });
    }

    read();

    return () => {
      window.removeEventListener("scroll", schedule);

      if (element) {
        element.removeEventListener("scroll", schedule);
      }

      if (frame != null) {
        window.cancelAnimationFrame(frame);
      }
    };
  }, [strength]);

  return { ref, parallaxY };
}
