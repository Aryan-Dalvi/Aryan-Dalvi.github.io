/**
 * Navigation behaviour:
 * - Same-page links (#work, #contact, the contents list...) scroll smoothly instead of jumping.
 * - The top bar marks the page you are on.
 */
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
const samePath = (a: string, b: string) => a.replace(/\/+$/, '') === b.replace(/\/+$/, '');

/** Top of an element in the document, ignoring any transform. */
function docTop(el: HTMLElement): number {
  let y = 0;
  for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
  return y;
}

/** Scroll smoothly to an in-page target. */
function goTo(hash: string) {
  const id = decodeURIComponent(hash.slice(1));
  const target = id === 'top' ? document.body : document.getElementById(id);
  if (!target) return false;
  const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
  const top = id === 'top' ? 0 : Math.max(0, docTop(target) - margin);
  window.scrollTo({ top, behavior: REDUCED.matches ? 'instant' : 'smooth' });
  history.replaceState(history.state, '', id === 'top' ? location.pathname + location.search : hash);
  if (target.tabIndex >= 0 || target.hasAttribute('tabindex')) target.focus({ preventScroll: true });
  return true;
}

function markCurrent() {
  document.querySelectorAll<HTMLAnchorElement>('[data-nav-link]').forEach((a) => {
    const url = new URL(a.href);
    const current = !url.hash && samePath(url.pathname, location.pathname);
    if (current) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

export function initNav(): void {
  if (root.dataset.navReady) return;
  root.dataset.navReady = 'true';

  // Capture phase, so this runs before Astro's router sees the click.
  document.addEventListener(
    'click',
    (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.<HTMLAnchorElement>('a[href]');
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.hash && samePath(url.pathname, location.pathname) && goTo(url.hash)) e.preventDefault();
    },
    true,
  );

  document.addEventListener('astro:page-load', markCurrent);
}
