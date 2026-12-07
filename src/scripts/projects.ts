/**
 * The projects list (components/Projects.astro). Bringing the pointer onto a project's row (or
 * tabbing to it) opens it: the CSS slides the card aside and shows the brief, and this script plays
 * the demo clip inside the card, tilts the card a little towards the pointer, plays the brief sheen
 * as the card lifts and settles (see .work__sheen) and moves the "view project" pill along. Clips load only when their row comes near the screen.
 */
import { initCloth } from './cloth';

const WIDE = window.matchMedia('(min-width: 1080px) and (hover: hover) and (pointer: fine)');
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * How bent the card is, t ms after it starts to lift: rises in about 0.14 s, then settles flat over
 * about a second, so the sheen is a passing glint rather than a filter.
 */
const liftAt = (t: number, peak: number) => peak * 1.6 * (1 - Math.exp(-t / 70)) * Math.exp(-t / 420);

/** Plays one lift on a card: new bends, then --lift and --motion eased back to 0. */
function makeLifter(tilt: HTMLElement) {
  let raf = 0;
  let start = 0;
  let peak = 1;
  let motion = 0;
  const frame = (now: number) => {
    const t = now - start;
    const lift = liftAt(t, peak);
    motion *= 0.9;
    tilt.style.setProperty('--lift', lift.toFixed(3));
    tilt.style.setProperty('--motion', motion.toFixed(3));
    if (t < 1800 || motion > 0.01) raf = requestAnimationFrame(frame);
    else {
      raf = 0;
      tilt.style.setProperty('--lift', '0');
      tilt.style.setProperty('--motion', '0');
    }
  };
  const run = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };
  return {
    lift(p: number) {
      if (REDUCED.matches) return;
      // Bends sit near the edges and corners, a little different every time.
      const set = (k: string, v: number) => tilt.style.setProperty(k, `${v.toFixed(1)}%`);
      set('--b1x', rand(2, 30));
      set('--b1y', rand(0, 30));
      set('--b2x', rand(70, 100));
      set('--b2y', rand(5, 45));
      set('--b3x', rand(35, 70));
      set('--b3y', rand(80, 100));
      set('--b4x', rand(75, 100));
      set('--b4y', rand(65, 100));
      peak = p;
      start = performance.now();
      run();
    },
    nudge(speed: number) {
      if (REDUCED.matches) return;
      motion = Math.min(1, Math.max(motion, speed));
      run();
    },
  };
}

export function initProjects(): void {
  const rows = [...document.querySelectorAll<HTMLElement>('.work__row')];
  if (!rows.length) return;

  // The flowy sheet under each card's picture (scripts/cloth.ts), laptops only.
  const poke = WIDE.matches && !REDUCED.matches ? initCloth(rows) : () => {};

  // Fetch each clip's first frames a screen or so before its row is reached, so hovering never waits.
  const near = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        near.unobserve(e.target);
        const v = e.target.querySelector<HTMLVideoElement>('video[data-src]');
        if (v && WIDE.matches && !REDUCED.matches) {
          v.preload = 'auto';
          v.src = v.dataset.src!;
        }
      }
    },
    { rootMargin: '100% 0px' },
  );

  for (const row of rows) {
    const tilt = row.querySelector<HTMLElement>('[data-work-tilt]')!;
    const video = row.querySelector<HTMLVideoElement>('video[data-src]');
    const lifter = makeLifter(tilt);
    let stopTimer = 0;
    let last = { x: 0, y: 0, t: 0 };
    near.observe(row);

    if (video) {
      video.addEventListener('playing', () => row.classList.add('is-playing'));
    }

    const open = () => {
      if (!WIDE.matches) return;
      if (!row.classList.contains('is-open')) lifter.lift(1);
      row.classList.add('is-open');
      clearTimeout(stopTimer);
      if (video && !REDUCED.matches) {
        if (!video.src) video.src = video.dataset.src!;
        video.play().catch(() => {});
      }
    };
    const close = () => {
      if (row.classList.contains('is-open')) lifter.lift(0.55); // it bends a little again as it lays back
      row.classList.remove('is-open', 'is-playing');
      tilt.style.removeProperty('--rx');
      tilt.style.removeProperty('--ry');
      // Let the clip fade out before pausing it.
      if (video) stopTimer = window.setTimeout(() => video.pause(), 400);
    };

    row.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse' || e.pointerType === 'pen') open();
    });
    row.addEventListener('pointerleave', close);
    row.addEventListener('focusin', (e) => {
      // Keyboard focus only; a click on the card already opened it by hover.
      if ((e.target as HTMLElement).matches(':focus-visible')) open();
    });
    row.addEventListener('focusout', (e) => {
      if (!row.contains(e.relatedTarget as Node | null)) close();
    });

    row.addEventListener('pointermove', (e) => {
      if (!row.classList.contains('is-open')) return;
      const r = tilt.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width; // 0..1 across the card
      const y = (e.clientY - r.top) / r.height;
      tilt.style.setProperty('--px', `${Math.round(e.clientX - r.left)}px`);
      tilt.style.setProperty('--py', `${Math.round(e.clientY - r.top)}px`);
      tilt.style.setProperty('--sx', x.toFixed(3));
      tilt.style.setProperty('--sy', y.toFixed(3));
      // Moving over the card shows the lattice faintly, like the sheet flexing under the pointer.
      const dt = Math.max(8, e.timeStamp - last.t);
      const speed = Math.hypot(e.clientX - last.x, e.clientY - last.y) / dt; // px per ms
      last = { x: e.clientX, y: e.clientY, t: e.timeStamp };
      if (x >= 0 && x <= 1 && y >= 0 && y <= 1) {
        lifter.nudge(Math.min(1, speed / 2));
        poke(row, x, y, speed);
      }
      if (REDUCED.matches) return;
      const cx = Math.max(-1, Math.min(1, x * 2 - 1));
      const cy = Math.max(-1, Math.min(1, y * 2 - 1));
      tilt.style.setProperty('--ry', `${(cx * 4).toFixed(2)}deg`);
      tilt.style.setProperty('--rx', `${(-cy * 3).toFixed(2)}deg`);
    });
  }

  // Leaving the wide layout (a resized window) closes everything.
  WIDE.addEventListener('change', () => {
    for (const row of rows) row.classList.remove('is-open', 'is-playing');
  });
}
