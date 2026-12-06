/**
 * Blob tracking (after bizar.ro). Nothing shows until the pointer is over a project image.
 * Then one fixed cluster builds around the spot the pointer landed on: a bounding box whose title
 * types itself in, a reticle with slowly turning orbits, and a preset number of tracked boxes that
 * flash white and resolve, one after another, into either a real piece of the project's image,
 * a coarse mosaic of it, a pattern of marks, or an empty frame. Each box carries x/y coordinates.
 *
 * The cluster belongs to the image, not the pointer: moving around the same image leaves it where
 * it is, and it travels with the image if the image moves. It fades when the pointer leaves, and a
 * new one builds when the pointer reaches a different image. Nothing runs with reduced motion.
 */

export interface Target {
  key: string;
  img: HTMLImageElement;
  label: string;
  meta: string;
  /** The image's current box inside the tracker's host, in CSS pixels. */
  rect(): { x: number; y: number; w: number; h: number };
}

export interface Tracker {
  /** Re-check what is under the pointer, for when the images move without the pointer moving. */
  poke(): void;
  destroy(): void;
}

type Kind = 'frame' | 'mosaic' | 'marks' | 'empty';
// About a third show the project itself; the rest are the emptier tracking frames.
const KINDS: Kind[] = ['frame', 'frame', 'frame', 'frame', 'frame', 'mosaic', 'mosaic', 'mosaic', 'marks', 'marks', 'empty', 'empty', 'empty', 'empty'];
const COUNT = KINDS.length;
const STAGGER = 45; // ms between boxes
const FLASH = 110; // ms each box shows solid white before it resolves
const FADE_OUT = 220;
const SW = 64;
const SH = 40;
const IMAGE_W = 1600; // coordinates in labels are reported in image pixels
const IMAGE_H = 1000;
const LABEL_BG = '#e7e4df';
const ORBIT = '#9bb0d0';
const FONT = '10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ready = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0;

/** A small colour-averaged copy of an image, for mosaics and for finding its detailed spots. */
interface Sample {
  data: Uint8ClampedArray;
  hot: Array<[number, number]>; // detailed spots, as 0..1 positions
}
const samples = new Map<string, Sample | null>();

function sampleOf(img: HTMLImageElement): Sample | null {
  const key = img.currentSrc || img.src;
  if (samples.has(key)) return samples.get(key)!;
  if (!ready(img)) return null;
  const c = Object.assign(document.createElement('canvas'), { width: SW, height: SH });
  const ctx = c.getContext('2d', { willReadFrequently: true });
  let result: Sample | null = null;
  if (ctx) {
    ctx.drawImage(img, 0, 0, SW, SH);
    try {
      const d = ctx.getImageData(0, 0, SW, SH).data;
      const lum = new Float32Array(SW * SH);
      for (let i = 0; i < lum.length; i++) lum[i] = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2];
      const scored: Array<[number, number]> = [];
      for (let y = 2; y < SH - 2; y++) {
        for (let x = 2; x < SW - 2; x++) {
          const i = y * SW + x;
          const edge = Math.abs(lum[i] - lum[i - 1]) + Math.abs(lum[i] - lum[i + 1]) + Math.abs(lum[i] - lum[i - SW]) + Math.abs(lum[i] - lum[i + SW]);
          scored.push([edge + lum[i] * 0.1, i]);
        }
      }
      scored.sort((a, b) => b[0] - a[0]);
      result = { data: d, hot: scored.slice(0, 120).map(([, i]) => [((i % SW) + 0.5) / SW, (Math.floor(i / SW) + 0.5) / SH]) };
    } catch {
      result = null; // a cross-origin image would taint the canvas
    }
  }
  samples.set(key, result);
  return result;
}

function colourAt(s: Sample | null, u: number, v: number): [number, number, number] {
  if (!s) return [36, 52, 78];
  const x = clamp(Math.floor(u * SW), 0, SW - 1);
  const y = clamp(Math.floor(v * SH), 0, SH - 1);
  const i = (y * SW + x) * 4;
  return [s.data[i], s.data[i + 1], s.data[i + 2]];
}

interface Box {
  x: number; // relative to the target's top-left, CSS px
  y: number;
  w: number;
  h: number;
  at: number; // when it appears
  kind: Kind;
  tile?: HTMLCanvasElement;
  mark?: string;
  src?: [number, number]; // for frames: where in the image (0..1) the piece comes from
}

interface Cluster {
  target: Target;
  cx: number; // reticle, relative to the target
  cy: number;
  boxes: Box[];
  born: number;
  gone: number | null; // when it started fading out
}

export function createTracker(host: HTMLElement, canvas: HTMLCanvasElement, targetAt: (x: number, y: number) => Target | null): Tracker {
  const ctx = canvas.getContext('2d')!;
  let w = 0;
  let h = 0;
  let dpr = 1;
  let clusters: Cluster[] = [];
  let pointer: { x: number; y: number } | null = null;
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

  function kick() {
    if (!raf && !destroyed && !document.hidden) raf = requestAnimationFrame(frame);
  }

  const live = () => clusters.find((c) => c.gone === null) ?? null;

  function retire(c: Cluster | null) {
    if (c && c.gone === null) c.gone = performance.now();
  }

  function mosaicTile(s: Sample | null, t: { w: number; h: number }, b: Box): HTMLCanvasElement {
    const cell = 10;
    const cols = Math.max(2, Math.round(b.w / cell));
    const rows = Math.max(2, Math.round(b.h / cell));
    const tile = Object.assign(document.createElement('canvas'), { width: cols, height: rows });
    const g = tile.getContext('2d')!;
    const px = g.createImageData(cols, rows);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const [r, gg, bl] = colourAt(s, (b.x + ((i + 0.5) / cols) * b.w) / t.w, (b.y + ((j + 0.5) / rows) * b.h) / t.h);
        const k = (j * cols + i) * 4;
        px.data[k] = r;
        px.data[k + 1] = gg;
        px.data[k + 2] = bl;
        px.data[k + 3] = 255;
      }
    }
    g.putImageData(px, 0, 0);
    return tile;
  }

  /** Lay out the preset cluster around the point where the pointer landed. */
  function build(target: Target, px: number, py: number): Cluster {
    const r = target.rect();
    const s = sampleOf(target.img);
    const cx = clamp(px - r.x, r.w * 0.2, r.w * 0.8);
    const cy = clamp(py - r.y, r.h * 0.25, r.h * 0.75);
    const size = clamp(r.w / 900, 0.65, 1.2);
    const spreadX = r.w * 0.2;
    const spreadY = r.h * 0.2;
    const now = performance.now();
    const kinds = KINDS.slice().sort(() => Math.random() - 0.5);
    const hot = s?.hot ?? [];
    const boxes: Box[] = kinds.map((kind, k) => {
      const big = kind === 'frame';
      const bw = (big ? rand(60, 150) : kind === 'mosaic' ? rand(44, 110) : rand(22, 70)) * size;
      const bh = (big ? rand(40, 100) : kind === 'mosaic' ? rand(30, 80) : rand(18, 56)) * size;
      // Most boxes gather tightly around the reticle; a few stray further out.
      const reach = k < 9 ? 0.55 : 1;
      const x = clamp(cx + rand(-spreadX, spreadX) * reach - bw / 2, 2, r.w - bw - 2);
      const y = clamp(cy + rand(-spreadY, spreadY) * reach - bh / 2, 2, r.h - bh - 2);
      const box: Box = { x, y, w: bw, h: bh, at: now + 60 + k * STAGGER + rand(0, 25), kind };
      if (kind === 'frame') box.src = hot.length ? hot[Math.floor(Math.random() * hot.length)] : [Math.random(), Math.random()];
      if (kind === 'mosaic') box.tile = mosaicTile(s, r, box);
      if (kind === 'marks') box.mark = ['×', '/', '+', '·'][Math.floor(Math.random() * 4)];
      return box;
    });
    // Plain frames underneath, pieces of the project on top.
    boxes.sort((a, b) => Number(a.kind === 'frame') - Number(b.kind === 'frame'));
    return { target, cx, cy, boxes, born: now, gone: null };
  }

  // The cluster builds once the pointer has settled on an image for a moment, around where it
  // settled, rather than at the edge it happened to cross on the way in.
  let pending: { key: string; timer: number } | null = null;
  const DWELL = 90;

  function check() {
    if (REDUCED.matches || !pointer) return;
    const t = targetAt(pointer.x, pointer.y);
    const cur = live();
    if (t && cur && cur.target.key === t.key) return; // same image: the cluster stays put
    if (t && pending && pending.key === t.key) return; // already about to build here
    retire(cur);
    if (pending) clearTimeout(pending.timer);
    pending = null;
    if (t) {
      pending = {
        key: t.key,
        timer: window.setTimeout(() => {
          pending = null;
          if (!pointer || destroyed) return;
          const now = targetAt(pointer.x, pointer.y);
          if (now && now.key === t.key && ready(now.img)) clusters.push(build(now, pointer.x, pointer.y));
          kick();
        }, DWELL),
      };
    }
    kick();
  }

  // ----- drawing -----

  function tag(text: string, x: number, y: number, bg = 'rgba(0,0,0,0.78)', fg = '#fff') {
    if (!text) return;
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

  const n4 = (v: number) => String(Math.max(0, Math.round(v))).padStart(4, '0');

  function cover(img: HTMLImageElement, r: { w: number; h: number }) {
    const scale = Math.max(r.w / img.naturalWidth, r.h / img.naturalHeight);
    return { scale, ox: (img.naturalWidth - r.w / scale) / 2, oy: (img.naturalHeight - r.h / scale) / 2 };
  }

  function drawBox(c: Cluster, b: Box, r: { x: number; y: number; w: number; h: number }, now: number, fade: number) {
    const age = now - b.at;
    if (age < 0) return;
    const x = r.x + b.x;
    const y = r.y + b.y;
    ctx.globalAlpha = fade;
    if (age < FLASH) {
      ctx.fillStyle = '#fff';
      ctx.globalAlpha = fade * 0.92;
      ctx.fillRect(x, y, b.w, b.h);
      ctx.globalAlpha = fade;
    } else if (b.kind === 'frame' && b.src) {
      // A real piece of the project's image, at the size it is shown, taken from one of its detailed spots.
      const img = c.target.img;
      const { scale, ox, oy } = cover(img, r);
      const sw = b.w / scale;
      const sh = b.h / scale;
      const sx = clamp(ox + b.src[0] * (r.w / scale) - sw / 2, 0, img.naturalWidth - sw);
      const sy = clamp(oy + b.src[1] * (r.h / scale) - sh / 2, 0, img.naturalHeight - sh);
      ctx.drawImage(img, sx, sy, sw, sh, x, y, b.w, b.h);
    } else if (b.tile) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(b.tile, x, y, b.w, b.h);
      ctx.imageSmoothingEnabled = true;
    } else if (b.kind === 'marks') {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '8px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let dy = 6; dy < b.h - 2; dy += 8) for (let dx = 6; dx < b.w - 2; dx += 8) ctx.fillText(b.mark ?? '×', x + dx, y + dy);
      ctx.textAlign = 'start';
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      ctx.fillRect(x, y, b.w, b.h);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.beginPath();
      ctx.moveTo(x + b.w / 2 - 3.5, y + b.h / 2 - 3.5);
      ctx.lineTo(x + b.w / 2 + 3.5, y + b.h / 2 + 3.5);
      ctx.moveTo(x + b.w / 2 + 3.5, y + b.h / 2 - 3.5);
      ctx.lineTo(x + b.w / 2 - 3.5, y + b.h / 2 + 3.5);
      ctx.stroke();
    }
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(b.w), Math.round(b.h));
    ctx.fillStyle = '#fff';
    for (const [px, py] of [[x, y], [x + b.w, y], [x, y + b.h], [x + b.w, y + b.h]]) ctx.fillRect(Math.round(px) - 1.5, Math.round(py) - 1.5, 3, 3);
    if (b.kind !== 'empty' && b.kind !== 'marks') tag(`x: ${n4((b.x / r.w) * IMAGE_W)}  y: ${n4((b.y / r.h) * IMAGE_H)}`, x, y - 15);
  }

  function drawCluster(c: Cluster, now: number): boolean {
    const fade = c.gone === null ? 1 : 1 - (now - c.gone) / FADE_OUT;
    if (fade <= 0) return false;
    const r = c.target.rect();
    const t = now - c.born;
    const cx = r.x + c.cx;
    const cy = r.y + c.cy;
    const shown = c.boxes.filter((b) => now >= b.at);

    // Orbits and reticle.
    const grow = clamp(t / 450, 0, 1);
    const e = 1 - Math.pow(1 - grow, 3);
    ctx.lineWidth = 1;
    ctx.strokeStyle = ORBIT;
    ctx.setLineDash([3, 5]);
    ctx.globalAlpha = fade * 0.75;
    for (const [rx, ry, speed, tilt] of [
      [0.36, 0.14, 1 / 9000, -0.22],
      [0.27, 0.2, -1 / 12000, 0.35],
      [0.16, 0.07, 1 / 6000, 0.1],
    ]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, r.w * rx * e, r.h * ry * e * 1.6, tilt + now * speed, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = fade;
    ctx.strokeStyle = '#fff';
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(cx + dx * 11, cy + dy * 11);
      ctx.lineTo(cx + dx * 15, cy + dy * 15);
    }
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fillRect(cx - 1, cy - 1, 2, 2);

    for (const b of c.boxes) drawBox(c, b, r, now, fade);

    // The bounding box, its typed-in title, the project's details and its size.
    if (shown.length) {
      const pad = 14;
      const x0 = Math.max(r.x + 1, r.x + Math.min(...shown.map((b) => b.x)) - pad);
      const y0 = Math.max(r.y + 50, r.y + Math.min(...shown.map((b) => b.y)) - pad);
      const x1 = Math.min(r.x + r.w - 1, r.x + Math.max(...shown.map((b) => b.x + b.w)) + pad);
      const y1 = Math.min(r.y + r.h - 1, r.y + Math.max(...shown.map((b) => b.y + b.h)) + pad);
      ctx.globalAlpha = fade;
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.strokeRect(Math.round(x0) + 0.5, Math.round(y0) + 0.5, Math.round(x1 - x0), Math.round(y1 - y0));
      const title = c.target.label.toUpperCase();
      const typed = title.slice(0, Math.ceil(clamp((t - 80) / 420, 0, 1) * title.length));
      tag(typed, x0, y0 - 48, LABEL_BG, '#000');
      if (t > 300) tag(c.target.meta, x0, y0 - 32);
      tag(`w: ${n4(((x1 - x0) / r.w) * IMAGE_W)}  h: ${n4(((y1 - y0) / r.h) * IMAGE_H)}`, x0, y0 - 16);
    }
    ctx.globalAlpha = 1;
    return true;
  }

  function frame(now: number) {
    raf = 0;
    if (destroyed) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    clusters = clusters.filter((c) => drawCluster(c, now));
    if (clusters.length) kick(); // the orbits keep turning while a cluster is up
  }

  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const r = host.getBoundingClientRect();
    pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
    check();
  };
  const onLeave = () => {
    pointer = null;
    if (pending) clearTimeout(pending.timer);
    pending = null;
    retire(live());
    kick();
  };
  const onVisibility = () => kick();

  host.addEventListener('pointermove', onMove);
  host.addEventListener('pointerenter', onMove);
  host.addEventListener('pointerleave', onLeave);
  document.addEventListener('visibilitychange', onVisibility);

  return {
    poke: () => {
      if (pointer) {
        // The pointer's place on screen is fixed while the page scrolls, so re-measure against the host.
        check();
      }
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      if (pending) clearTimeout(pending.timer);
      ro.disconnect();
      host.removeEventListener('pointermove', onMove);
      host.removeEventListener('pointerenter', onMove);
      host.removeEventListener('pointerleave', onLeave);
      document.removeEventListener('visibilitychange', onVisibility);
    },
  };
}

/** Project pages: the cover gets the same tracking when the pointer is over it. */
export function initCoverTrackers(): Array<() => void> {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-tracker]')).flatMap((host) => {
    const canvas = host.querySelector('canvas');
    const img = host.querySelector('img');
    if (!canvas || !img) return [];
    const target: Target = {
      key: 'cover',
      img,
      label: host.dataset.trackerLabel ?? '',
      meta: host.dataset.trackerMeta ?? '',
      rect: () => ({ x: 0, y: 0, w: host.clientWidth, h: host.clientHeight }),
    };
    const tracker = createTracker(host, canvas, () => target);
    return [() => tracker.destroy()];
  });
}
