/**
 * Smooth scrolling (Lenis): turns the wheel's notchy steps into one gliding scroll, which is most of
 * what makes scroll-linked motion feel calm. It keeps the real scrollbar, page position and in-page
 * links, leaves touch scrolling to the phone, and is off for reduced motion.
 */
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

let lenis: Lenis | null = null;

export function initSmoothScroll(): Lenis | null {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  lenis = new Lenis({ lerp: 0.1, anchors: true, autoRaf: true });
  return lenis;
}

/** The running Lenis, if smooth scrolling is on (for glides started from code, e.g. the menu). */
export const getLenis = (): Lenis | null => lenis;
