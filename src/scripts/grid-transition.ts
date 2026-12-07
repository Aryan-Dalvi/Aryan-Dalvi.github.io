/**
 * Page change through a grid. Clicking a link marked data-grid-link closes a 4 x 3 grid of ink tiles
 * over the page (a wave that starts from where you clicked), goes to the new page, and that page
 * opens the tiles again. Covering takes about 0.3 s and opening about 0.4 s, so the whole change
 * stays under a second. Reduced motion, new tabs and modified clicks go straight through.
 *
 * Layout.astro has a tiny inline script that marks <html> as "arriving" before the first paint, and
 * the CSS keeps the screen covered until this script builds the tiles and opens them.
 */
const COLS = 4;
const ROWS = 3;
const COVER_MS = 200; // each tile
const COVER_STAGGER = 22; // per step of distance from the click
const OPEN_MS = 280;
const OPEN_STAGGER = 28;
const KEY = 'grid-transition';
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');

function buildGrid(covered: boolean): { el: HTMLElement; tiles: HTMLElement[] } {
  document.querySelector('.grid-tx')?.remove();
  const el = document.createElement('div');
  el.className = 'grid-tx';
  el.setAttribute('aria-hidden', 'true');
  const tiles: HTMLElement[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const t = document.createElement('i');
      t.dataset.r = String(r);
      t.dataset.c = String(c);
      if (covered) t.style.transform = 'none';
      el.appendChild(t);
      tiles.push(t);
    }
  }
  document.body.appendChild(el);
  return { el, tiles };
}

/** Steps of distance from a tile to a point given in grid cells. */
const steps = (t: HTMLElement, cx: number, cy: number) =>
  Math.abs(Number(t.dataset.c) + 0.5 - cx) + Math.abs(Number(t.dataset.r) + 0.5 - cy);

function cover(x: number, y: number): Promise<void> {
  const { tiles } = buildGrid(false);
  const cx = (x / window.innerWidth) * COLS;
  const cy = (y / window.innerHeight) * ROWS;
  let longest = 0;
  const done = tiles.map((t) => {
    const delay = Math.round(steps(t, cx, cy) * COVER_STAGGER);
    longest = Math.max(longest, delay);
    return t.animate([{ transform: 'scale(0)' }, { transform: 'none' }], {
      duration: COVER_MS,
      delay,
      easing: 'cubic-bezier(0.5, 0, 0.2, 1)',
      fill: 'forwards',
    }).finished;
  });
  return Promise.all(done).then(() => undefined);
}

function open(): void {
  document.documentElement.classList.remove('grid-arriving');
  const { el, tiles } = buildGrid(true);
  const cx = COLS / 2;
  const cy = ROWS / 2;
  const done = tiles.map((t) => {
    // Each tile shrinks into the corner facing away from the middle, so the page opens outward.
    const ox = Number(t.dataset.c) + 0.5 < cx ? '0%' : '100%';
    const oy = Number(t.dataset.r) + 0.5 < cy ? '0%' : '100%';
    t.style.transformOrigin = `${ox} ${oy}`;
    return t.animate([{ transform: 'none' }, { transform: 'scale(0)' }], {
      duration: OPEN_MS,
      delay: Math.round((COLS / 2 + ROWS / 2 - steps(t, cx, cy)) * OPEN_STAGGER),
      easing: 'cubic-bezier(0.6, 0, 0.2, 1)',
      fill: 'forwards',
    }).finished;
  });
  Promise.all(done).then(() => el.remove());
}

export function initGridTransition(): void {
  // Arriving through the grid: open it.
  if (document.documentElement.classList.contains('grid-arriving')) {
    sessionStorage.removeItem(KEY);
    if (REDUCED.matches) document.documentElement.classList.remove('grid-arriving');
    else open();
  }

  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest<HTMLAnchorElement>('a[data-grid-link]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target && a.target !== '_self') return;
    const to = new URL(a.href, location.href);
    if (to.origin !== location.origin) return;
    // A link to a spot on this same page just scrolls.
    if (to.pathname === location.pathname && to.hash) return;
    if (REDUCED.matches) return;
    e.preventDefault();
    sessionStorage.setItem(KEY, '1');
    cover(e.clientX || window.innerWidth / 2, e.clientY || window.innerHeight / 2).then(() => {
      location.href = to.href;
    });
  });

  // Coming back with the browser's back button can restore the page with the tiles still closed.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      document.querySelector('.grid-tx')?.remove();
      document.documentElement.classList.remove('grid-arriving');
    }
  });
}
