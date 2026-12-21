/**
 * The projects as full-screen chapters (components/Projects.astro), after iverson.inc.
 *
 * Each chapter is the name alone in 75vh, then a frame exactly the size of the screen, drawn shrunk
 * (scale 0.55) under a veil of the page colour, then the details. As the chapter scrolls up, the
 * frame grows and the veil lifts, 1:1 with the scroll (no easing, no timers), and it reaches full size
 * at the moment its top meets the top of the window. From there it simply scrolls on, so nothing is
 * ever pinned or held. Only transform and opacity change, so the page never re-lays out mid-scroll.
 *
 * Smaller moments are timed instead of scrubbed, quick to leave and slower to arrive: the name's
 * letters fade in one after another, and the details (which sit below the frame, never over it) rise
 * in and their hairline draws across as they come onto the screen.
 *
 * Narrow screens, touch and reduced motion: the CSS stacks everything and this only plays each clip
 * while it is on screen.
 *
 * Every clip plays from its first frame each time it comes back: once its frame has left the screen
 * entirely, the paused clip is wound back to the start, out of sight, so nobody has to sit through the
 * rest of a clip they scrolled past by accident.
 */
import { initCursorPill } from './cursor-pill';

// Must match the media query on the chapter styles in global.css.
const WIDE = window.matchMedia('(min-width: 1080px) and (hover: hover) and (pointer: fine)');
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');

const START_SCALE = 0.55;
const VEIL = 0.5;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

interface Chapter {
  el: HTMLElement;
  head: HTMLElement;
  frame: HTMLElement;
  details: HTMLElement;
  video: HTMLVideoElement | null;
}

function load(video: HTMLVideoElement, big: boolean) {
  const src = big ? video.dataset.src! : video.dataset.srcSmall!;
  if (video.dataset.loaded === src) return;
  video.dataset.loaded = src;
  video.preload = 'auto';
  video.src = src;
}

function play(video: HTMLVideoElement | null, on: boolean) {
  if (!video || !video.dataset.loaded) return;
  if (on && video.paused) video.play().catch(() => {});
  else if (!on && !video.paused) video.pause();
}

// Wind a paused clip back to its first frame. Only called once its frame is off the screen, so the
// jump is never seen and the clip starts from the top when it next plays.
function rewind(video: HTMLVideoElement | null) {
  if (!video || !video.paused || video.currentTime === 0) return;
  video.currentTime = 0;
}

export function initChapters(): void {
  const chapters: Chapter[] = [...document.querySelectorAll<HTMLElement>('[data-chapter]')].map((el) => ({
    el,
    head: el.querySelector<HTMLElement>('.chapter__head')!,
    frame: el.querySelector<HTMLElement>('[data-chapter-frame]')!,
    details: el.querySelector<HTMLElement>('[data-chapter-details]')!,
    video: el.querySelector<HTMLVideoElement>('video[data-src]'),
  }));
  if (!chapters.length) return;

  for (const c of chapters) {
    c.video?.addEventListener('playing', () => c.el.classList.add('is-playing'));
  }

  const scrubbing = () => WIDE.matches && !REDUCED.matches;

  // ---- Laptops: the scrubbed frames ----
  let queued = false;
  const update = () => {
    queued = false;
    if (!scrubbing()) return;
    const vh = window.innerHeight;
    for (const c of chapters) {
      const r = c.el.getBoundingClientRect();
      // Fetch the clip a couple of screens early so it is ready by the time the frame is big.
      if (c.video && r.top < vh * 2.5 && r.bottom > -vh) load(c.video, true);
      if (r.top > vh * 1.2 || r.bottom < -vh * 0.6) {
        play(c.video, false);
        rewind(c.video);
        continue;
      }
      // Where the frame's top would be unscaled (the head above it is never transformed).
      const ft = c.head.getBoundingClientRect().bottom;
      // Grows from "frame top at the screen's bottom" to "frame top at the screen's top".
      const grow = clamp01((vh - ft) / vh);
      // The veil lifts over the last three quarters of that.
      const lift = clamp01((vh * 0.75 - ft) / (vh * 0.75));
      const scale = START_SCALE + (1 - START_SCALE) * grow;
      c.frame.style.transform = `scale(${scale.toFixed(4)})`;
      c.frame.style.setProperty('--veil', (VEIL * (1 - lift)).toFixed(3));

      // The name: in as it comes up the screen, out (quickly) if you scroll back above it.
      if (r.top < vh * 0.8) c.el.classList.add('is-named');
      else if (r.top > vh * 0.9) c.el.classList.remove('is-named');

      // The details, as they come onto the screen below the frame.
      const dt = c.details.getBoundingClientRect().top;
      if (dt < vh - 24) c.el.classList.add('is-detailed');
      else if (dt > vh) c.el.classList.remove('is-detailed');

      // Play while the frame is coming up or on screen; once it is wholly off, start over next time.
      const onScreen = ft < vh && ft + vh > 0;
      play(c.video, grow > 0.12 && onScreen);
      if (!onScreen) rewind(c.video);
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

  // The "view project" pill glides after the pointer over the frames.
  initCursorPill(
    chapters.map((c) => c.frame),
    scrubbing,
  );

  // ---- Narrow screens, touch and reduced motion: play each clip while it is mostly on screen ----
  const seen = new IntersectionObserver(
    (entries) => {
      if (scrubbing()) return;
      for (const e of entries) {
        const c = chapters.find((x) => x.frame === e.target);
        if (!c?.video || REDUCED.matches) continue;
        if (e.isIntersecting) load(c.video, false);
        play(c.video, e.intersectionRatio > 0.5);
        if (!e.isIntersecting) rewind(c.video);
      }
    },
    { threshold: [0, 0.5, 1] },
  );
  for (const c of chapters) seen.observe(c.frame);

  const reset = () => {
    for (const c of chapters) {
      c.frame.style.removeProperty('transform');
      c.frame.style.removeProperty('--veil');
      c.el.classList.remove('is-named', 'is-detailed');
      play(c.video, false);
    }
    queue();
  };
  WIDE.addEventListener('change', reset);
  REDUCED.addEventListener('change', reset);
  reset();
}
