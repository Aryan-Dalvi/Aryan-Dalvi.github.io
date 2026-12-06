/**
 * Navigation behaviour:
 * - The diagonal full-screen menu: the whole page slides down and to the right while the menu
 *   sweeps in from the top left (the motion itself is CSS; this toggles it and handles focus).
 * - Same-page links (#work, #contact...) scroll smoothly instead of jumping.
 * - Links in the menu that go to another page keep the menu up while the new page loads, then
 *   slide the new page in from underneath it.
 */
import type { TransitionBeforeSwapEvent } from 'astro:transitions/client';

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;

const isOpen = () => root.classList.contains('menu-open');
const page = () => document.querySelector<HTMLElement>('[data-page]');
const menu = () => document.querySelector<HTMLElement>('[data-menu]');
const toggle = () => document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
const samePath = (a: string, b: string) => a.replace(/\/+$/, '') === b.replace(/\/+$/, '');

/** Top of an element in the document, ignoring any transform (the page may be mid-slide). */
function docTop(el: HTMLElement): number {
  let y = 0;
  for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
  return y;
}

function setOpen(open: boolean, { restoreFocus = true } = {}) {
  const m = menu();
  const p = page();
  const t = toggle();
  if (!m || open === isOpen()) return;
  root.classList.toggle('menu-open', open);
  m.inert = !open;
  if (p) p.inert = open;
  if (t) {
    t.setAttribute('aria-expanded', String(open));
    const label = t.querySelector('[data-menu-label]');
    if (label) label.textContent = open ? 'Close' : 'Menu';
    t.dataset.cursor = open ? 'Close menu' : 'Open menu';
    document.dispatchEvent(new Event('cursor:refresh'));
  }
  if (open) {
    requestAnimationFrame(() => m.querySelector<HTMLElement>('a[href]')?.focus({ preventScroll: true }));
  } else if (restoreFocus) {
    t?.focus({ preventScroll: true });
  }
}

/** Scroll to an in-page target: instantly if the menu is covering the page, smoothly otherwise. */
function goTo(hash: string, instant: boolean) {
  const id = decodeURIComponent(hash.slice(1));
  const target = id === 'top' ? document.body : document.getElementById(id);
  if (!target) return false;
  const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
  const top = id === 'top' ? 0 : Math.max(0, docTop(target) - margin);
  window.scrollTo({ top, behavior: instant || REDUCED.matches ? 'instant' : 'smooth' });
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

  // Capture phase, so these run before Astro's router sees the click.
  document.addEventListener(
    'click',
    (e) => {
      const el = e.target as Element | null;
      if (!el?.closest) return;

      if (el.closest('[data-menu-toggle]')) {
        e.preventDefault();
        setOpen(!isOpen());
        return;
      }

      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = el.closest<HTMLAnchorElement>('a[href]');
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;

      if (url.hash && samePath(url.pathname, location.pathname)) {
        const fromMenu = isOpen();
        if (goTo(url.hash, fromMenu)) {
          e.preventDefault();
          if (fromMenu) setOpen(false, { restoreFocus: false });
        }
      }
      // Any other internal link goes through Astro's router. If the menu is open it stays up
      // until the new page is in place (see astro:before-swap below).
    },
    true,
  );

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen()) setOpen(false);
  });

  document.addEventListener('astro:before-swap', (e) => {
    const ev = e as TransitionBeforeSwapEvent;
    if (!isOpen()) return;
    // The menu covers the whole screen, so skip the cross-fade and keep the new page tucked away.
    ev.newDocument.documentElement.classList.add('menu-open');
    const vt = ev.viewTransition;
    vt?.ready?.catch(() => {});
    vt?.skipTransition?.();
  });

  document.addEventListener('astro:after-swap', () => {
    const p = page();
    if (isOpen()) {
      if (p) p.inert = true;
      // Let the new page render in its tucked-away spot, then slide it home.
      requestAnimationFrame(() => requestAnimationFrame(() => setOpen(false, { restoreFocus: false })));
    }
  });

  document.addEventListener('astro:page-load', markCurrent);
}
