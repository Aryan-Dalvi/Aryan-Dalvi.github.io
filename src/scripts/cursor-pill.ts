/**
 * The "view project" pill that stands in for the pointer over a chapter's frame (scripts/chapters.ts).
 *
 * There is one pill for the whole page, fixed to the screen rather than placed inside a frame, so it
 * keeps its size while the frames grow, is never cut off at a frame's edge, and stays under the
 * pointer while the page scrolls beneath it. Each frame it glides a set share of the way to the
 * pointer (worked out from the time since the last frame, so it feels the same on 60 Hz and 120 Hz
 * screens), which makes its motion smooth however unevenly the mouse reports. Whether it shows is
 * checked every frame against where the frames are now, not only when the mouse moves, so scrolling
 * a frame under a still pointer brings the pill in, and scrolling it away takes the pill out.
 *
 * Only transform and opacity change. It runs only while there is something to move or show.
 */

/** How quickly the pill closes the gap to the pointer: about 28% of the way per 60 Hz frame. */
const FOLLOW = 20;
/** Closer than this (px) counts as arrived. */
const SETTLED = 0.1;
/** Keep checking this long after the pill hides, so its fade-out finishes where it is. */
const LINGER_MS = 400;

export function initCursorPill(frames: HTMLElement[], active: () => boolean): void {
  if (!frames.length) return;

  const pill = document.createElement('div');
  pill.className = 'cursor-pill';
  pill.setAttribute('aria-hidden', 'true');
  const label = document.createElement('span');
  label.className = 'cursor-pill__label';
  label.textContent = 'view project';
  pill.appendChild(label);
  document.body.appendChild(pill);

  let px = 0; // the pointer
  let py = 0;
  let inWindow = false;
  let x = 0; // the pill
  let y = 0;
  let shown = false;
  let hiddenAt = 0;
  let last = 0;
  let running = false;

  const over = () => {
    if (!inWindow || !active()) return false;
    // Not while the pointer is on the side menu, which floats over the frames.
    if (document.elementFromPoint(px, py)?.closest('[data-menu]')) return false;
    const vh = window.innerHeight;
    for (const f of frames) {
      const r = f.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) continue;
      if (px >= r.left && px <= r.right && py >= r.top && py <= r.bottom) return true;
    }
    return false;
  };

  const place = () => {
    pill.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
  };

  const tick = (t: number) => {
    const dt = last ? Math.min(t - last, 64) / 1000 : 1 / 60;
    last = t;

    const on = over();
    if (on && !shown) {
      // Fully faded out: start right at the pointer instead of flying in from where it last was.
      if (t - hiddenAt > LINGER_MS) {
        x = px;
        y = py;
      }
      shown = true;
      pill.classList.add('is-on');
    } else if (!on && shown) {
      shown = false;
      hiddenAt = t;
      pill.classList.remove('is-on');
    }

    const k = 1 - Math.exp(-FOLLOW * dt);
    x += (px - x) * k;
    y += (py - y) * k;
    const settled = Math.abs(px - x) < SETTLED && Math.abs(py - y) < SETTLED;
    if (settled) {
      x = px;
      y = py;
    }
    place();

    if (shown || !settled || t - hiddenAt < LINGER_MS) {
      requestAnimationFrame(tick);
    } else {
      running = false;
      last = 0;
    }
  };

  const wake = () => {
    if (running) return;
    running = true;
    requestAnimationFrame(tick);
  };

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      px = e.clientX;
      py = e.clientY;
      inWindow = true;
      wake();
    },
    { passive: true },
  );
  // The pointer left the window.
  document.addEventListener('mouseout', (e) => {
    if (!e.relatedTarget) {
      inWindow = false;
      wake();
    }
  });
  // The page moving under a still pointer can bring a frame in or take it away.
  window.addEventListener('scroll', wake, { passive: true });
  window.addEventListener('resize', wake);
  // Back from the browser's cache: hide it until the pointer moves again.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      inWindow = false;
      wake();
    }
  });
}
