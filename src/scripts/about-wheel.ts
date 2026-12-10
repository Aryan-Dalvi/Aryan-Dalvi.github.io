/**
 * "About me": a ring of photos that turns slowly in 3D (after the photo wheel on iverson.inc/work/hike),
 * with a few lines in its hollow middle. MOCK-UP.
 *
 * - The ring turns on its own, about once every 40 s. Scrolling past nudges it along, and it can be
 *   grabbed and spun with the pointer; it glides back to its own pace after a throw.
 * - Pointing at a photo slows the ring (it keeps cycling, gently), and the photos either side of it
 *   slide away along the ring to give it room, the nearest most, easing back once the pointer moves on.
 *   The photo itself comes forward a little with its caption, and the rest dim slightly. Clicking it
 *   (it sinks and springs back) opens it large; arrows / keys step through.
 * - Tiles further back are drawn a little darker, so the ring reads as round.
 * - All motion runs off requestAnimationFrame time (no CSS transitions), so it stays smooth and can be
 *   recorded frame by frame. It sleeps while the section is off screen.
 * - Reduced motion: no turning or entrance; the ring sits still and can still be dragged.
 */

export interface WheelPhoto {
  id: string;
  aspect: number; // width / height of the tile
  caption: string;
  tile: string;
  large: string;
  largeSize: [number, number];
}

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const ease = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 4);
const easeInOut = (t: number) => {
  t = clamp(t, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
/** Exponential smoothing that is the same at any frame rate. */
const follow = (from: number, to: number, rate: number, dt: number) => to + (from - to) * Math.exp(-rate * dt);

const BASE_SPEED = TAU / 40; // rad/s: one turn in 40 s
const TILT_X = 10; // deg: the ring leans back a little...
const TILT_Y = -20; // ...and turns so its right side comes forward
const BLADE = 32; // deg: every photo turned the same way, so neighbours overlap like louvres
const PERSPECTIVE = 1500;
const HOVER_SCALE = 1.06; // the pointed-at photo grows this much...
const SPACE = 14; // ...and keeps this many px of clear space either side
const FALLOFF = [1, 0.62, 0.34, 0.16, 0.06]; // how far the 1st, 2nd... neighbours move, of the 1st's push

export function initAboutWheel(root: HTMLElement, photos: WheelPhoto[]) {
  const stage = root.querySelector<HTMLElement>('[data-wheel-stage]')!;
  const ring = root.querySelector<HTMLElement>('[data-wheel-ring]')!;
  const viewer = root.querySelector<HTMLElement>('[data-viewer]')!;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 24 tiles: his 12 photos twice, in their own colours (his pick). The second round is shuffled so the
  // two copies sit 9-11 places apart (never side by side, never exactly opposite), and the two wide
  // photos never touch.
  const order = photos.map((_, i) => i); // one of each

  type Tile = {
    el: HTMLButtonElement;
    img: HTMLImageElement;
    shade: HTMLElement;
    p: number;
    a0: number; // its place round the ring, radians
    w: number;
    h: number;
    lift: number;
    push: number; // px along the ring, making room for a pointed-at neighbour
    press: number; // seconds since it was pressed, or -1
    z: number; // depth toward the viewer, this frame
  };

  const tiles: Tile[] = [];
  const frag = document.createDocumentFragment();
  order.forEach((p, i) => {
    const ph = photos[p];
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'wheel__tile';
    el.setAttribute('aria-label', ph.caption ? `Open photo: ${ph.caption}` : `Open photo ${p + 1} of ${photos.length}`);
    el.dataset.i = String(i);
    // Lazy: the ring is far down the page, so its photos no longer compete with the first screen's.
    el.innerHTML = `<img class="wheel__img" alt="" loading="lazy" decoding="async" draggable="false">
      <span class="wheel__shade"></span>`;
    const img = el.querySelector('img')!;
    img.src = ph.tile;
    if (i >= photos.length) el.tabIndex = -1; // one tab stop per photo
    frag.appendChild(el);
    tiles.push({ el, img, shade: el.querySelector('.wheel__shade')!, p, a0: 0, w: 0, h: 0, lift: 0, push: 0, press: -1, z: 0 });
  });
  ring.appendChild(frag);
  // Lazy at first, so the first screen loads on its own; once the page has settled they are fetched
  // anyway, so a jump straight here from the menu finds them ready.
  const fetchTiles = () => tiles.forEach((t) => (t.img.loading = 'eager'));
  const whenIdle = () =>
    'requestIdleCallback' in window ? requestIdleCallback(fetchTiles, { timeout: 3000 }) : setTimeout(fetchTiles, 1500);
  if (document.readyState === 'complete') whenIdle();
  else window.addEventListener('load', whenIdle, { once: true });

  // The caption of the photo in front: one flat pill over the ring (inside the 3D ring a neighbouring
  // photo could hide it), placed from where that photo was drawn last frame.
  const pill = document.createElement('span');
  pill.className = 'wheel__pill';
  pill.setAttribute('aria-hidden', 'true');
  stage.appendChild(pill);
  let pillOf: Tile | null = null;

  // ---------- Size: radius and tiles from the stage ----------
  let R = 300;
  let cx = 0;
  let cy = 0;
  const layout = () => {
    const r = stage.getBoundingClientRect();
    const narrow = r.width < 720;
    R = narrow ? r.width * 0.34 : Math.min(r.width * 0.33, r.height * 0.385);
    const h = R * 0.58; // one copy of each photo: big enough to close the ring
    let total = 0;
    for (const t of tiles) {
      t.h = h;
      t.w = h * photos[t.p].aspect;
      t.el.style.width = `${t.w}px`;
      t.el.style.height = `${t.h}px`;
      total += t.w;
    }
    // Space them by width, so the overlap is even all the way round.
    let acc = 0;
    for (const t of tiles) {
      t.a0 = ((acc + t.w / 2) / total) * TAU;
      acc += t.w;
    }
    stage.style.setProperty('--ring-r', `${R}px`);
  };
  layout();
  new ResizeObserver(layout).observe(stage);

  // ---------- State ----------
  let phi = -Math.PI / 2;
  let speed = reduced ? 0 : BASE_SPEED; // rad/s, eased toward its target
  let throwV = 0; // extra rad/s from a throw, fading out
  let scrollV = 0; // extra rad/s from scrolling past
  let hovered: Tile | null = null; // the photo pointed at (or focused), this frame
  let focused: Tile | null = null; // keyboard focus
  let pointer: { x: number; y: number } | null = null; // last pointer position over the stage
  let lostAt = -1; // when the pointer last slipped off the hovered photo (a short grace keeps it)
  let dimAll = 0; // eased 0..1: the other photos dim while one is pointed at
  let tiltX = TILT_X;
  let tiltY = TILT_Y;
  let px = 0; // pointer over the stage, -1..1
  let py = 0;
  let inView = false;
  let shownAt = -1; // entrance start time
  let lastT = 0;
  let lastScroll = window.scrollY;
  let open = -1; // photo open in the viewer, or -1

  // ---------- Pointer: hover, drag to spin, click to open ----------
  let drag: null | { id: number; x0: number; y0: number; a: number; moved: boolean; tile: Tile | null; t: number; v: number } = null;
  let pressed: Tile | null = null; // the photo the last press began on
  let spun = false; // the last press turned into a spin, so its click opens nothing
  const angleAt = (x: number, y: number) => Math.atan2(y - cy, x - cx);

  stage.addEventListener('pointermove', (e) => {
    pointer = { x: e.clientX, y: e.clientY };
    const r = stage.getBoundingClientRect();
    px = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
    py = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 6) {
      drag.moved = true;
      stage.setPointerCapture(e.pointerId);
      root.classList.add('is-dragging');
      hovered = null;
    }
    if (drag.moved) {
      const a = angleAt(e.clientX, e.clientY);
      let d = a - drag.a;
      if (d > Math.PI) d -= TAU;
      if (d < -Math.PI) d += TAU;
      // Near the middle the angle swings wildly; weight it down there.
      const dist = Math.hypot(e.clientX - cx, e.clientY - cy);
      d *= clamp(dist / (R * 0.6), 0, 1);
      phi += d;
      const now = performance.now();
      const dt = Math.max(1, now - drag.t) / 1000;
      drag.v = drag.v * 0.6 + (d / dt) * 0.4;
      drag.t = now;
      drag.a = a;
    }
  });
  stage.addEventListener('pointerdown', (e) => {
    pressed = null;
    spun = false;
    if (e.button !== 0 || (e.target as HTMLElement).closest('a')) return;
    const tileEl = (e.target as HTMLElement).closest<HTMLButtonElement>('.wheel__tile');
    const tile = tileEl ? tiles[Number(tileEl.dataset.i)] : null;
    if (tile) tile.press = 0;
    pressed = tile;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, a: angleAt(e.clientX, e.clientY), moved: false, tile, t: performance.now(), v: 0 };
  });
  const endDrag = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag;
    drag = null;
    root.classList.remove('is-dragging');
    if (d.moved) {
      spun = true;
      throwV = clamp(d.v, -TAU * 1.2, TAU * 1.2) - BASE_SPEED * 0.5;
      if (d.tile) d.tile.press = -1;
    }
  };
  // A photo opens on the click, not on pointerup: on touch screens the click that follows a tap
  // would otherwise land on the viewer pointerup had just opened, and close it again at once.
  stage.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLButtonElement>('.wheel__tile');
    // The press's own photo, even if the turning ring slid another one under the pointer meanwhile.
    const t = pressed ?? (target ? tiles[Number(target.dataset.i)] : null);
    const wasSpin = spun;
    pressed = null;
    spun = false;
    if (t && !wasSpin) openViewer(t.p, t);
  });
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('pointerleave', () => {
    px = 0;
    py = 0;
    pointer = null;
  });
  // Which photo is under the pointer is checked every frame (below), not on enter/leave, because the
  // photos move under a still pointer as the ring turns.
  for (const t of tiles) {
    t.el.addEventListener('focus', () => (focused = t));
    t.el.addEventListener('blur', () => focused === t && (focused = null));
    t.el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        t.press = 0;
        openViewer(t.p, t);
      }
    });
  }

  // ---------- Viewer ----------
  const vImg = viewer.querySelector<HTMLImageElement>('[data-viewer-img]')!;
  const vCap = viewer.querySelector<HTMLElement>('[data-viewer-cap]')!;
  const vCount = viewer.querySelector<HTMLElement>('[data-viewer-count]')!;
  const vBack = viewer.querySelector<HTMLElement>('[data-viewer-backdrop]')!;
  const vChrome = viewer.querySelectorAll<HTMLElement>('[data-viewer-chrome]');
  let vAnim: null | { from: DOMRect | null; t0: number; dir: 1 | -1; swap?: number } = null;
  let lastFocus: HTMLElement | null = null;

  const fitRect = (p: number) => {
    const [w, h] = photos[p].largeSize;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const s = Math.min((vw * 0.8) / w, (vh * 0.72) / h, 1.6);
    const W = w * s;
    const H = h * s;
    return { x: (vw - W) / 2, y: (vh - H) / 2 - vh * 0.02, w: W, h: H };
  };
  const fill = (p: number) => {
    vImg.src = photos[p].large;
    vCap.textContent = photos[p].caption;
    vCount.textContent = `${p + 1} / ${photos.length}`;
    const f = fitRect(p);
    Object.assign(vImg.style, { left: `${f.x}px`, top: `${f.y}px`, width: `${f.w}px`, height: `${f.h}px` });
    viewer.style.setProperty('--cap-top', `${f.y + f.h + 14}px`);
    viewer.style.setProperty('--cap-left', `${f.x}px`);
    viewer.style.setProperty('--cap-w', `${f.w}px`);
  };
  function openViewer(p: number, from: Tile) {
    if (open >= 0) return;
    open = p;
    lastFocus = document.activeElement as HTMLElement;
    fill(p);
    viewer.hidden = false;
    root.classList.add('is-viewing');
    vAnim = { from: from.el.getBoundingClientRect(), t0: -1, dir: 1 };
    viewer.querySelector<HTMLElement>('[data-viewer-close]')!.focus({ preventScroll: true });
  }
  function closeViewer() {
    if (open < 0 || vAnim?.dir === -1) return;
    // Fly back to a tile of the same photo, the one nearest the front.
    let best: Tile | null = null;
    let bz = -Infinity;
    for (const t of tiles) if (t.p === open && t.z > bz) ((bz = t.z), (best = t));
    vAnim = { from: best ? best.el.getBoundingClientRect() : null, t0: -1, dir: -1 };
  }
  const step = (d: number) => {
    if (open < 0 || vAnim) return;
    const p = (open + d + photos.length) % photos.length;
    vAnim = { from: null, t0: -1, dir: 1, swap: p };
  };
  viewer.querySelector('[data-viewer-close]')!.addEventListener('click', closeViewer);
  vBack.addEventListener('click', closeViewer);
  viewer.querySelector('[data-viewer-prev]')!.addEventListener('click', () => step(-1));
  viewer.querySelector('[data-viewer-next]')!.addEventListener('click', () => step(1));
  // Nothing behind the open photo scrolls.
  viewer.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
  viewer.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  const SCROLL_KEYS = ['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'];
  window.addEventListener('keydown', (e) => {
    if (open < 0) return;
    if (e.key === 'Escape') closeViewer();
    if (e.key === 'ArrowRight') step(1);
    if (e.key === 'ArrowLeft') step(-1);
    // The page behind stays put: no scrolling by keys (Space still presses a focused button).
    if (SCROLL_KEYS.includes(e.key) || (e.key === ' ' && !(e.target as HTMLElement).closest?.('button'))) e.preventDefault();
    // Tab goes round the viewer's own buttons instead of wandering off into the page.
    if (e.key === 'Tab') {
      const btns = [...viewer.querySelectorAll<HTMLElement>('button')];
      const i = btns.indexOf(document.activeElement as HTMLElement);
      const next = btns[(i + (e.shiftKey ? -1 : 1) + btns.length) % btns.length];
      e.preventDefault();
      next?.focus({ preventScroll: true });
    }
  });

  const drawViewer = (t: number) => {
    if (!vAnim) return;
    if (vAnim.t0 < 0) vAnim.t0 = t;
    const el = (t - vAnim.t0) / 1000;
    if (vAnim.swap !== undefined) {
      // Next / previous: a quick cross-fade with a small slide.
      const k = el / 0.42;
      if (k < 0.5) {
        vImg.style.opacity = String(1 - easeInOut(k * 2));
      } else {
        if (open !== vAnim.swap) {
          open = vAnim.swap;
          fill(open);
        }
        vImg.style.opacity = String(easeInOut((k - 0.5) * 2));
      }
      vImg.style.transform = '';
      if (k >= 1) {
        vImg.style.opacity = '1';
        vAnim = null;
      }
      return;
    }
    const dur = vAnim.dir === 1 ? 0.62 : 0.5;
    const k = clamp(el / dur, 0, 1);
    const e = vAnim.dir === 1 ? ease(k) : easeInOut(k);
    const amt = vAnim.dir === 1 ? e : 1 - e; // 1 = fully open
    const f = fitRect(open);
    const from = vAnim.from;
    if (from) {
      const sx = from.width / f.w;
      const sy = from.height / f.h;
      const s = Math.min(sx, sy) + (1 - Math.min(sx, sy)) * amt;
      const fx = from.left + from.width / 2 - (f.x + f.w / 2);
      const fy = from.top + from.height / 2 - (f.y + f.h / 2);
      vImg.style.transform = `translate(${fx * (1 - amt)}px, ${fy * (1 - amt)}px) scale(${s})`;
      vImg.style.opacity = '1';
    } else {
      vImg.style.transform = `scale(${0.94 + 0.06 * amt})`;
      vImg.style.opacity = String(amt);
    }
    vBack.style.opacity = String(amt);
    const chrome = clamp((amt - 0.55) / 0.45, 0, 1);
    vChrome.forEach((c) => (c.style.opacity = String(chrome)));
    if (k >= 1) {
      vAnim = null;
      if (amt === 0) {
        open = -1;
        viewer.hidden = true;
        root.classList.remove('is-viewing');
        lastFocus?.focus({ preventScroll: true });
      }
    }
  };

  // ---------- When it is on screen ----------
  new IntersectionObserver(
    ([entry]) => {
      inView = entry.isIntersecting;
      if (inView && shownAt < 0 && entry.intersectionRatio > 0.15) shownAt = -2; // start on next frame
      if (inView) start();
    },
    { threshold: [0, 0.15, 0.3] },
  ).observe(stage);

  // ---------- Frame ----------
  let raf = 0;
  const start = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };
  const ringMatrix = (ax: number, ay: number) => {
    const a = (ax * Math.PI) / 180;
    const b = (ay * Math.PI) / 180;
    return { sa: Math.sin(a), ca: Math.cos(a), sb: Math.sin(b), cb: Math.cos(b) };
  };

  function frame(t: number) {
    raf = 0;
    const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 1 / 60;
    lastT = t;

    const r = stage.getBoundingClientRect();
    cx = r.left + r.width / 2;
    cy = r.top + r.height / 2;
    // The most lifted photo, and where it is on screen (read now, before this frame writes anything).
    let top: Tile | null = null;
    for (const tl of tiles) if (tl.lift > 0.01 && (!top || tl.lift > top.lift)) top = tl;
    const topRect = top?.el.getBoundingClientRect();
    const pillW = pill.offsetWidth;
    const pillH = pill.offsetHeight;

    // The photo under the pointer (read before this frame writes anything, so it costs no extra layout).
    if (drag?.moved || open >= 0) {
      hovered = null;
    } else if (pointer) {
      const hit = document.elementFromPoint(pointer.x, pointer.y)?.closest<HTMLElement>('.wheel__tile');
      const under = hit && ring.contains(hit) ? tiles[Number(hit.dataset.i)] : null;
      if (under) {
        hovered = under;
        lostAt = -1;
      } else if (hovered) {
        // Slipped into a gap: hold on briefly so the space doesn't snap shut and open again.
        if (lostAt < 0) lostAt = t;
        if (t - lostAt > 160) hovered = null;
      }
    } else {
      hovered = focused;
    }

    // Entrance: the photos open out from the middle one after another as the section arrives.
    if (shownAt === -2) shownAt = t;
    const since = shownAt >= 0 ? (t - shownAt) / 1000 : reduced ? 99 : -1;

    // Speed: own pace, slowed right down while a photo is pointed at or open, plus throw and scroll.
    const ds = window.scrollY - lastScroll;
    lastScroll = window.scrollY;
    if (!reduced) scrollV = follow(scrollV, clamp(ds / Math.max(dt, 1 / 120), -3000, 3000) * 0.0009, 6, dt);
    const calm = open >= 0 ? 0.08 : hovered ? 0.35 : 1;
    const target = reduced ? 0 : BASE_SPEED * calm;
    speed = follow(speed, target, 3, dt);
    throwV = follow(throwV, 0, 1.1, dt);
    if (!drag?.moved) phi += (speed + throwV + scrollV * calm) * dt;

    // The ring leans toward the pointer a touch.
    const tx = TILT_X + (reduced ? 0 : -py * 4);
    const ty = TILT_Y + (reduced ? 0 : px * 6);
    tiltX = follow(tiltX, tx, 3, dt);
    tiltY = follow(tiltY, ty, 3, dt);
    ring.style.transform = `translate(-50%, -50%) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`;

    const m = ringMatrix(tiltX, tiltY);

    // Room for the pointed-at photo: its neighbours slide away along the ring, the nearest just clear of
    // it, the next ones less, so the ring parts smoothly instead of one photo jumping.
    const N = tiles.length;
    const targets = new Array<number>(N).fill(0);
    if (hovered) {
      const k = tiles.indexOf(hovered);
      const ak = hovered.a0 + phi + hovered.push / R;
      // A photo's half-extent along the ring at this point: its width at the top and bottom of the ring,
      // its height at the sides.
      const ext = (tl: Tile, blade: number, sc: number) =>
        (Math.abs(Math.sin(ak)) * tl.w * Math.cos((blade * Math.PI) / 180) + Math.abs(Math.cos(ak)) * tl.h) * sc / 2;
      const mine = ext(hovered, BLADE * 0.3, HOVER_SCALE);
      for (const side of [1, -1]) {
        const n = tiles[(k + side + N) % N];
        let gap = (n.a0 - hovered.a0) * side;
        if (gap < 0) gap += TAU;
        const need = Math.max(0, mine + ext(n, BLADE, 1) + SPACE - gap * R);
        for (let r = 1; r < FALLOFF.length + 1; r++) targets[(k + side * r + N * 2) % N] = side * need * FALLOFF[r - 1];
      }
    }
    dimAll = reduced ? (hovered ? 1 : 0) : follow(dimAll, hovered ? 1 : 0, 6, dt);

    for (let i = 0; i < tiles.length; i++) {
      const tl = tiles[i];
      tl.push = reduced ? targets[i] : follow(tl.push, targets[i], 7, dt);
      const a = tl.a0 + phi + tl.push / R;
      // Entrance, staggered round the ring.
      const k = since < 0 ? 0 : reduced ? 1 : ease((since - i * 0.035) / 0.9);
      const rr = R * (0.82 + 0.18 * k);
      const x = Math.cos(a) * rr;
      const y = Math.sin(a) * rr;
      // Depth toward the viewer after the ring's tilt (for shading and for picking the front tile).
      const z = y * m.sa - x * m.sb * m.ca;
      tl.z = z;

      const want = hovered === tl ? 1 : 0;
      tl.lift = reduced ? want : follow(tl.lift, want, 9, dt);

      // Press bounce: sinks over 80 ms, then springs back (scale 1 - .04 e^-9d cos 22d).
      let press = 1;
      if (tl.press >= 0) {
        tl.press += dt;
        const pt = tl.press;
        press = pt < 0.08 ? 1 - 0.04 * (pt / 0.08) : 1 - 0.04 * Math.exp(-9 * (pt - 0.08)) * Math.cos(22 * (pt - 0.08));
        if (pt > 1.2) tl.press = -1;
      }
      const s = (0.9 + 0.1 * k) * (1 + (HOVER_SCALE - 1) * tl.lift) * press;
      const blade = BLADE * (1 - tl.lift * 0.7);
      tl.el.style.transform =
        `translate3d(${x - tl.w / 2}px, ${y - tl.h / 2}px, ${tl.lift * 50}px) rotateY(${blade}deg) scale(${s})`;
      tl.el.style.opacity = String(k);
      const shade = (clamp(0.5 - z / (R * 1.1), 0, 1) * 0.45 + 0.12 * dimAll) * (1 - tl.lift);
      tl.shade.style.opacity = String(shade);
    }

    // Caption pill: under the photo; over it on the lower part of the ring (so it sits in the hollow) or
    // when it would run off the bottom of the screen.
    if (top && topRect) {
      if (pillOf !== top) {
        pillOf = top;
        pill.textContent = photos[top.p].caption;
      }
      const c = photos[top.p].caption ? clamp((top.lift - 0.35) / 0.65, 0, 1) : 0;
      const floor = Math.min(window.innerHeight, r.bottom) - 8;
      const above = Math.sin(top.a0 + phi + top.push / R) > 0.45 || topRect.bottom + 10 + pillH > floor;
      const left = clamp(topRect.left, r.left + 8, r.right - pillW - 8) - r.left;
      const y = (above ? topRect.top - 10 - pillH : topRect.bottom + 10) - r.top;
      pill.style.opacity = String(c);
      pill.style.transform = `translate3d(${left}px, ${y + (1 - c) * (above ? 6 : -6)}px, 0)`;
    } else if (pillOf) {
      pillOf = null;
      pill.style.opacity = '0';
    }

    drawViewer(t);

    if (inView || vAnim || open >= 0) start();
  }

  start();
}
