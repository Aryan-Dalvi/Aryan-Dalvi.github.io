/*!
 * Heat map on the intro name. Ported from Bencho's "Heat map" block (heat-word):
 * https://bencho.dev/blocks/heat-word · https://github.com/cabralorenzo/bencho/tree/main/blocks/heat-word
 *
 * @license MIT
 * Copyright (c) 2026 Lorenzo Cabra
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

/**
 * How it works (the block's own method, kept as is):
 * the name is drawn once, blurred, into a grey "field": bright in the thick of a stroke, fading at
 * its edge. The cursor COOLS that field with a soft round (a multiply, darkest under the pointer),
 * and every pixel's brightness is looked up in a 256-colour heat palette, so the stroke cores open
 * into rings of navy, blue, cyan, yellow, red and a pink rim, and strokes that nearly touch fuse.
 * The heat map only shows in a soft disc around the cursor; elsewhere the name is itself.
 *
 * What changed from the block, to fit the intro:
 * - The word is the page's own <h1> (Alte Haas Bold, uppercase), every letter drawn where the browser
 *   laid it out, at the h1's size. The block's sizes (blur, cursor rounds) are scaled from its
 *   300 x 170 card to this word's size, so it looks the same, only bigger.
 * - At rest the name is the crisp white h1 as before, not the block's soft grey, so the intro looks
 *   exactly as it did until the pointer comes. The <h1> text stays in the page (for screen readers,
 *   search and copying); it is only made transparent once the canvas has drawn it.
 * - No press-for-the-next-shape: the name stays the name.
 * - Only the patch round the cursor is recomputed each frame, and the loop sleeps when nothing moves.
 * - Mouse and trackpad only (there is no hover on touch screens): elsewhere the h1 is left untouched.
 */

/* The block's defaults on bencho.dev: Heat 60, Area 50, Soft 40, Neon. */
const HEAT = 60;
const AREA = 50;
const SOFT = 40;
const PALETTE = 'Neon';

/* The block's word ("BEND", Inter Bold) fits 88% of its 300px card: about 94px type. Everything the
   block measures in card pixels is scaled by (our font size / 94). */
const BLOCK_FONT = 94;

/* The name at rest: the page's paper white (--paper). */
const REST: [number, number, number] = [251, 251, 249];

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

type Stops = [number, [number, number, number]][];
const PALETTES: Record<string, Stops> = {
  Neon: [
    [0.0, [255, 150, 225]],
    [0.1, [255, 90, 190]],
    [0.2, [255, 50, 60]],
    [0.32, [255, 150, 40]],
    [0.42, [255, 228, 100]],
    [0.54, [120, 215, 255]],
    [0.68, [40, 120, 245]],
    [0.84, [12, 44, 150]],
    [1.0, [6, 18, 80]],
  ],
  Fire: [
    [0.0, [255, 238, 180]],
    [0.16, [255, 200, 80]],
    [0.34, [255, 130, 30]],
    [0.52, [228, 58, 28]],
    [0.72, [150, 18, 44]],
    [0.88, [74, 6, 42]],
    [1.0, [30, 2, 24]],
  ],
  Sea: [
    [0.0, [210, 255, 225]],
    [0.16, [110, 245, 175]],
    [0.34, [40, 215, 200]],
    [0.52, [40, 150, 235]],
    [0.72, [80, 70, 205]],
    [0.88, [60, 20, 130]],
    [1.0, [24, 8, 60]],
  ],
  Pop: [
    [0.0, [255, 225, 240]],
    [0.16, [255, 160, 210]],
    [0.34, [245, 110, 190]],
    [0.52, [180, 110, 255]],
    [0.72, [100, 150, 255]],
    [0.88, [40, 70, 190]],
    [1.0, [20, 24, 100]],
  ],
};
const FLOOR = 34;

/* rim (0) to core (1); below the floor nothing, so the photo shows through */
function table(stops: Stops): Uint8ClampedArray {
  const t = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    if (i < FLOOR) continue;
    const u = (i - FLOOR) / (255 - FLOOR);
    let k = 0;
    while (k < stops.length - 2 && u > stops[k + 1][0]) k++;
    const [u0, c0] = stops[k];
    const [u1, c1] = stops[k + 1];
    const f = clamp((u - u0) / (u1 - u0), 0, 1);
    for (let c = 0; c < 3; c++) t[i * 4 + c] = c0[c] + (c1[c] - c0[c]) * f;
    /* the rim fades in, so the pink is a glow at the edge rather than a hard line */
    t[i * 4 + 3] = 255 * clamp((i - FLOOR) / 26, 0, 1);
  }
  return t;
}

const FINE = window.matchMedia('(hover: hover) and (pointer: fine)');

export function initHeatName(): void {
  const h1 = document.querySelector<HTMLElement>('[data-heat-name]');
  if (!h1 || !FINE.matches) return;
  const text = h1.firstChild;
  if (!text || text.nodeType !== Node.TEXT_NODE) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'heat-name';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  h1.appendChild(canvas);

  const LUT = table(PALETTES[PALETTE] ?? PALETTES.Neon);

  const s = {
    ratio: 1,
    unit: 1, // our font size / the block's, in CSS px
    pad: 0, // CSS px of canvas round the h1 box, for the glow
    w: 0, // canvas size in device px
    h: 0,
    field: new Uint8Array(0) as Uint8Array, // the blurred name, one byte per pixel
    crisp: new Uint8Array(0) as Uint8Array, // the sharp name's coverage, one byte per pixel
    out: null as ImageData | null,
    // pointer, in canvas device px: eased (px, py) toward the target (tx, ty)
    px: 0,
    py: 0,
    tx: 0,
    ty: 0,
    power: 0,
    want: 0,
    raf: 0,
    box: null as null | [number, number, number, number], // last frame's patch, to clear
    cx: -1e9, // last pointer, in client px
    cy: -1e9,
    ready: false,
  };

  /* The block's Area as a multiplier on every radius the hand has: 0.5 at 0, 1 at 50, 1.5 at 100. */
  const spread = 0.5 + AREA / 100;

  const build = () => {
    const style = getComputedStyle(h1);
    const size = parseFloat(style.fontSize);
    const r = Math.min(2, window.devicePixelRatio || 1);
    s.ratio = r;
    s.unit = size / BLOCK_FONT;
    s.pad = Math.ceil(size * 0.6);
    const box = h1.getBoundingClientRect();
    const cssW = box.width + s.pad * 2;
    const cssH = box.height + s.pad * 2;
    const w = Math.round(cssW * r);
    const h = Math.round(cssH * r);
    s.w = w;
    s.h = h;
    canvas.width = w;
    canvas.height = h;
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.style.left = `${-s.pad}px`;
    canvas.style.top = `${-s.pad}px`;

    /* every letter where the browser put it: one range per character gives its pen position, so
       kerning and the h1's letter-spacing are kept exactly */
    const font = `${style.fontWeight} ${size * r}px ${style.fontFamily}`;
    const word = text.textContent ?? '';
    const glyphs: { ch: string; x: number; y: number }[] = [];
    const range = document.createRange();
    const g = document.createElement('canvas').getContext('2d')!;
    g.font = font;
    const ascent = g.measureText('H').fontBoundingBoxAscent;
    for (let i = 0; i < word.length; i++) {
      const ch = word[i];
      if (!ch.trim()) continue;
      range.setStart(text, i);
      range.setEnd(text, i + 1);
      const rc = range.getBoundingClientRect();
      glyphs.push({
        ch: style.textTransform === 'uppercase' ? ch.toUpperCase() : ch,
        x: (rc.left - box.left + s.pad) * r,
        y: (rc.top - box.top + s.pad) * r + ascent,
      });
    }

    const draw = (blur: number): Uint8Array => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const x = c.getContext('2d', { willReadFrequently: true })!;
      x.fillStyle = '#000';
      x.fillRect(0, 0, w, h);
      x.font = font;
      x.textBaseline = 'alphabetic';
      x.textAlign = 'left';
      x.fillStyle = '#fff';
      /* the block's trick: the blur is a shadow (ctx.filter is not in every Safari), thrown back
         onto the canvas from a word drawn far off it, so only the blurred shadow lands */
      const off = blur > 0 ? w * 3 : 0;
      if (blur > 0) {
        x.shadowColor = '#fff';
        x.shadowBlur = blur;
        x.shadowOffsetX = off;
      }
      /* twice over (blurred), so the thick of a stroke saturates */
      for (let pass = 0; pass < (blur > 0 ? 2 : 1); pass++)
        for (const gl of glyphs) x.fillText(gl.ch, gl.x - off, gl.y);
      const d = x.getImageData(0, 0, w, h).data;
      const a = new Uint8Array(w * h);
      for (let i = 0, j = 0; j < a.length; i += 4, j++) a[j] = d[i];
      return a;
    };

    s.field = draw((6 + (SOFT / 100) * 16) * s.unit * r);
    s.crisp = draw(0);

    /* the name at rest, drawn once; each frame only the patch round the pointer is redone */
    const out = ctx.createImageData(w, h);
    const d = out.data;
    for (let j = 0, i = 0; j < s.crisp.length; j++, i += 4) {
      d[i] = REST[0];
      d[i + 1] = REST[1];
      d[i + 2] = REST[2];
      d[i + 3] = s.crisp[j];
    }
    s.out = out;
    s.box = null;
    ctx.putImageData(out, 0, 0);
    if (!s.ready) {
      s.ready = true;
      h1.classList.add('is-heat');
    }
    aim();
    paint();
  };

  /* one frame: the patch round the pointer, plus last frame's patch so its heat is wiped */
  const paint = () => {
    const out = s.out;
    if (!out) return;
    const { w, h, ratio, unit, field, crisp } = s;
    const d = out.data;
    const k = unit * ratio * spread;
    // the cooling round and the reveal disc, as in the block, in device px
    const rad = (60 + (HEAT / 100) * 50) * k;
    const R = (95 + (HEAT / 100) * 55) * k;
    const amt = s.power * (0.35 + (HEAT / 100) * 0.55);
    const on = s.power > 0.002 ? s.power : 0;
    const cx = s.px;
    const cy = s.py;

    let box: [number, number, number, number] | null = null;
    if (on) {
      box = [
        Math.max(0, Math.floor(cx - R)),
        Math.max(0, Math.floor(cy - R)),
        Math.min(w, Math.ceil(cx + R)),
        Math.min(h, Math.ceil(cy + R)),
      ];
      if (box[0] >= box[2] || box[1] >= box[3]) box = null;
    }
    const prev = s.box;
    if (!box && !prev) return;
    const x0 = Math.min(box ? box[0] : w, prev ? prev[0] : w);
    const y0 = Math.min(box ? box[1] : h, prev ? prev[1] : h);
    const x1 = Math.max(box ? box[2] : 0, prev ? prev[2] : 0);
    const y1 = Math.max(box ? box[3] : 0, prev ? prev[3] : 0);

    const R2 = R * R;
    const rad2 = rad * rad;
    for (let y = y0; y < y1; y++) {
      const dy2 = (y - cy) * (y - cy);
      for (let x = x0, j = y * w + x0; x < x1; x++, j++) {
        const i = j * 4;
        const ca = crisp[j];
        let m = 0;
        let f = field[j];
        if (on) {
          const dd = (x - cx) * (x - cx) + dy2;
          const q = dd / R2;
          if (q < 1) {
            const t = 1 - q;
            m = on * t * t * (3 - 2 * t);
          }
          /* the cursor cools the field: the block's radial multiply, 1 - amt at the centre,
             1 - 0.6 amt at 45% of the way out, 1 at the edge */
          if (dd < rad2) {
            const u = Math.sqrt(dd) / rad;
            const c = u < 0.45 ? amt * (1 - (u / 0.45) * 0.4) : amt * 0.6 * (1 - (u - 0.45) / 0.55);
            f = (f * (1 - c)) | 0;
          }
        }
        if (m <= 0) {
          d[i] = REST[0];
          d[i + 1] = REST[1];
          d[i + 2] = REST[2];
          d[i + 3] = ca;
          continue;
        }
        /* the heat over the sharp name, blended by how far into the disc this pixel is */
        const v = f * 4;
        const ha = (LUT[v + 3] / 255) * m;
        const ra = (ca / 255) * (1 - m);
        const a = ha + ra * (1 - ha);
        if (a <= 0) {
          d[i + 3] = 0;
          continue;
        }
        const wr = ra * (1 - ha);
        d[i] = (LUT[v] * ha + REST[0] * wr) / a;
        d[i + 1] = (LUT[v + 1] * ha + REST[1] * wr) / a;
        d[i + 2] = (LUT[v + 2] * ha + REST[2] * wr) / a;
        d[i + 3] = a * 255;
      }
    }
    ctx.putImageData(out, 0, 0, x0, y0, x1 - x0, y1 - y0);
    s.box = box;
  };

  /* the loop runs only while something is moving (the block's easing, unchanged) */
  const run = () => {
    if (s.raf || !s.ready) return;
    let prev = performance.now();
    const step = (t: number) => {
      const dt = Math.min(0.05, (t - prev) / 1000);
      prev = t;
      const k = 1 - Math.pow(0.002, dt);
      s.px += (s.tx - s.px) * k;
      s.py += (s.ty - s.py) * k;
      s.power += (s.want - s.power) * (1 - Math.pow(0.01, dt));
      const still =
        Math.abs(s.want - s.power) < 0.004 && Math.abs(s.tx - s.px) < 0.5 && Math.abs(s.ty - s.py) < 0.5;
      if (still && s.want === 0) s.power = 0;
      paint();
      s.raf = still ? 0 : requestAnimationFrame(step);
    };
    s.raf = requestAnimationFrame(step);
  };

  /* where the pointer is over the canvas; the heat comes on while it is over the canvas's box
     (the name plus a margin, like the block's card round its word) */
  const aim = () => {
    if (!s.ready) return;
    const r = canvas.getBoundingClientRect();
    const inside = s.cx >= r.left && s.cx <= r.right && s.cy >= r.top && s.cy <= r.bottom;
    const tx = (s.cx - r.left) * s.ratio;
    const ty = (s.cy - r.top) * s.ratio;
    if (inside && s.want === 0 && s.power < 0.01) {
      // arriving: the heat starts where the pointer is, as the block's pointerenter does
      s.px = tx;
      s.py = ty;
    }
    s.tx = tx;
    s.ty = ty;
    s.want = inside ? 1 : 0;
    run();
  };

  window.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      s.cx = e.clientX;
      s.cy = e.clientY;
      aim();
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => {
    s.cx = s.cy = -1e9;
    aim();
  });
  // the page scrolls under a still pointer (Lenis included): the name moves, the pointer doesn't
  window.addEventListener('scroll', aim, { passive: true });

  let pending = 0;
  const rebuild = () => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(build);
  };
  new ResizeObserver(rebuild).observe(h1);

  /* the face first, or the first frame is drawn in the fallback */
  const style = getComputedStyle(h1);
  document.fonts
    .load(`${style.fontWeight} ${style.fontSize} ${style.fontFamily}`, text.textContent ?? '')
    .catch(() => undefined)
    .then(() => document.fonts.ready)
    .then(build);
}
