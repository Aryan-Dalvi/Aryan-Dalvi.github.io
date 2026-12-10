/**
 * Page change (after iverson.inc's): clicking a link marked data-tx-link draws an ink panel up over
 * the page from the bottom edge, with the name fading in at its centre; the next page opens under
 * the same panel, which then lifts away upwards to show it, and the page's own entrance plays
 * (the `page:reveal` event). Only clip-path and opacity animate.
 *
 * Layout.astro has a tiny inline script that marks <html> as "arriving" before the first paint, and
 * the CSS keeps the screen covered until this script takes over. Reduced motion, new tabs and
 * modified clicks go straight through.
 */
const KEY = 'page-tx';
const EASE = 'cubic-bezier(0.76, 0, 0.24, 1)'; // slow start, fast middle, soft landing
const COVER_MS = 750;
const HOLD_MS = 120; // a beat with the name on screen before the new page shows
const REVEAL_MS = 700;
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');

function panel(covered: boolean): { el: HTMLElement; name: HTMLElement } {
  document.querySelector('.page-tx')?.remove();
  const el = document.createElement('div');
  el.className = 'page-tx';
  el.setAttribute('aria-hidden', 'true');
  const name = document.createElement('span');
  name.className = 'page-tx__name';
  name.textContent = document.documentElement.dataset.txName ?? '';
  el.appendChild(name);
  if (covered) {
    el.style.clipPath = 'inset(0% 0% 0% 0%)';
    name.style.opacity = '1';
  }
  document.body.appendChild(el);
  return { el, name };
}

/** Draws the panel up from the bottom; resolves once the screen is covered. */
function cover(): Promise<void> {
  const { el, name } = panel(false);
  const a = el.animate([{ clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)' }], {
    duration: COVER_MS,
    easing: EASE,
    fill: 'forwards',
  });
  name.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: 300,
    delay: COVER_MS - 250,
    easing: 'linear',
    fill: 'forwards',
  });
  return a.finished.then(() => new Promise((r) => setTimeout(r, HOLD_MS)));
}

/** Lifts the panel away upwards, then lets the page play its entrance. */
function reveal(): void {
  const { el, name } = panel(true);
  document.documentElement.classList.remove('tx-arriving');
  name.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'linear', fill: 'forwards' });
  const a = el.animate([{ clipPath: 'inset(0% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 100% 0%)' }], {
    duration: REVEAL_MS,
    delay: 140,
    easing: EASE,
    fill: 'forwards',
  });
  // The entrance starts as the panel is about halfway up.
  setTimeout(() => window.dispatchEvent(new Event('page:reveal')), 140 + REVEAL_MS * 0.45);
  a.finished.then(() => el.remove());
}

export function initPageTransition(): void {
  const html = document.documentElement;
  if (html.classList.contains('tx-arriving')) {
    try {
      sessionStorage.removeItem(KEY);
    } catch {}
    if (REDUCED.matches) {
      html.classList.remove('tx-arriving');
      window.dispatchEvent(new Event('page:reveal'));
    } else {
      // Fonts first, so the page never shows in a fallback face; never wait longer than 400 ms.
      Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 400))]).then(reveal);
    }
  } else {
    // A first visit or a reload: no panel, the entrance plays straight away.
    requestAnimationFrame(() => window.dispatchEvent(new Event('page:reveal')));
  }

  let leaving = false; // the panel is already on its way up: further clicks wait for the new page
  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest<HTMLAnchorElement>('a[data-tx-link]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.target && a.target !== '_self') return;
    const to = new URL(a.href, location.href);
    if (to.origin !== location.origin) return;
    // A link to a spot on this same page just scrolls.
    if (to.pathname === location.pathname && to.hash) return;
    if (REDUCED.matches) return;
    if (leaving) {
      e.preventDefault();
      return;
    }
    // Where storage is blocked (some private modes and privacy settings) the link just opens as usual.
    try {
      sessionStorage.setItem(KEY, '1');
    } catch {
      return;
    }
    e.preventDefault();
    leaving = true;
    cover().then(() => {
      location.href = to.href;
    });
  });

  // Coming back with the browser's back button can restore the page with the panel still up.
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      leaving = false;
      document.querySelector('.page-tx')?.remove();
      html.classList.remove('tx-arriving');
    }
  });
}
