/**
 * Blob tracking overlay (after bizar.ro), drawn on a <canvas> laid over a cover image.
 *
 * - Moving the mouse over the image drops a trail of "tracked" boxes: mosaics sampled from the
 *   pixels underneath, crosses, dot grids and frames, each tagged with its x/y position and joined
 *   by lines, inside one bounding box labelled with the project's name.
 * - Changing the image reveals the new one with a diagonal mosaic wipe while boxes lock on to its
 *   most detailed spots.
 *
 * It only animates while something is happening, stops when off screen, and does nothing at all
 * when the visitor prefers reduced motion.
 */

type Kind = 'mosaic' | 'invert' | 'cross' | 'dots' | 'frame';
const KINDS: Kind[] = ['mosaic', 'mosaic', 'invert', 'cross', 'dots', 'frame'];

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  born: number;
  life: number;
  kind: Kind;
  tile?: HTMLCanvasElement;
}

export interface Tracker {
  /** Show an image. If another image was showing, the new one is revealed with the mosaic wipe. */
  show(img: HTMLImageElement, label: string): void;
  /** Lock a few boxes on to the most detailed spots of the current image. */
  scan(count?: number, delayMs?: number): void;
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
const ACCENT = '#fff36e';
const RED = '#e3330f';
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
  let reveal: { t0: number; from: HTMLImageElement; to: HTMLImageElement } | null = null;
  let timers: number[] = [];
  const pointer = { x: 0, y: 0, inside: false, travelled: 0, gap: 80 };
  let visible = false;
  let raf = 0;
  let destroyed = false;

  const resize = () => {
    w = host.clientWidth;
    h = host.clientHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    kick();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  const io = new IntersectionObserver(([entry]) => {
    const was = visible;
    visible = entry.isIntersecting;
    // Lock on afresh whenever the image scrolls into view.
    if (visible && !was && img && ready(img) && sample.hot.length) scan(4);
    kick();
  });
  io.observe(host);

  function kick() {
    if (!raf && !destroyed && visible && !document.hidden) raf = requestAnimationFrame(frame);
  }

  function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
  }

  function spawn(cx: number, cy: number, life = 1300, big = false) {
    const bw = big ? rand(70, 150) : rand(34, 120);
    const bh = big ? rand(50, 110) : rand(26, 92);
    const box: Box = {
      x: clamp(cx - bw / 2 + rand(-8, 8), 2, Math.max(2, w - bw - 2)),
      y: clamp(cy - bh / 2 + rand(-8, 8), 16, Math.max(16, h - bh - 2)),
      w: bw,
      h: bh,
      born: performance.now(),
      life,
      kind: KINDS[Math.floor(Math.random() * KINDS.length)],
    };
    if (box.kind === 'mosaic' || box.kind === 'invert') box.tile = mosaicTile(box);
    boxes.push(box);
    if (boxes.length > 14) boxes.shift();
    kick();
  }

  /** A tiny canvas with one pixel per mosaic cell, drawn scaled up without smoothing. */
  function mosaicTile(b: Box): HTMLCanvasElement {
    const cell = 9;
    const cols = Math.max(2, Math.round(b.w / cell));
    const rows = Math.max(2, Math.round(b.h / cell));
    const tile = Object.assign(document.createElement('canvas'), { width: cols, height: rows });
    const t = tile.getContext('2d')!;
    const px = t.createImageData(cols, rows);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        let [r, g, bl] = sample.at((b.x + ((i + 0.5) / cols) * b.w) / w, (b.y + ((j + 0.5) / rows) * b.h) / h);
        if (b.kind === 'invert') [r, g, bl] = [255 - r, 255 - g, 255 - bl];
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

  function scan(count = 5, delayMs = 70) {
    if (REDUCED.matches || !sample.hot.length || !w) return;
    const picked: Array<[number, number]> = [];
    const pool = sample.hot.slice().sort(() => Math.random() - 0.5);
    for (const i of pool) {
      const px = (((i % SW) + 0.5) / SW) * w;
      const py = ((Math.floor(i / SW) + 0.5) / SH) * h;
      if (picked.every(([qx, qy]) => Math.hypot(px - qx, py - qy) > Math.min(w, h) * 0.18)) picked.push([px, py]);
      if (picked.length >= count) break;
    }
    picked.forEach(([px, py], k) => {
      timers.push(window.setTimeout(() => spawn(px, py, 1500, true), k * delayMs));
    });
  }

  function show(next: HTMLImageElement, nextLabel: string) {
    const from = img;
    img = next;
    label = nextLabel;
    clearTimers();
    const start = () => {
      if (destroyed || img !== next) return;
      sample.load(next);
      if (from && from !== next && ready(from) && !REDUCED.matches) {
        reveal = { t0: performance.now(), from, to: next };
      }
      if (visible) scan(5);
      kick();
    };
    if (ready(next)) start();
    else next.addEventListener('load', start, { once: true });
  }

  // ----- drawing -----

  /** Map a cell of the canvas onto the image, as object-fit: cover would. */
  function drawImageRegion(im: HTMLImageElement) {
    const iw = im.naturalWidth;
    const ih = im.naturalHeight;
    const scale = Math.max(w / iw, h / ih);
    const sw = w / scale;
    const sh = h / scale;
    ctx.drawImage(im, (iw - sw) / 2, (ih - sh) / 2, sw, sh, 0, 0, w, h);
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
    // The leading edge of the band gets a hairline grid, like cells being tracked.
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
    ctx.globalAlpha = alpha;
    const { x, y, w: bw, h: bh } = b;
    if (b.tile) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(b.tile, x, y, bw, bh);
      ctx.imageSmoothingEnabled = true;
    } else if (b.kind === 'cross') {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + bw, y + bh);
      ctx.moveTo(x + bw, y);
      ctx.lineTo(x, y + bh);
      ctx.stroke();
    } else if (b.kind === 'dots') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let dy = 4; dy < bh; dy += 6) for (let dx = 4; dx < bw; dx += 6) ctx.fillRect(x + dx, y + dy, 1.5, 1.5);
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
    tag(`x: ${coord(x, w, IMAGE_W)} y: ${coord(y, h, IMAGE_H)}`, x, y - 16);
    ctx.globalAlpha = 1;
  }

  function drawBoxes(now: number) {
    boxes = boxes.filter((b) => now - b.born < b.life);
    if (!boxes.length) return;
    const alphaOf = (b: Box) => {
      const age = now - b.born;
      return Math.min(1, age / 90) * Math.min(1, (b.life - age) / 350);
    };

    // Lines joining the boxes in the order they were found.
    ctx.lineWidth = 1;
    for (let k = 1; k < boxes.length; k++) {
      const a = boxes[k - 1];
      const b = boxes[k];
      ctx.globalAlpha = Math.min(alphaOf(a), alphaOf(b)) * 0.7;
      ctx.strokeStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(a.x + a.w / 2, a.y + a.h / 2);
      ctx.lineTo(b.x + b.w / 2, b.y + b.h / 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const b of boxes) drawBox(b, alphaOf(b));

    // One bounding box around everything being tracked, labelled with the project.
    if (boxes.length >= 2 && label) {
      const pad = 12;
      const x0 = Math.max(1, Math.min(...boxes.map((b) => b.x)) - pad);
      const y0 = Math.max(18, Math.min(...boxes.map((b) => b.y)) - pad - 16);
      const x1 = Math.min(w - 1, Math.max(...boxes.map((b) => b.x + b.w)) + pad);
      const y1 = Math.min(h - 1, Math.max(...boxes.map((b) => b.y + b.h)) + pad);
      const a = Math.max(...boxes.map(alphaOf));
      ctx.globalAlpha = a;
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = ACCENT;
      ctx.strokeRect(Math.round(x0) + 0.5, Math.round(y0) + 0.5, Math.round(x1 - x0), Math.round(y1 - y0));
      ctx.setLineDash([]);
      const lx = x0 + 18;
      const ly = Math.max(0, y0 - 22);
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(lx, ly + 14);
      ctx.stroke();
      tag(label.toUpperCase(), lx, ly, ACCENT, '#000');
      ctx.globalAlpha = 1;
    }
  }

  function drawReticle(now: number) {
    const { x, y } = pointer;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 14, 0, Math.PI * 2);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      ctx.moveTo(x + dx * 18, y + dy * 18);
      ctx.lineTo(x + dx * 25, y + dy * 25);
    }
    ctx.stroke();
    ctx.strokeStyle = RED;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.ellipse(x, y, 36, 13, now / 700, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    const lastBox = boxes[boxes.length - 1];
    if (lastBox) {
      const d = Math.hypot(x - (lastBox.x + lastBox.w / 2), y - (lastBox.y + lastBox.h / 2));
      tag(`d: ${Math.round((d / w) * IMAGE_W)}`, x + 22, y + 20);
    }
  }

  function frame(now: number) {
    raf = 0;
    if (destroyed) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const revealing = drawReveal(now);
    drawBoxes(now);
    if (pointer.inside) drawReticle(now);
    if (revealing || boxes.length || pointer.inside) kick();
  }

  // ----- pointer trail -----

  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || REDUCED.matches) return;
    const r = host.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (!pointer.inside) {
      pointer.inside = true;
      pointer.x = x;
      pointer.y = y;
      pointer.travelled = 0;
    }
    pointer.travelled += Math.hypot(x - pointer.x, y - pointer.y);
    pointer.x = x;
    pointer.y = y;
    if (pointer.travelled > pointer.gap) {
      spawn(x, y);
      pointer.travelled = 0;
      pointer.gap = rand(55, 115);
    }
    kick();
  };
  const onLeave = () => {
    pointer.inside = false;
    kick();
  };
  const onVisibility = () => kick();

  host.addEventListener('pointermove', onMove);
  host.addEventListener('pointerleave', onLeave);
  document.addEventListener('visibilitychange', onVisibility);

  return {
    show,
    scan,
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      clearTimers();
      ro.disconnect();
      io.disconnect();
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerleave', onLeave);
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
    const t = window.setTimeout(() => tracker.scan(4, 90), 500);
    return [
      () => {
        clearTimeout(t);
        tracker.destroy();
      },
    ];
  });
}
