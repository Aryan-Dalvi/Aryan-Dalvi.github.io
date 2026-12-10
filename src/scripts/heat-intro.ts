/*!
 * Heat map over the whole intro. Ported from Bencho's "Heat map" block (heat-word):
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
 * The whole first screen is a heat map under the cursor, like a thermal camera following the pointer.
 *
 * The block's method, stretched from one word to the whole intro: a "field" of brightness is looked up in
 * the block's 256-colour Neon palette, and the cursor cools the field (the block's multiply), so things
 * open into rings of navy, blue, cyan, yellow, red and a pink rim. Two fields, cooled differently:
 *
 * - The photo (his foggy garden): its brightness, softened so the grain doesn't speckle. Dark parts (the
 *   hedges, the building) sit below the palette's floor and stay cool, so nothing shows there; the fog and
 *   the statues warm up. The photo cools toward the floor rather than to black (SCENE_COOL), so whatever
 *   is right under the cursor turns pink/red/orange instead of being cooled away (his ask: the small
 *   statues must light up when the cursor is on them).
 * - The words (name + four lines): blurred, at full heat. They cool only part way (TEXT_COOL), so the
 *   letters stay cyan/blue with a hot rim, and the photo is held back round each letter (KNOCK): the name
 *   always reads as cool letters on a warm glow (his ask: it must stay readable under the circle).
 *
 * The heat is shown only where the cursor is or has just been: a coarse mask (CELL px squares) is stamped
 * with a soft disc along the cursor's path each frame and fades with a time constant of TAU, so a short
 * trail tapers off behind it (his ask: smaller circle, a little trail). Reveal and cooling both read it.
 *
 * At rest the canvas is empty and the real photo and text show as before. Mouse and trackpad only (no
 * hover on touch screens). Only the patch the mask covers is redrawn, and the loop sleeps when nothing moves.
 */

const RADIUS = 170; // CSS px at a 1440 x 900 intro; scales with the screen
const CELL = 4;
const TAU = 0.2; // s
const EPS = 0.004;
const SCENE_COOL = 0.6;
const TEXT_COOL = 0.38;
const KNOCK = 0.75;

/* the block's Neon palette, rim (0) to core (1) */
const STOPS: [number, [number, number, number]][] = [
  [0.0, [255, 150, 225]],
  [0.1, [255, 90, 190]],
  [0.2, [255, 50, 60]],
  [0.32, [255, 150, 40]],
  [0.42, [255, 228, 100]],
  [0.54, [120, 215, 255]],
  [0.68, [40, 120, 245]],
  [0.84, [12, 44, 150]],
  [1.0, [6, 18, 80]],
];
const FLOOR = 34;

function table(): Uint8ClampedArray {
  const t = new Uint8ClampedArray(256 * 4);
  for (let i = FLOOR; i < 256; i++) {
    const u = (i - FLOOR) / (255 - FLOOR);
    let k = 0;
    while (k < STOPS.length - 2 && u > STOPS[k + 1][0]) k++;
    const [u0, c0] = STOPS[k];
    const [u1, c1] = STOPS[k + 1];
    const f = Math.min(1, Math.max(0, (u - u0) / (u1 - u0)));
    for (let c = 0; c < 3; c++) t[i * 4 + c] = c0[c] + (c1[c] - c0[c]) * f;
    t[i * 4 + 3] = 255 * Math.min(1, (i - FLOOR) / 26); // the rim fades in, a glow rather than a line
  }
  return t;
}

const FINE = window.matchMedia('(hover: hover) and (pointer: fine)');

type Box = [number, number, number, number];
const grow = (a: Box | null, b: Box): Box =>
  a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : b;

/** One box-blur pass of radius r over a w x h float image, rows then columns (running sums, edges clamped). */
function boxBlur(a: Float32Array, w: number, h: number, r: number): void {
  const line = new Float32Array(Math.max(w, h));
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let sum = a[o] * (r + 1);
    for (let x = 1; x <= r; x++) sum += a[o + Math.min(w - 1, x)];
    for (let x = 0; x < w; x++) {
      line[x] = sum / n;
      sum += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)];
    }
    a.set(line.subarray(0, w), o);
  }
  for (let x = 0; x < w; x++) {
    let sum = a[x] * (r + 1);
    for (let y = 1; y <= r; y++) sum += a[Math.min(h - 1, y) * w + x];
    for (let y = 0; y < h; y++) {
      line[y] = sum / n;
      sum += a[Math.min(h - 1, y + r + 1) * w + x] - a[Math.max(0, y - r) * w + x];
    }
    for (let y = 0; y < h; y++) a[y * w + x] = line[y];
  }
}

export function initHeatIntro(): void {
  const intro = document.querySelector<HTMLElement>('[data-heat-intro]');
  const img = intro?.querySelector<HTMLImageElement>('.intro__photo img');
  if (!intro || !img || !FINE.matches) return;
  const words = [...intro.querySelectorAll<HTMLElement>('[data-heat-text]')];

  const canvas = document.createElement('canvas');
  canvas.className = 'intro-heat';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  intro.appendChild(canvas);
  const LUT = table();

  const s = {
    w: 0,
    h: 0,
    scale: 1,
    scene: new Uint8Array(0) as Uint8Array,
    text: new Uint8Array(0) as Uint8Array,
    out: null as ImageData | null,
    mask: new Float32Array(0),
    gw: 0,
    gh: 0,
    act: null as Box | null, // mask cells still warm
    box: null as Box | null, // pixels painted last frame
    px: 0,
    py: 0,
    tx: 0,
    ty: 0,
    inside: false,
    still: 0,
    raf: 0,
    ready: false,
  };

  const field = (w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true })!;
    x.fillStyle = '#000';
    x.fillRect(0, 0, w, h);
    draw(x);
    return x.getImageData(0, 0, w, h).data;
  };

  /* Built in three slices with a pause between them (photo, words, merge), so a big screen never gets one
     long freeze while the page loads; a newer build (after a resize) cancels an older one. */
  let gen = 0;
  const pause = () => new Promise<void>((res) => setTimeout(res, 0));
  const build = async () => {
    const my = ++gen;
    const r = intro.getBoundingClientRect();
    const w = Math.max(1, Math.round(r.width));
    const h = Math.max(1, Math.round(r.height));
    s.w = w;
    s.h = h;
    canvas.width = w;
    canvas.height = h;
    s.scale = Math.min(w, h * 1.6) / 1440;

    /* the photo as the page shows it (object-fit: cover, object-position from CSS), then its brightness
       blurred like the mock-up's 6px blur (three box passes, done here because ctx.filter isn't in every
       Safari). The blur matters: the photo's grain must not reach the heat, or the palette's yellow-to-cyan
       band turns it into green speckle across the fog. */
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const k = Math.max(w / iw, h / ih);
    const [ox, oy] = getComputedStyle(img).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
    const dw = iw * k;
    const dh = ih * k;
    const dx = (w - dw) * (isNaN(ox) ? 0.5 : ox);
    const dy = (h - dh) * (isNaN(oy) ? 0.5 : oy);
    // at half size: the field is blurred anyway, and it is four times less work
    const hw = Math.ceil(w / 2);
    const hh = Math.ceil(h / 2);
    const ph = field(hw, hh, (x) => {
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, dx / 2, dy / 2, dw / 2, dh / 2);
    });
    const lum = new Float32Array(hw * hh);
    for (let j = 0, i = 0; j < lum.length; j++, i += 4) lum[j] = 0.2126 * ph[i] + 0.7152 * ph[i + 1] + 0.0722 * ph[i + 2];
    const blurR = Math.max(1, Math.round(3 * Math.max(1, s.scale))); // 6 px at full size
    for (let pass = 0; pass < 3; pass++) boxBlur(lum, hw, hh, blurR);
    await pause();
    if (my !== gen) return;

    /* every word, blurred (the block's shadow trick), each letter where the browser laid it out */
    const glyphs: { ch: string; x: number; y: number; font: string; blur: number }[] = [];
    const range = document.createRange();
    const m = document.createElement('canvas').getContext('2d')!;
    for (const el of words) {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let n: Node | null;
      while ((n = walker.nextNode())) {
        const st = getComputedStyle(n.parentElement!);
        const size = parseFloat(st.fontSize);
        const font = `${st.fontWeight} ${size}px ${st.fontFamily}`;
        m.font = font;
        const asc = m.measureText('H').fontBoundingBoxAscent;
        const up = st.textTransform === 'uppercase';
        const t = n.textContent ?? '';
        for (let i = 0; i < t.length; i++) {
          if (!t[i].trim()) continue;
          range.setStart(n, i);
          range.setEnd(n, i + 1);
          const b = range.getBoundingClientRect();
          glyphs.push({ ch: up ? t[i].toUpperCase() : t[i], x: b.left - r.left, y: b.top - r.top + asc, font, blur: Math.max(3, size * 0.13) });
        }
      }
    }
    const tx = field(w, h, (x) => {
      const off = w * 3;
      x.fillStyle = '#fff';
      x.shadowColor = '#fff';
      x.shadowOffsetX = off;
      for (let p = 0; p < 2; p++)
        for (const g of glyphs) {
          x.font = g.font;
          x.shadowBlur = g.blur;
          x.fillText(g.ch, g.x - off, g.y);
        }
    });

    await pause();
    if (my !== gen) return;

    const scene = new Uint8Array(w * h);
    const text = new Uint8Array(w * h);
    for (let y = 0, j = 0; y < h; y++) {
      const row = (y >> 1) * hw;
      for (let x = 0; x < w; x++, j++) {
        scene[j] = Math.max(0, Math.min(235, (lum[row + (x >> 1)] - 60) * 1.25));
        text[j] = tx[j * 4];
      }
    }
    s.scene = scene;
    s.text = text;
    s.out = ctx.createImageData(w, h);
    s.gw = Math.ceil(w / CELL) + 2;
    s.gh = Math.ceil(h / CELL) + 2;
    s.mask = new Float32Array(s.gw * s.gh);
    s.act = null;
    s.box = null;
    ctx.clearRect(0, 0, w, h);
    s.ready = true;
    aim();
  };

  const stamp = (x0: number, y0: number, x1: number, y1: number) => {
    const { gw, gh, mask } = s;
    const rc = (RADIUS * s.scale) / CELL;
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (RADIUS * s.scale * 0.2)));
    for (let q = 0; q <= n; q++) {
      const cx = (x0 + ((x1 - x0) * q) / n) / CELL;
      const cy = (y0 + ((y1 - y0) * q) / n) / CELL;
      const gx0 = Math.max(0, Math.floor(cx - rc));
      const gx1 = Math.min(gw - 1, Math.ceil(cx + rc));
      const gy0 = Math.max(0, Math.floor(cy - rc));
      const gy1 = Math.min(gh - 1, Math.ceil(cy + rc));
      if (gx0 > gx1 || gy0 > gy1) continue;
      for (let gy = gy0; gy <= gy1; gy++)
        for (let gx = gx0; gx <= gx1; gx++) {
          const d = ((gx - cx) ** 2 + (gy - cy) ** 2) / (rc * rc);
          if (d >= 1) continue;
          const t = 1 - d;
          const v = t * t * (3 - 2 * t);
          const i = gy * gw + gx;
          if (v > mask[i]) mask[i] = v;
        }
      s.act = grow(s.act, [gx0, gy0, gx1 + 1, gy1 + 1]);
    }
  };

  /* fade the mask, and shrink the warm box to what is still warm */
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
    const { w, h, scene: F, text: T, out, mask, gw } = s;
    if (!out) return;
    const d = out.data;
    const amt = TEXT_COOL;
    const a = s.act;
    const box: Box | null = a
      ? [Math.max(0, (a[0] - 1) * CELL), Math.max(0, (a[1] - 1) * CELL), Math.min(w, (a[2] + 1) * CELL), Math.min(h, (a[3] + 1) * CELL)]
      : null;
    const p = s.box;
    if (!box && !p) return;
    const x0 = Math.min(box ? box[0] : w, p ? p[0] : w);
    const y0 = Math.min(box ? box[1] : h, p ? p[1] : h);
    const x1 = Math.max(box ? box[2] : 0, p ? p[2] : 0);
    const y1 = Math.max(box ? box[3] : 0, p ? p[3] : 0);
    for (let y = y0; y < y1; y++) {
      const gyf = y / CELL;
      const gy = gyf | 0;
      const fy = gyf - gy;
      const r0 = gy * gw;
      const r1 = r0 + gw;
      for (let x = x0, j = y * w + x0; x < x1; x++, j++) {
        const i = j * 4;
        const gxf = x / CELL;
        const gx = gxf | 0;
        const fx = gxf - gx;
        const m = (mask[r0 + gx] * (1 - fx) + mask[r0 + gx + 1] * fx) * (1 - fy) + (mask[r1 + gx] * (1 - fx) + mask[r1 + gx + 1] * fx) * fy;
        if (m <= EPS) {
          d[i + 3] = 0;
          continue;
        }
        const k = Math.min(1, m * 1.05) ** 1.6;
        const t = T[j];
        let fs = F[j] > FLOOR ? FLOOR + (F[j] - FLOOR) * (1 - SCENE_COOL * k) : F[j];
        fs *= 1 - (KNOCK * k * t) / 255;
        const ft = t * (1 - amt * k);
        const v = ((fs > ft ? fs : ft) | 0) * 4;
        d[i] = LUT[v];
        d[i + 1] = LUT[v + 1];
        d[i + 2] = LUT[v + 2];
        d[i + 3] = LUT[v + 3] * m;
      }
    }
    ctx.putImageData(out, 0, 0, x0, y0, x1 - x0, y1 - y0);
    s.box = box;
  };

  const run = () => {
    if (s.raf || !s.ready) return;
    let prev = performance.now();
    const step = (t: number) => {
      const dt = Math.min(0.05, (t - prev) / 1000);
      prev = t;
      const k = 1 - Math.pow(0.002, dt); // the block's follow
      const ox = s.px;
      const oy = s.py;
      s.px += (s.tx - s.px) * k;
      s.py += (s.ty - s.py) * k;
      fade(dt);
      if (s.inside) stamp(ox, oy, s.px, s.py);
      const moving = Math.abs(s.tx - s.px) > 0.5 || Math.abs(s.ty - s.py) > 0.5;
      s.still = moving ? 0 : s.still + dt;
      paint();
      // sleep once the trail has died away, or has settled into a still disc under a resting cursor
      const done = !s.act || (s.inside && s.still > TAU * 8);
      s.raf = done ? 0 : requestAnimationFrame(step);
    };
    s.raf = requestAnimationFrame(step);
  };

  let cx = -1e9;
  let cy = -1e9;
  const aim = () => {
    if (!s.ready) return;
    const r = intro.getBoundingClientRect();
    const inside = cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom;
    const tx = cx - r.left;
    const ty = cy - r.top;
    if (inside && !s.inside) {
      s.px = tx;
      s.py = ty;
    }
    s.tx = tx;
    s.ty = ty;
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
  document.documentElement.addEventListener('pointerleave', () => {
    cx = cy = -1e9;
    aim();
  });
  // the page scrolls under a still pointer (Lenis included): the intro moves, the pointer doesn't
  window.addEventListener('scroll', aim, { passive: true });

  let pending = 0;
  let first = true;
  new ResizeObserver(() => {
    if (first) return void (first = false); // the first call is just the observer starting
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(() => {
      s.ready = false;
      void build();
    });
  }).observe(intro);

  /* the fonts and the photo first, or the first field is drawn without them */
  const photo = img.complete && img.naturalWidth ? Promise.resolve() : new Promise<void>((res) => img.addEventListener('load', () => res(), { once: true }));
  Promise.all([document.fonts.ready, photo]).then(() => build());
}
