/**
 * The home page's work section. While it is pinned, scrolling steps through the projects one by
 * one; hovering or focusing any title previews that project at once, so nothing is ever more than
 * one click away. The stage shows the active cover through the blob tracker.
 */
import { createTracker } from './tracker';

const DESKTOP = window.matchMedia('(min-width: 901px)');
const pad = (n: number) => String(n).padStart(2, '0');

/** The project page we just came back from, so its cover can morph back into the stage. */
let returningFrom: string | null = null;

document.addEventListener('astro:before-preparation', (e) => {
  const m = (e as Event & { from: URL }).from.pathname.match(/\/projects\/([^/]+)\/?$/);
  returningFrom = m ? m[1] : null;
});

/** Before the new page is captured for the transition, give the matching cover its name. */
document.addEventListener('astro:after-swap', () => {
  if (!returningFrom || !DESKTOP.matches) return;
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-work-link]'));
  const i = links.findIndex((a) => a.dataset.id === returningFrom);
  if (i < 0) return;
  document.querySelectorAll<HTMLImageElement>('[data-work-cover]').forEach((img) => {
    const on = Number(img.dataset.workCover) === i;
    img.classList.toggle('is-active', on);
    img.style.viewTransitionName = on ? `cover-${returningFrom}` : '';
  });
  links.forEach((a, k) => a.parentElement?.classList.toggle('is-active', k === i));
});

export function initWork(): (() => void) | undefined {
  const found = document.querySelector<HTMLElement>('[data-work]');
  if (!found) return;
  const section: HTMLElement = found;
  const links = Array.from(section.querySelectorAll<HTMLAnchorElement>('[data-work-link]'));
  const rows = links.map((a) => a.parentElement as HTMLElement);
  const covers = new Map<number, HTMLImageElement>();
  section.querySelectorAll<HTMLImageElement>('[data-work-cover]').forEach((img) => {
    covers.set(Number(img.dataset.workCover), img);
  });
  const stage = section.querySelector<HTMLAnchorElement>('[data-work-stage]')!;
  const canvas = stage.querySelector('canvas')!;
  const count = section.querySelector<HTMLElement>('[data-work-count]')!;
  const tagline = section.querySelector<HTMLElement>('[data-work-tagline]')!;
  const metric = section.querySelector<HTMLElement>('[data-work-metric]')!;
  const progress = section.querySelector<HTMLElement>('[data-work-progress]')!;
  const list = section.querySelector<HTMLElement>('.work__list')!;
  const n = links.length;
  const tracker = createTracker(stage, canvas);

  let active = -1;
  let fromScroll = 0;
  let preview: number | null = null;

  function setActive(i: number) {
    if (i === active || i < 0 || i >= n) return;
    active = i;
    const a = links[i];
    rows.forEach((r, k) => r.classList.toggle('is-active', k === i));
    covers.forEach((img, k) => {
      img.classList.toggle('is-active', k === i);
      img.style.viewTransitionName = k === i ? `cover-${links[k].dataset.id}` : '';
    });
    stage.href = a.href;
    count.textContent = `${pad(i + 1)} / ${pad(n)}`;
    tagline.textContent = a.dataset.tagline ?? '';
    metric.textContent = a.dataset.metric ?? '';
    const img = covers.get(i);
    if (img && DESKTOP.matches) tracker.show(img, a.dataset.title ?? '');
  }

  function indexFromScroll(): number {
    const total = section.offsetHeight - window.innerHeight;
    const top = section.getBoundingClientRect().top;
    const p = total > 0 ? Math.min(1, Math.max(0, -top / total)) : 0;
    progress.style.transform = `scaleY(${p})`;
    return Math.min(n - 1, Math.floor(p * n));
  }

  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      ticking = false;
      if (!DESKTOP.matches) return;
      const i = indexFromScroll();
      if (i !== fromScroll) {
        fromScroll = i;
        if (preview === null) setActive(i);
      }
    });
  };

  const onEnter = (e: Event) => {
    const i = links.indexOf(e.currentTarget as HTMLAnchorElement);
    if (i < 0) return;
    preview = i;
    setActive(i);
  };
  const onListLeave = () => {
    preview = null;
    setActive(fromScroll);
  };
  const onFocusOut = (e: FocusEvent) => {
    if (!list.contains(e.relatedTarget as Node | null)) onListLeave();
  };

  links.forEach((a) => {
    a.addEventListener('pointerenter', onEnter);
    a.addEventListener('focus', onEnter);
  });
  list.addEventListener('pointerleave', onListLeave);
  list.addEventListener('focusout', onFocusOut);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);

  // Start on the project we came back from (its cover just morphed into the stage),
  // otherwise on whichever project the scroll position points at.
  fromScroll = indexFromScroll();
  const back = returningFrom ? links.findIndex((a) => a.dataset.id === returningFrom) : -1;
  returningFrom = null;
  setActive(back >= 0 ? back : fromScroll);

  return () => {
    tracker.destroy();
    links.forEach((a) => {
      a.removeEventListener('pointerenter', onEnter);
      a.removeEventListener('focus', onEnter);
    });
    list.removeEventListener('pointerleave', onListLeave);
    list.removeEventListener('focusout', onFocusOut);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
  };
}
