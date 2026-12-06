/**
 * The "Read more" box (after skshi.xyz): a yellow label that trails the pointer over anything
 * clickable. It lags slightly behind the pointer, leans into fast movement, and pops in with a
 * little overshoot. Mouse and trackpad only; the system cursor stays visible.
 */

const FINE = window.matchMedia('(hover: hover) and (pointer: fine)');
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');
const CLICKABLE = '[data-cursor], a[href], button:not([disabled]), summary, label[for]';

const FOLLOW = 0.5; // share of the remaining distance covered each 60 Hz frame
const MAX_SKEW = 16; // degrees
const OFFSET = 16; // px from the pointer to the box's top-left corner
const EDGE = 8; // px kept clear of the window edge
const STIFFNESS = 0.22; // scale spring; peaks near 1.2 before settling at 1
const DAMPING = 0.68;

function labelFor(el: Element): string | null {
  const explicit = el.getAttribute('data-cursor');
  if (explicit === 'off') return null;
  if (explicit) return explicit;
  if (el instanceof HTMLAnchorElement) {
    const href = el.getAttribute('href') ?? '';
    if (href.startsWith('mailto:')) return 'Write to me';
    if (el.hasAttribute('download') || /\.pdf($|\?)/i.test(href)) return 'Open PDF';
    if (el.origin !== location.origin) return 'Open ↗';
    return 'Read more';
  }
  return 'Click';
}

export function initCursor(): void {
  const found = document.querySelector<HTMLElement>('[data-cursor-box]');
  if (!found || found.dataset.ready || !FINE.matches) return;
  const box: HTMLElement = found;
  box.dataset.ready = 'true';
  const text = box.querySelector<HTMLElement>('[data-cursor-label]')!;

  let tx = -200, ty = -200; // pointer
  let x = -200, y = -200; // box
  let s = 0, vs = 0, target = 0; // scale spring
  let ox = OFFSET, oy = OFFSET; // where the box sits relative to the pointer
  let current: Element | null = null;
  let raf = 0;
  let last = 0;

  const kick = () => {
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  };

  const show = (el: Element) => {
    const label = labelFor(el);
    current = el;
    if (!label) {
      target = 0;
    } else {
      if (text.textContent !== label) text.textContent = label;
      target = 1;
    }
    kick();
  };

  const hide = () => {
    current = null;
    target = 0;
    kick();
  };

  function tick(now: number) {
    const frames = Math.min(4, (now - last) / 16.667);
    last = now;
    const still = REDUCED.matches;
    const k = still ? 1 : 1 - Math.pow(1 - FOLLOW, frames);
    x += (tx - x) * k;
    y += (ty - y) * k;

    if (still) {
      s = target;
      vs = 0;
    } else {
      for (let i = 0; i < Math.max(1, Math.round(frames)); i++) {
        vs += (target - s) * STIFFNESS;
        vs *= DAMPING;
        s += vs;
      }
    }

    // Near the right or bottom edge, the box swings to the other side of the pointer so it is never cut off.
    const gx = tx + OFFSET + box.offsetWidth > innerWidth - EDGE ? -OFFSET - box.offsetWidth : OFFSET;
    const gy = ty + OFFSET + box.offsetHeight > innerHeight - EDGE ? -OFFSET - box.offsetHeight : OFFSET;
    ox += (gx - ox) * k;
    oy += (gy - oy) * k;

    const skew = still ? 0 : Math.max(-MAX_SKEW, Math.min(MAX_SKEW, (tx - x) * 0.4));
    const scale = Math.max(0, s);
    box.style.transform = `translate3d(${x + ox}px, ${y + oy}px, 0) skewX(${-skew}deg) scale(${scale})`;

    const settled =
      Math.abs(tx - x) < 0.1 &&
      Math.abs(ty - y) < 0.1 &&
      Math.abs(gx - ox) < 0.1 &&
      Math.abs(gy - oy) < 0.1 &&
      Math.abs(target - s) < 0.001 &&
      Math.abs(vs) < 0.001;
    raf = settled ? 0 : requestAnimationFrame(tick);
  }

  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      tx = e.clientX;
      ty = e.clientY;
      if (s < 0.01 && target === 0) {
        // Hidden: jump straight to the pointer so the box never flies in from afar.
        x = tx;
        y = ty;
      }
      kick();
    },
    { passive: true },
  );

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = (e.target as Element | null)?.closest?.(CLICKABLE) ?? null;
    if (el === current) return;
    if (el) show(el);
    else hide();
  });

  // Labels can change while hovered (Menu becomes Close, Sound off becomes on).
  document.addEventListener('cursor:refresh', () => {
    if (current?.isConnected) show(current);
  });

  document.documentElement.addEventListener('pointerleave', hide);
  window.addEventListener('blur', hide);
  document.addEventListener('astro:after-swap', hide);
}
