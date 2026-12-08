/**
 * Smooth scrolling (Lenis): turns the wheel's notchy steps into one gliding scroll, which is most of
 * what makes scroll-linked motion feel calm. It keeps the real scrollbar, page position and in-page
 * links, leaves touch scrolling to the phone, and is off for reduced motion.
 */
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

export function initSmoothScroll(): Lenis | null {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  return new Lenis({ lerp: 0.1, anchors: true, autoRaf: true });
}
