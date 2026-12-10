/**
 * The heat map carried on down the page (his ask, Dec 10): past the intro the cursor keeps a heat bubble,
 * the same one it makes over the fog on the intro (orange core, then yellow, cyan and blue rings, with the
 * same short trail), but faint, and only on the page's ground. It never touches words, clips or photos.
 *
 * - Behind everything: one canvas fixed to the screen at z-index -1, and the grounds of the sections
 *   (global.css, "The page's grounds") are drawn one layer further down, so the bubble shows on the page
 *   colour and every word, frame, photo and button is painted over it, untouched.
 * - Bright to dull: just under the intro it is nearly as strong as on the intro, and it dims over
 *   LEAVE of a screen as the cursor goes down, then stays dull the rest of the way (project pages,
 *   which have no intro, are dull throughout). The intro covers the canvas, so there the intro's own heat
 *   map (heat-intro.ts) is all you see; under the intro's bottom edge the bubble fades in over EDGE of a
 *   screen, so it never shows a hard line at the seam.
 *
 * Cheap: the canvas is a quarter of the screen's resolution (the browser scales it up smoothly; the
 * bubble is soft anyway), only the patch the bubble covers is redrawn, and the loop sleeps when nothing
 * moves. Mouse and trackpad only, like the intro.
 */
import { table, FLOOR, RADIUS, FINE } from './heat-palette';

const CELL = 4; // CSS px per canvas pixel
const TAU = 0.2; // s, the trail's fade (as on the intro)
const EPS = 0.004;
const FIELD = 235; // as hot as the fog on the intro, so the bubble is the one he sees there
const COOL = 0.6; // the intro's SCENE_COOL: the core cools to orange, the rim stays blue

/** How strong the bubble is just under the intro, and the rest of the way down (0-1, per theme). */
const NEAR = { dark: 0.8, light: 0.6 };
const FAR = { dark: 0.38, light: 0.24 };
/** How far below the intro the cursor goes before the bubble is fully dull, in screen heights. */
const LEAVE = 0.6;
/** How far under the intro's bottom edge the bubble fades in, in screen heights. */
const EDGE = 0.14;

type Box = [number, number, number, number];

const smooth = (t: number) => {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return x * x * (3 - 2 * x);
};

export function initHeatTrail(): void {
  if (!FINE.matches) return;
  const canvas = document.createElement('canvas');
  canvas.className = 'heat-trail';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  document.body.prepend(canvas);
  const LUT = table();
  const intro = document.querySelector<HTMLElement>('[data-heat-intro]');
  const root = document.documentElement;

  const s = {
    w: 0, // screen, CSS px
    h: 0,
    gw: 0, // canvas, cells
    gh: 0,
    scale: 1,
    mask: new Float32Array(0),
    out: null as ImageData | null,
    act: null as Box | null, // cells still warm
    box: null as Box | null, // cells painted last frame
    px: 0,
    py: 0,
    tx: 0,
    ty: 0,
    inside: false,
    still: 0,
    raf: 0,
    introBottom: -Infinity, // the intro's bottom edge on screen; -Infinity where there is none
  };

  const size = () => {
    s.w = window.innerWidth;
    s.h = window.innerHeight;
    s.gw = Math.max(1, Math.ceil(s.w / CELL));
    s.gh = Math.max(1, Math.ceil(s.h / CELL));
    canvas.width = s.gw;
    canvas.height = s.gh;
    s.scale = Math.min(s.w, s.h * 1.6) / 1440;
    s.mask = new Float32Array(s.gw * s.gh);
    s.out = ctx.createImageData(s.gw, s.gh);
    s.act = null;
    s.box = null;
  };

  /* a soft disc along the cursor's path, kept at the highest value each cell has seen (as on the intro) */
  const stamp = (x0: number, y0: number, x1: number, y1: number) => {
    const { gw, gh, mask } = s;
    const kx = gw / s.w;
    const ky = gh / s.h;
    const rc = RADIUS * s.scale * kx;
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (RADIUS * s.scale * 0.2)));
    for (let q = 0; q <= n; q++) {
      const cx = (x0 + ((x1 - x0) * q) / n) * kx;
      const cy = (y0 + ((y1 - y0) * q) / n) * ky;
      const gx0 = Math.max(0, Math.floor(cx - rc));
      const gx1 = Math.min(gw - 1, Math.ceil(cx + rc));
      const gy0 = Math.max(0, Math.floor(cy - rc));
      const gy1 = Math.min(gh - 1, Math.ceil(cy + rc));
      if (gx0 > gx1 || gy0 > gy1) continue;
      for (let gy = gy0; gy <= gy1; gy++)
        for (let gx = gx0; gx <= gx1; gx++) {
          const d = ((gx + 0.5 - cx) ** 2 + (gy + 0.5 - cy) ** 2) / (rc * rc);
          if (d >= 1) continue;
          const t = 1 - d;
          const v = t * t * (3 - 2 * t);
          const i = gy * gw + gx;
          if (v > mask[i]) mask[i] = v;
        }
      const a = s.act;
      s.act = a
        ? [Math.min(a[0], gx0), Math.min(a[1], gy0), Math.max(a[2], gx1 + 1), Math.max(a[3], gy1 + 1)]
        : [gx0, gy0, gx1 + 1, gy1 + 1];
    }
  };

  /* fade the trail, and shrink the warm box to what is still warm */
  const fade = (dt: number) => {
    const a = s.act;
    if (!a) return;
    const { gw, mask } = s;
    const k = Math.exp(-dt / TAU);
    let nb: Box | null = null;
    for (let gy = a[1]; gy < a[3]; gy++)
      for (let gx = a[0], i = gy * gw + a[0]; gx < a[2]; gx++, i++) {
        let v = mask[i];
        if (!v) continue;
        v *= k;
        if (v < EPS) v = 0;
        mask[i] = v;
        if (v) {
          if (!nb) nb = [gx, gy, gx + 1, gy + 1];
          else {
            if (gx < nb[0]) nb[0] = gx;
            if (gy < nb[1]) nb[1] = gy;
            if (gx >= nb[2]) nb[2] = gx + 1;
            if (gy >= nb[3]) nb[3] = gy + 1;
          }
        }
      }
    s.act = nb;
  };

  const paint = () => {
    const { gw, gh, mask, out, h } = s;
    if (!out) return;
    const a = s.act;
    const p = s.box;
    if (!a && !p) return;
    const x0 = Math.min(a ? a[0] : gw, p ? p[0] : gw);
    const y0 = Math.min(a ? a[1] : gh, p ? p[1] : gh);
    const x1 = Math.max(a ? a[2] : 0, p ? p[2] : 0);
    const y1 = Math.max(a ? a[3] : 0, p ? p[3] : 0);
    const light = root.dataset.theme === 'light';
    const near = light ? NEAR.light : NEAR.dark;
    const far = light ? FAR.light : FAR.dark;
    // how far the cursor has come down from the intro sets how strong the whole bubble is
    const level = near + (far - near) * smooth((s.py - s.introBottom) / (LEAVE * h));
    const d = out.data;
    const cellH = h / gh;
    for (let gy = y0; gy < y1; gy++) {
      // nothing over the intro (it covers the canvas anyway), fading in under its bottom edge
      const edge = smooth(((gy + 0.5) * cellH - s.introBottom) / (EDGE * h));
      for (let gx = x0, j = gy * gw + x0; gx < x1; gx++, j++) {
        const i = j * 4;
        const m = mask[j];
        if (m <= EPS || edge <= 0) {
          d[i + 3] = 0;
          continue;
        }
        const k = Math.min(1, m * 1.05) ** 1.6;
        const v = (FLOOR + (FIELD - FLOOR) * (1 - COOL * k)) | 0;
        d[i] = LUT[v * 4];
        d[i + 1] = LUT[v * 4 + 1];
        d[i + 2] = LUT[v * 4 + 2];
        d[i + 3] = LUT[v * 4 + 3] * m * level * edge;
      }
    }
    ctx.putImageData(out, 0, 0, x0, y0, x1 - x0, y1 - y0);
    s.box = a;
  };

  const run = () => {
    if (s.raf) return;
    let prev = performance.now();
    const step = (t: number) => {
      const dt = Math.min(0.05, (t - prev) / 1000);
      prev = t;
      const k = 1 - Math.pow(0.002, dt); // the block's follow, as on the intro
      const ox = s.px;
      const oy = s.py;
      s.px += (s.tx - s.px) * k;
      s.py += (s.ty - s.py) * k;
      fade(dt);
      if (s.inside) stamp(ox, oy, s.px, s.py);
      const moving = Math.abs(s.tx - s.px) > 0.5 || Math.abs(s.ty - s.py) > 0.5;
      s.still = moving ? 0 : s.still + dt;
      paint();
      // sleep once the trail has died away, or has settled into a still bubble under a resting cursor
      const done = !s.act || (s.inside && s.still > TAU * 8);
      s.raf = done ? 0 : requestAnimationFrame(step);
    };
    s.raf = requestAnimationFrame(step);
  };

  let cx = -1e9;
  let cy = -1e9;
  const aim = () => {
    s.introBottom = intro ? intro.getBoundingClientRect().bottom : -Infinity;
    const inside = cx >= 0 && cx <= s.w && cy >= 0 && cy <= s.h;
    if (inside && !s.inside) {
      s.px = cx;
      s.py = cy;
    }
    if (inside) {
      s.tx = cx;
      s.ty = cy;
    }
    s.inside = inside;
    s.still = 0;
    run();
  };

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      cx = e.clientX;
      cy = e.clientY;
      aim();
    },
    { passive: true },
  );
  root.addEventListener('pointerleave', () => {
    cx = cy = -1e9;
    aim();
  });
  // the page scrolls under a still cursor (Lenis included): the intro's edge moves, so the strength does
  window.addEventListener('scroll', aim, { passive: true });
  // the light/dark switch changes the strength
  new MutationObserver(aim).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  window.addEventListener('resize', () => {
    size();
    aim();
  });

  size();
}
