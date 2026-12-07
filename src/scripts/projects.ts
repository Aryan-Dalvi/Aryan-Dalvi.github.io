/**
 * The projects list (components/Projects.astro). Bringing the pointer onto a project's row (or
 * tabbing to it) opens it: the CSS slides the card aside and shows the brief, and this script plays
 * the demo clip inside the card, tilts the card a little towards the pointer, steers the rainbow
 * shine with it and moves the "view project" pill along. Clips load only when their row comes near the screen.
 */
const WIDE = window.matchMedia('(min-width: 1080px) and (hover: hover) and (pointer: fine)');
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');

export function initProjects(): void {
  const rows = [...document.querySelectorAll<HTMLElement>('.work__row')];
  if (!rows.length) return;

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
    let stopTimer = 0;
    near.observe(row);

    if (video) {
      video.addEventListener('playing', () => row.classList.add('is-playing'));
    }

    const open = () => {
      if (!WIDE.matches) return;
      row.classList.add('is-open');
      clearTimeout(stopTimer);
      if (video && !REDUCED.matches) {
        if (!video.src) video.src = video.dataset.src!;
        video.play().catch(() => {});
      }
    };
    const close = () => {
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
