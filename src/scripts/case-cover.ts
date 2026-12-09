/**
 * Project pages: the first screen (back button, name, summary, tags) stays where it is while the
 * demo clip slides up over it, after iverson.inc's case studies (e.g. /work/figma-make).
 *
 * The staying put is CSS: .case-hero is sticky inside .case-top and the clip comes after it, so the
 * clip is drawn on top as it scrolls up. This adds the two things CSS can't know:
 *
 * - Where the clip is shorter than the first screen (phones, where it is 16:10 rather than full
 *   screen), the first screen scrolls up as usual until only a clip's height of it is left, and
 *   stays from there, so the clip covers it exactly as the clip reaches the top (--case-stick).
 *
 * - On laptops, as on iverson's: while it is being covered, the first screen drifts up at a quarter
 *   of the scroll speed (so it reads as staying put, with a little depth), and the picture inside
 *   the clip's frame trails the frame slightly (0.8 of the scroll). Both 1:1 with the scroll, no
 *   easing or timers, transform only. The picture's offset is always off screen, because the frame
 *   is as tall as the window. Off for touch, narrow screens and reduced motion.
 */

// Laptops with a mouse, as for the chapters (chapters.ts): there Lenis smooths the scroll, so
// moves tied to it stay in step. The frame is full screen from 1080px up (global.css).
const WIDE = window.matchMedia('(min-width: 1080px) and (hover: hover) and (pointer: fine)');
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');

/** How much of the scroll the first screen moves with while the clip covers it (iverson: ~0.24). */
const DRIFT = 0.24;
/** How far the picture trails its frame (iverson: 0.2). */
const TRAIL = 0.2;

export function initCaseCover(): void {
  const top = document.querySelector<HTMLElement>('[data-case-top]');
  const hero = top?.querySelector<HTMLElement>('[data-case-hero]');
  const media = top?.querySelector<HTMLElement>('[data-case-media]');
  if (!top || !hero || !media) return;
  const picture = media.querySelector<HTMLElement>('video, img');

  // ---- Where the first screen stops (all screens) ----
  const fit = () => {
    const stick = Math.min(0, media.offsetHeight - hero.offsetHeight);
    top.style.setProperty('--case-stick', `${stick}px`);
  };
  new ResizeObserver(fit).observe(hero);
  new ResizeObserver(fit).observe(media);
  fit();

  // ---- Laptops: the drift and the trailing picture ----
  const moving = () => WIDE.matches && !REDUCED.matches;
  let queued = false;
  const update = () => {
    queued = false;
    if (!moving()) return;
    const vh = window.innerHeight;
    // How far the page has scrolled past the top of the first screen, and where the clip's top is.
    const scrolled = Math.max(0, -top.getBoundingClientRect().top);
    const mediaTop = media.getBoundingClientRect().top;
    if (mediaTop > vh || mediaTop < -media.offsetHeight) return;
    // Up to the moment the clip has covered it; after that it is hidden, so it stays there.
    const drift = DRIFT * Math.min(scrolled, hero.offsetHeight);
    hero.style.transform = `translate3d(0, ${(-drift).toFixed(2)}px, 0)`;
    // Only where the frame is at least as tall as the window, so the gap it leaves is never seen.
    if (picture && media.offsetHeight >= vh - 1) {
      picture.style.transform = `translate3d(0, ${(-TRAIL * mediaTop).toFixed(2)}px, 0)`;
    }
  };
  const queue = () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(update);
    }
  };
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', queue);

  const reset = () => {
    hero.style.removeProperty('transform');
    picture?.style.removeProperty('transform');
    queue();
  };
  WIDE.addEventListener('change', reset);
  REDUCED.addEventListener('change', reset);
  reset();
}
