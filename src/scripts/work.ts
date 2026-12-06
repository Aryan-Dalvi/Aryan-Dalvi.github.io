/**
 * The home page's work section. While it is pinned, the scroll moves a reel of covers smoothly
 * from one project to the next, and when the scroll comes to rest the reel settles on the nearest
 * cover. Hovering or focusing any title glides straight to that project, so nothing is more than
 * one click away. Pointing at a cover brings up the blob tracking for it.
 */
import { createTracker, type Target } from './tracker';

const DESKTOP = window.matchMedia('(min-width: 901px)');
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');
const pad = (n: number) => String(n).padStart(2, '0');
const SETTLE_MS = 160; // how long the scroll must rest before the reel settles on a cover
const GLIDE_MS = 120; // smoothing time constant for the reel

/** The project page we just came back from, so its cover can morph back into the stage. */
let returningFrom: string | null = null;

document.addEventListener('astro:before-preparation', (e) => {
  const m = (e as Event & { from: URL }).from.pathname.match(/\/projects\/([^/]+)\/?$/);
  returningFrom = m ? m[1] : null;
});

/** Before the new page is captured for the transition, put the matching cover in place and name it. */
document.addEventListener('astro:after-swap', () => {
  if (!returningFrom || !DESKTOP.matches) return;
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-work-link]'));
  const i = links.findIndex((a) => a.dataset.id === returningFrom);
  const stage = document.querySelector<HTMLElement>('[data-work-stage]');
  const reel = document.querySelector<HTMLElement>('[data-work-reel]');
  if (i < 0 || !stage || !reel) return;
  const gap = parseFloat(getComputedStyle(stage).getPropertyValue('--gap')) || 0;
  reel.style.transform = `translate3d(0, ${-i * (stage.clientHeight + gap)}px, 0)`;
  document.querySelectorAll<HTMLImageElement>('[data-work-cover]').forEach((img) => {
    img.style.viewTransitionName = Number(img.dataset.workCover) === i ? `cover-${returningFrom}` : '';
  });
  links.forEach((a, k) => a.parentElement?.classList.toggle('is-active', k === i));
});

export function initWork(): (() => void) | undefined {
  const found = document.querySelector<HTMLElement>('[data-work]');
  if (!found) return;
  const section: HTMLElement = found;
  const links = Array.from(section.querySelectorAll<HTMLAnchorElement>('[data-work-link]'));
  const rows = links.map((a) => a.parentElement as HTMLElement);
  const stage = section.querySelector<HTMLElement>('[data-work-stage]')!;
  const reel = section.querySelector<HTMLElement>('[data-work-reel]')!;
  const slides = Array.from(section.querySelectorAll<HTMLAnchorElement>('[data-work-slide]'));
  const covers = slides.map((s) => s.querySelector('img'));
  const canvas = stage.querySelector('canvas')!;
  const count = section.querySelector<HTMLElement>('[data-work-count]')!;
  const tagline = section.querySelector<HTMLElement>('[data-work-tagline]')!;
  const metric = section.querySelector<HTMLElement>('[data-work-metric]')!;
  const progress = section.querySelector<HTMLElement>('[data-work-progress]')!;
  const n = links.length;

  let pos = 0; // where the reel is, in covers (0 = first), as a fraction while moving
  let fromScroll = 0; // where the scroll says it should be
  let resting = true;
  let preview: number | null = null; // a title being hovered or focused
  let active = -1;
  let raf = 0;
  let last = 0;
  let restTimer = 0;

  const step = () => stage.clientHeight + (parseFloat(getComputedStyle(stage).getPropertyValue('--gap')) || 0);

  const targets: Target[] = slides.map((_, k) => ({
    key: String(k),
    img: covers[k] as HTMLImageElement,
    label: links[k].dataset.title ?? '',
    meta: links[k].dataset.meta ?? '',
    rect: () => ({ x: 0, y: (k - pos) * step(), w: stage.clientWidth, h: stage.clientHeight }),
  }));
  const tracker = createTracker(stage, canvas, (x, y) => {
    const k = Math.floor(y / step() + pos);
    const t = targets[k];
    if (!t || !t.img) return null;
    const r = t.rect();
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h ? t : null;
  });

  function setActive(i: number) {
    if (i === active) return;
    active = i;
    const a = links[i];
    rows.forEach((r, k) => r.classList.toggle('is-active', k === i));
    slides.forEach((s, k) => s.classList.toggle('is-active', k === i));
    covers.forEach((img, k) => {
      if (img) img.style.viewTransitionName = k === i ? `cover-${links[k].dataset.id}` : '';
    });
    count.textContent = `${pad(i + 1)} / ${pad(n)}`;
    tagline.textContent = a.dataset.tagline ?? '';
    metric.textContent = a.dataset.metric ?? '';
  }

  const goal = () => (preview !== null ? preview : resting ? Math.round(fromScroll) : fromScroll);

  function paint() {
    reel.style.transform = `translate3d(0, ${(-pos * step()).toFixed(2)}px, 0)`;
    setActive(Math.min(n - 1, Math.max(0, Math.round(pos))));
    tracker.poke();
  }

  function frame(now: number) {
    raf = 0;
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;
    const g = goal();
    pos += (g - pos) * (REDUCED.matches ? 1 : 1 - Math.exp(-dt / GLIDE_MS));
    if (Math.abs(g - pos) < 0.0015) pos = g;
    paint();
    if (pos !== g) raf = requestAnimationFrame(frame);
    else last = 0;
  }
  const run = () => {
    if (!raf && DESKTOP.matches) raf = requestAnimationFrame(frame);
  };

  function readScroll() {
    const total = section.offsetHeight - window.innerHeight;
    const top = section.getBoundingClientRect().top;
    const p = total > 0 ? Math.min(1, Math.max(0, -top / total)) : 0;
    progress.style.transform = `scaleY(${p})`;
    fromScroll = p * (n - 1);
  }

  const onScroll = () => {
    if (!DESKTOP.matches) return;
    readScroll();
    // Ignore the scroll the browser restores when coming back to the page.
    if (performance.now() > settledAt) preview = null;
    resting = false;
    clearTimeout(restTimer);
    restTimer = window.setTimeout(() => {
      resting = true;
      run();
    }, SETTLE_MS);
    run();
  };

  // A short hover intent, so sweeping the pointer across the list on the way to the stage
  // does not flick through every project it passes.
  let intent = 0;
  const onEnter = (e: Event) => {
    const i = links.indexOf(e.currentTarget as HTMLAnchorElement);
    if (i < 0) return;
    clearTimeout(intent);
    const go = () => {
      preview = i;
      run();
    };
    if (e.type === 'focus') go();
    else intent = window.setTimeout(go, 90);
  };
  const onRowLeave = () => clearTimeout(intent);
  // The previewed project stays up after the pointer leaves the list, so it can be looked at
  // on the stage; the next scroll hands control back to the scroll position.
  const onResize = () => {
    readScroll();
    paint();
  };

  links.forEach((a) => {
    a.addEventListener('pointerenter', onEnter);
    a.addEventListener('focus', onEnter);
    a.addEventListener('pointerleave', onRowLeave);
  });
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize);

  // Start where the scroll is, or on the project we just came back from, without gliding there.
  readScroll();
  const back = returningFrom ? links.findIndex((a) => a.dataset.id === returningFrom) : -1;
  returningFrom = null;
  pos = back >= 0 ? back : Math.round(fromScroll);
  if (back >= 0) preview = back; // keep showing the project we came back from until the next scroll
  const settledAt = performance.now() + 500;
  if (DESKTOP.matches) paint();
  else setActive(0);

  return () => {
    cancelAnimationFrame(raf);
    clearTimeout(restTimer);
    tracker.destroy();
    links.forEach((a) => {
      a.removeEventListener('pointerenter', onEnter);
      a.removeEventListener('focus', onEnter);
      a.removeEventListener('pointerleave', onRowLeave);
    });
    clearTimeout(intent);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onResize);
  };
}
