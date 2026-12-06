/**
 * Blob tracking overlay (after bizar.ro), drawn on a <canvas> laid over a cover image.
 *
 * - Each image gets one fixed cluster of "tracked" boxes, locked on to its most detailed area:
 *   some show a magnified piece of the project's frame, some a coarse mosaic of it, some a
 *   pattern of marks, and some are empty outlines. Each is tagged with its x/y position, and the
 *   cluster sits in one bounding box labelled with the project's name, with a reticle and a slowly
 *   turning orbit at its centre. The boxes do not follow the pointer.
 * - Changing the image reveals the new one with a diagonal mosaic wipe, and the cluster is rebuilt.
 *
 * It only animates while something is happening, stops when off screen, and does nothing at all
 * when the visitor prefers reduced motion.
 */

type Kind = 'frame' | 'mosaic' | 'marks' | 'empty';
// Roughly a third show the project itself, the rest are the emptier tracking frames.
const KINDS: Kind[] = ['frame', 'frame', 'frame', 'mosaic', 'mosaic', 'marks', 'marks', 'empty', 'empty', 'empty'];
const CLUSTER = 14;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  born: number;
  kind: Kind;
  tile?: HTMLCanvasElement;
  mark?: '×' | '/';
}

export interface Tracker {
  /** Show an image. If another image was showing, the new one is revealed with the mosaic wipe. */
  show(img: HTMLImageElement, label: string): void;
  /** Rebuild the cluster of boxes on the current image. */
  scan(): void;
  destroy(): void;
}

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');
const SW = 64; // sample grid
const SH = 40;
const COLS = 24; // reveal grid
const ROWS = 15;
const BAND = 0.22; // width of the mosaic band in the wipe, as a share of the diagonal
const REVEAL_MS = 650;
const IMAGE_W = 1600; // coordinates in labels are reported in cover pixels
const IMAGE_H = 1000;
const ACCENT = '#e7e4df';
const RED = '#9bb0d0';
const FONT = '10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const ready = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;

/** A small, colour-averaged copy of the image, used for mosaics and for finding detailed spots. */
class Sample {
  private canvas = Object.assign(document.createElement('canvas'), { width: SW, height: SH });
  data: Uint8ClampedArray | null = null;
  hot: number[] = [];

  load(img: HTMLImageElement) {
    this.data = null;
    this.hot = [];
    const ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx || !ready(img)) return;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, SW, SH);
    try {
      this.data = ctx.getImageData(0, 0, SW, SH).data;
    } catch {
      return; // a cross-origin image would taint the canvas; just skip the sampling
    }
    const d = this.data;
    const lum = new Float32Array(SW * SH);
    for (let i = 0; i < lum.length; i++) lum[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
    const scored: Array<[number, number]> = [];
    for (let y = 2; y < SH - 2; y++) {
      for (let x = 2; x < SW - 2; x++) {
        const i = y * SW + x;
        const edge =
          Math.abs(lum[i] - lum[i - 1]) +
          Math.abs(lum[i] - lum[i + 1]) +
          Math.abs(lum[i] - lum[i - SW]) +
          Math.abs(lum[i] - lum[i + SW]);
        scored.push([edge + lum[i] * 0.12, i]);
      }
    }
    scored.sort((a, b) => b[0] - a[0]);
    this.hot = scored.slice(0, 80).map(([, i]) => i);
  }

  at(u: number, v: number): [number, number, number] {
    if (!this.data) return [40, 6, 6];
    const x = clamp(Math.floor(u * SW), 0, SW - 1);
    const y = clamp(Math.floor(v * SH), 0, SH - 1);
    const i = (y * SW + x) * 4;
    return [this.data[i], this.data[i + 1], this.data[i + 2]];
  }
}

export function createTracker(host: HTMLElement, canvas: HTMLCanvasElement): Tracker {
  const ctx = canvas.getContext('2d')!;
  const sample = new Sample();
  let w = 0;
  let h = 0;
  let dpr = 1;
  let label = '';
  let img: HTMLImageElement | null = null;
  let boxes: Box[] = [];
  let fading: { boxes: Box[]; t0: number; label: string; c: [number, number] } | null = null;
  let centre: [number, number] = [0, 0];
  let reveal: { t0: number; from: HTMLImageElement; to: HTMLImageElement } | null = null;
  let visible = false;
  let raf = 0;
  let destroyed = false;

  const resize = () => {
    const pw = w;
    const ph = h;
    w = host.clientWidth;
    h = host.clientHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    if (pw && ph && (pw !== w || ph !== h) && boxes.length) build(false);
    kick();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  const io = new IntersectionObserver(([entry]) => {
    const was = visible;
    visible = entry.isIntersecting;
    if (visible && !was && img && ready(img) && sample.data) build(true); // lock on afresh when it comes into view
    kick();
  });
  io.observe(host);

  function kick() {
    if (!raf && !destroyed && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }

  /** A tiny canvas with one pixel per mosaic cell, drawn scaled up without smoothing. */
  function mosaicTile(b: Box): HTMLCanvasElement {
    const cell = 10;
    const cols = Math.max(2, Math.round(b.w / cell));
    const rows = Math.max(2, Math.round(b.h / cell));
    const tile = Object.assign(document.createElement('canvas'), { width: cols, height: rows });
    const t = tile.getContext('2d')!;
    const px = t.createImageData(cols, rows);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const [r, g, bl] = sample.at((b.x + ((i + 0.5) / cols) * b.w) / w, (b.y + ((j + 0.5) / rows) * b.h) / h);
        const k = (j * cols + i) * 4;
        px.data[k] = r;
        px.data[k + 1] = g;
        px.data[k + 2] = bl;
        px.data[k + 3] = 255;
      }
    }
    t.putImageData(px, 0, 0);
    return tile;
  }

  /** Place one cluster of boxes around the most detailed part of the image. */
  function build(animate: boolean) {
    if (!w || !h || !sample.data) return;
    if (boxes.length && animate) fading = { boxes, t0: performance.now(), label, c: centre };
    boxes = [];
    const pts = sample.hot.map((i) => [(((i % SW) + 0.5) / SW) * w, ((Math.floor(i / SW) + 0.5) / SH) * h] as [number, number]);
    // The cluster centres on a detailed spot, nudged toward the middle so it never hugs an edge.
    const seed = pts.length ? pts[Math.floor(Math.random() * Math.min(12, pts.length))] : [w / 2, h / 2];
    const cx = clamp(seed[0] * 0.65 + w * 0.35 * 0.5 + rand(-w * 0.05, w * 0.05), w * 0.3, w * 0.7);
    const cy = clamp(seed[1] * 0.65 + h * 0.35 * 0.5 + rand(-h * 0.05, h * 0.05), h * 0.32, h * 0.68);
    centre = [cx, cy];
    const near = pts.filter(([x, y]) => Math.abs(x - cx) < w * 0.3 && Math.abs(y - cy) < h * 0.3);
    const scale = Math.min(1.25, Math.max(0.7, w / 900));
    const now = performance.now();
    const kinds = KINDS.slice().sort(() => Math.random() - 0.5);
    for (let k = 0; k < CLUSTER; k++) {
      const kind = kinds[k % kinds.length];
      const big = kind === 'frame' || kind === 'mosaic';
      const bw = (big ? rand(56, 130) : rand(26, 78)) * scale;
      const bh = (big ? rand(40, 96) : rand(22, 64)) * scale;
      const anchor = near.length && Math.random() < 0.7 ? near[Math.floor(Math.random() * near.length)] : [cx + rand(-w * 0.22, w * 0.22), cy + rand(-h * 0.22, h * 0.22)];
      const box: Box = {
        x: clamp(anchor[0] - bw / 2, 4, w - bw - 4),
        y: clamp(anchor[1] - bh / 2, 22, h - bh - 4),
        w: bw,
        h: bh,
        born: animate ? now + k * 55 + rand(0, 40) : now - 1000,
        kind,
      };
      if (kind === 'mosaic') box.tile = mosaicTile(box);
      if (kind === 'marks') box.mark = Math.random() < 0.5 ? '×' : '/';
      boxes.push(box);
    }
    // Draw the plain frames first so the boxes showing the project sit on top.
    boxes.sort((a, b) => Number(a.kind === 'frame') - Number(b.kind === 'frame'));
    kick();
  }

  function scan() {
    if (REDUCED.matches) return;
    build(true);
  }

  function show(next: HTMLImageElement, nextLabel: string) {
    const from = img;
    img = next;
    const start = () => {
      if (destroyed || img !== next) return;
      sample.load(next);
      if (from && from !== next && ready(from) && !REDUCED.matches) {
        reveal = { t0: performance.now(), from, to: next };
      }
      const prev = label;
      label = nextLabel;
      if (fading) fading.label = prev;
      if (!REDUCED.matches) build(visible);
      kick();
    };
    if (ready(next)) start();
    else next.addEventListener('load', start, { once: true });
  }

  // ----- drawing -----

  /** Map a cell of the canvas onto the image, as object-fit: cover would. */
  function cover(im: HTMLImageElement) {
    const iw = im.naturalWidth;
    const ih = im.naturalHeight;
    const scale = Math.max(w / iw, h / ih);
    return { scale, ox: (iw - w / scale) / 2, oy: (ih - h / scale) / 2 };
  }

  function drawImageRegion(im: HTMLImageElement) {
    const { scale, ox, oy } = cover(im);
    ctx.drawImage(im, ox, oy, w / scale, h / scale, 0, 0, w, h);
  }

  function drawReveal(now: number): boolean {
    if (!reveal) return false;
    const p = (now - reveal.t0) / REVEAL_MS;
    if (p >= 1) {
      reveal = null;
      return false;
    }
    const front = ease(p) * (1 + BAND);
    const cw = w / COLS;
    const ch = h / ROWS;
    const done = new Path2D();
    const todo = new Path2D();
    const band: Array<[number, number, number, number, number, number]> = [];
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i < COLS; i++) {
        const d = (i / (COLS - 1) + j / (ROWS - 1)) / 2; // 0 at top left, 1 at bottom right
        const x0 = Math.round(i * cw);
        const y0 = Math.round(j * ch);
        const x1 = Math.round((i + 1) * cw);
        const y1 = Math.round((j + 1) * ch);
        if (d < front - BAND) done.rect(x0, y0, x1 - x0, y1 - y0);
        else if (d < front) band.push([x0, y0, x1 - x0, y1 - y0, i, j]);
        else todo.rect(x0, y0, x1 - x0, y1 - y0);
      }
    }
    ctx.save();
    ctx.clip(done);
    drawImageRegion(reveal.to);
    ctx.restore();
    ctx.save();
    ctx.clip(todo);
    drawImageRegion(reveal.from);
    ctx.restore();
    for (const [x, y, cw2, ch2, i, j] of band) {
      const [r, g, b] = sample.at((i + 0.5) / COLS, (j + 0.5) / ROWS);
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(x, y, cw2, ch2);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    for (const [x, y, cw2, ch2, i, j] of band) {
      const d = (i / (COLS - 1) + j / (ROWS - 1)) / 2;
      if (d > front - BAND * 0.35) ctx.strokeRect(x + 0.5, y + 0.5, cw2 - 1, ch2 - 1);
    }
    return true;
  }

  function tag(text: string, x: number, y: number, bg = 'rgba(0,0,0,0.75)', fg = '#fff') {
    ctx.font = FONT;
    const tw = ctx.measureText(text).width;
    const tx = clamp(x, 0, Math.max(0, w - tw - 8));
    const ty = clamp(y, 0, Math.max(0, h - 14));
    ctx.fillStyle = bg;
    ctx.fillRect(tx, ty, tw + 8, 14);
    ctx.fillStyle = fg;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, tx + 4, ty + 7.5);
  }

  const coord = (v: number, total: number, size: number) => String(Math.round((v / total) * size)).padStart(4, '0');

  function drawBox(b: Box, alpha: number) {
    if (alpha <= 0) return;
    ctx.globalAlpha = alpha;
    const { x, y, w: bw, h: bh } = b;
    if (b.kind === 'frame' && img && ready(img)) {
      // A piece of the project's own frame, magnified twice over, like a tracked detail.
      const { scale, ox, oy } = cover(img);
      const zoom = 2;
      const sw = bw / scale / zoom;
      const sh = bh / scale / zoom;
      const sx = ox + (x + bw / 2) / scale - sw / 2;
      const sy = oy + (y + bh / 2) / scale - sh / 2;
      ctx.drawImage(img, sx, sy, sw, sh, x, y, bw, bh);
    } else if (b.tile) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(b.tile, x, y, bw, bh);
      ctx.imageSmoothingEnabled = true;
    } else if (b.kind === 'marks') {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = '8px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let dy = 6; dy < bh - 2; dy += 8) for (let dx = 6; dx < bw - 2; dx += 8) ctx.fillText(b.mark ?? '×', x + dx, y + dy);
      ctx.textAlign = 'start';
    } else if (b.kind === 'empty') {
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(x, y, bw, bh);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.moveTo(x + bw / 2 - 4, y + bh / 2 - 4);
      ctx.lineTo(x + bw / 2 + 4, y + bh / 2 + 4);
      ctx.moveTo(x + bw / 2 + 4, y + bh / 2 - 4);
      ctx.lineTo(x + bw / 2 - 4, y + bh / 2 + 4);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(bw), Math.round(bh));
    ctx.fillStyle = '#fff';
    for (const [cx, cy] of [
      [x, y],
      [x + bw, y],
      [x, y + bh],
      [x + bw, y + bh],
    ]) {
      ctx.fillRect(Math.round(cx) - 2, Math.round(cy) - 2, 4, 4);
    }
    if (b.kind !== 'empty' || bw > 50) tag(`x: ${coord(x, w, IMAGE_W)} y: ${coord(y, h, IMAGE_H)}`, x, y - 16);
    ctx.globalAlpha = 1;
  }

  function drawCluster(list: Box[], name: string, c: [number, number], now: number, fade: number): boolean {
    let busy = false;
    const alphaOf = (b: Box) => {
      const age = now - b.born;
      if (age < 0) busy = true;
      if (age < 160) busy = true;
      return clamp(age / 160, 0, 1) * fade;
    };
    const shown = list.filter((b) => now >= b.born);
    if (!shown.length) return busy || list.length > 0;

    // The orbit and reticle at the cluster's centre.
    const a = clamp((now - list[0].born) / 300, 0, 1) * fade;
    ctx.globalAlpha = a * 0.7;
    ctx.strokeStyle = RED;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.ellipse(c[0], c[1], w * 0.24, h * 0.1, -0.18 + Math.sin(now / 4000) * 0.06, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = a;
    ctx.strokeStyle = '#fff';
    ctx.beginPath();
    ctx.arc(c[0], c[1], 9, 0, Math.PI * 2);
    ctx.moveTo(c[0] - 15, c[1]);
    ctx.lineTo(c[0] - 11, c[1]);
    ctx.moveTo(c[0] + 11, c[1]);
    ctx.lineTo(c[0] + 15, c[1]);
    ctx.moveTo(c[0], c[1] - 15);
    ctx.lineTo(c[0], c[1] - 11);
    ctx.moveTo(c[0], c[1] + 11);
    ctx.lineTo(c[0], c[1] + 15);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fillRect(c[0] - 1, c[1] - 1, 2, 2);

    for (const b of shown) drawBox(b, alphaOf(b));

    // One bounding box around the cluster, labelled with the project.
    if (name) {
      const pad = 14;
      const x0 = Math.max(1, Math.min(...shown.map((b) => b.x)) - pad);
      const y0 = Math.max(36, Math.min(...shown.map((b) => b.y)) - pad - 16);
      const x1 = Math.min(w - 1, Math.max(...shown.map((b) => b.x + b.w)) + pad);
      const y1 = Math.min(h - 1, Math.max(...shown.map((b) => b.y + b.h)) + pad);
      ctx.globalAlpha = a;
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.strokeRect(Math.round(x0) + 0.5, Math.round(y0) + 0.5, Math.round(x1 - x0), Math.round(y1 - y0));
      tag(name.toUpperCase(), x0, y0 - 34, ACCENT, '#000');
      tag(`x: ${coord(x0, w, IMAGE_W)} y: ${coord(y0, h, IMAGE_H)}`, x0, y0 - 17);
    }
    ctx.globalAlpha = 1;
    return busy;
  }

  function frame(now: number) {
    raf = 0;
    if (destroyed) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const revealing = drawReveal(now);
    if (fading) {
      const f = 1 - (now - fading.t0) / 220;
      if (f <= 0) fading = null;
      else drawCluster(fading.boxes, fading.label, fading.c, now, f);
    }
    drawCluster(boxes, label, centre, now, 1);
    // Keep drawing while visible: the orbit turns slowly, so the cluster never looks frozen.
    if (revealing || boxes.length || fading) kick();
  }

  const onVisibility = () => kick();
  document.addEventListener('visibilitychange', onVisibility);

  return {
    show,
    scan,
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}

/** Project pages: a tracker on the cover, with a short scan once the page has settled. */
export function initCoverTrackers(): Array<() => void> {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-tracker]')).flatMap((host) => {
    const canvas = host.querySelector('canvas');
    const img = host.querySelector('img');
    if (!canvas || !img) return [];
    const tracker = createTracker(host, canvas);
    tracker.show(img, host.dataset.trackerLabel ?? '');
    const t = window.setTimeout(() => tracker.scan(), 500);
    return [
      () => {
        clearTimeout(t);
        tracker.destroy();
      },
    ];
  });
}
