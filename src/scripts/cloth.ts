/**
 * Flowy project cards, after orchestrated.nl: each card's picture is drawn on a soft sheet (WebGL)
 * that the pointer pushes ripples through, and that flexes as the page scrolls, its edges lagging
 * a little behind the middle. Folds catch a soft light from the top left.
 *
 * Only the picture and clip move to the sheet; the card's sheen, scrim, link and pill stay as they
 * are in the DOM on top. Without WebGL, on narrow or touch screens, or with reduced motion, the card
 * stays the plain DOM picture.
 */

const NX = 46; // vertices across
const NY = 38; // vertices down
const MARGIN = 44; // px of canvas round the card so edges can ripple outwards
const PERSP = 1400; // px, like the card's CSS perspective

const VERT = `
attribute vec2 aGrid;
attribute vec3 aOff;
attribute vec3 aNorm;
uniform mediump vec2 uCard;
uniform vec2 uCanvas;
varying vec2 vUv;
varying vec3 vNorm;
void main() {
  vec3 p = vec3((aGrid.x - 0.5) * uCard.x + aOff.x, (aGrid.y - 0.5) * uCard.y + aOff.y, aOff.z);
  float s = ${PERSP.toFixed(1)} / (${PERSP.toFixed(1)} - p.z);
  gl_Position = vec4(p.x * s / (uCanvas.x * 0.5), -p.y * s / (uCanvas.y * 0.5), 0.0, 1.0);
  vUv = aGrid;
  vNorm = aNorm;
}`;

const FRAG = `
precision mediump float;
varying vec2 vUv;
varying vec3 vNorm;
uniform sampler2D uStill;
uniform sampler2D uClip;
uniform mediump vec2 uCard;
uniform vec2 uStillSize;
uniform vec2 uClipSize;
uniform float uMix;
uniform float uZoom;
uniform vec2 uShift;
uniform float uContain;
uniform vec3 uBack;
uniform float uRadius;

vec2 fit(vec2 uv, vec2 tex) {
  float ca = uCard.x / uCard.y;
  float ta = tex.x / tex.y;
  vec2 k = vec2(1.0);
  if (uContain > 0.5) {
    if (ta > ca) k.y = ta / ca; else k.x = ca / ta;
  } else {
    if (ta > ca) k.x = ca / ta; else k.y = ta / ca;
  }
  return 0.5 + (uv - 0.5) * k;
}

vec4 pick(sampler2D t, vec2 size, vec2 uv) {
  vec2 q = fit(0.5 + (uv - 0.5) / uZoom + uShift, size);
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return vec4(uBack, 1.0);
  return texture2D(t, q);
}

void main() {
  // rounded corners, in card pixels, with a pixel of anti-aliasing
  vec2 p = (vUv - 0.5) * uCard;
  vec2 d = abs(p) - (uCard * 0.5 - uRadius);
  float dist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - uRadius;
  float a = clamp(0.5 - dist, 0.0, 1.0);
  if (a <= 0.0) discard;

  vec3 col = pick(uStill, uStillSize, vUv).rgb;
  if (uMix > 0.001) col = mix(col, pick(uClip, uClipSize, vUv).rgb, uMix);

  // soft fold light from the top left: lighter where the sheet faces it, darker where it turns away
  vec3 n = normalize(vNorm);
  vec3 l = normalize(vec3(-0.35, -0.55, 1.0));
  float shade = dot(n, l) - l.z;
  col *= 1.0 + shade * 0.9;
  col += max(shade, 0.0) * 0.12;
  gl_FragColor = vec4(col * a, a);
}`;

type Cloth = {
  card: HTMLElement;
  step(ticks: number): boolean; // runs `ticks` fixed 60 Hz steps; true while it still needs frames
  draw(): void;
  poke(x: number, y: number, speed: number): void;
  visible: boolean;
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader');
  return s;
}

function makeTexture(gl: WebGLRenderingContext) {
  const t = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
  return t;
}

let scrollBend = 0; // shared: how far the page is being flung, in px a frame (smoothed)

function makeCloth(row: HTMLElement, tilt: HTMLElement): Cloth | null {
  const still = tilt.querySelector<HTMLImageElement>('.work__still');
  const video = tilt.querySelector<HTMLVideoElement>('.work__video');
  const media = tilt.querySelector<HTMLElement>('.work__media');
  if (!still || !media) return null;

  const canvas = document.createElement('canvas');
  canvas.className = 'work__cloth';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true });
  if (!gl) return null;

  let prog: WebGLProgram;
  try {
    prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  } catch {
    return null;
  }
  gl.useProgram(prog);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  // grid, indices
  const N = NX * NY;
  const grid = new Float32Array(N * 2);
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    grid[(j * NX + i) * 2] = i / (NX - 1);
    grid[(j * NX + i) * 2 + 1] = j / (NY - 1);
  }
  const idx = new Uint16Array((NX - 1) * (NY - 1) * 6);
  let k = 0;
  for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const a = j * NX + i, b = a + 1, c = a + NX, d = c + 1;
    idx.set([a, b, c, b, d, c], k);
    k += 6;
  }
  const buf = (data: Float32Array, name: string, size: number, usage: number) => {
    const b = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    const loc = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    return b;
  };
  buf(grid, 'aGrid', 2, gl.STATIC_DRAW);
  const off = new Float32Array(N * 3);
  const norm = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) norm[i * 3 + 2] = 1;
  const offBuf = buf(off, 'aOff', 3, gl.DYNAMIC_DRAW);
  const normBuf = buf(norm, 'aNorm', 3, gl.DYNAMIC_DRAW);
  const ib = gl.createBuffer()!;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

  const U = (n: string) => gl.getUniformLocation(prog, n);
  const uCard = U('uCard'), uCanvas = U('uCanvas'), uStillSize = U('uStillSize'), uClipSize = U('uClipSize');
  const uMix = U('uMix'), uZoom = U('uZoom'), uShift = U('uShift'), uContain = U('uContain');
  const uBack = U('uBack'), uRadius = U('uRadius');
  gl.uniform1i(U('uStill'), 0);
  gl.uniform1i(U('uClip'), 1);
  const contain = media.classList.contains('work__media--contain');
  gl.uniform1f(uContain, contain ? 1 : 0);
  gl.uniform3f(uBack, 0, 0, 0);
  gl.uniform1f(uRadius, 12);

  const stillTex = makeTexture(gl);
  const clipTex = makeTexture(gl);
  let stillReady = false;
  let stillSize = [1, 1];
  let clipSize = [16, 10];

  // simulation state
  const h = new Float32Array(N); // height, px towards the viewer
  const v = new Float32Array(N);
  // drag: the cloth near the pointer is pulled a few px along with it, then eases back
  const dragX = new Float32Array(N);
  const dragY = new Float32Array(N);
  let lastPoke = { x: 0, y: 0, t: 0 };
  let bend = 0, bendV = 0;
  let zoom = 1, shiftX = 0, shiftY = 0, mixv = 0;
  let w = 0, hh = 0;

  const size = () => {
    w = tilt.offsetWidth;
    hh = tilt.offsetHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = w + MARGIN * 2, H = hh + MARGIN * 2;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uCard, w, hh);
    gl.uniform2f(uCanvas, W, H);
  };

  const loadStill = () => {
    if (!still.complete || !still.naturalWidth) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, stillTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, still);
    stillSize = [still.naturalWidth, still.naturalHeight];
    stillReady = true;
    tilt.classList.add('has-cloth');
    cloth.draw();
  };

  const cloth: Cloth = {
    card: tilt,
    visible: false,
    poke(x, y, speed) {
      // A broad, soft push under the pointer, like orchestrated.nl's sheets: no small ripples,
      // just a gentle bulge and a slight pull along the way the pointer moves.
      const s = clamp(speed, 0, 3);
      const now = performance.now();
      let mx = (x - lastPoke.x) * w, my = (y - lastPoke.y) * hh;
      const m = Math.hypot(mx, my);
      const gap = now - lastPoke.t;
      // no direction for the first move onto the card, or after a pause
      if (gap > 120 || m < 0.5) mx = my = 0;
      else (mx /= m), (my /= m);
      lastPoke = { x, y, t: now };
      // scaled by the time since the last move, so fast-reporting mice don't push harder
      const k = s * (gap > 120 ? 1 : clamp(gap, 4, 33) / 16.7);
      if (k < 0.02) return;
      const aspect = w / Math.max(1, hh);
      const push = k * 0.22, pull = k * 0.45;
      for (let j = 0; j < NY; j++) {
        const gy = (j / (NY - 1) - y) / aspect;
        for (let i = 0; i < NX; i++) {
          const gx = i / (NX - 1) - x;
          const d2 = gx * gx + gy * gy;
          const n = j * NX + i;
          v[n] -= push * Math.exp(-d2 / 0.0625); // sigma 0.25 of the card
          const g = pull * Math.exp(-d2 / 0.09); // sigma 0.3
          dragX[n] += mx * g;
          dragY[n] += my * g;
        }
      }
    },
    step(ticks) {
      const open = row.classList.contains('is-open');
      const playing = row.classList.contains('is-playing') && !!video && video.readyState >= 2;
      const zt = open && !playing ? 1.07 : 1;
      let energy = 0;
      for (let t = 0; t < ticks; t++) {
        // ripples: a damped wave on the sheet, with a gentle pull back to flat
        energy = 0;
        for (let j = 0; j < NY; j++) {
          for (let i = 0; i < NX; i++) {
            const n = j * NX + i;
            const l = h[i > 0 ? n - 1 : n], r = h[i < NX - 1 ? n + 1 : n];
            const u = h[j > 0 ? n - NX : n], d = h[j < NY - 1 ? n + NX : n];
            v[n] += 0.2 * (l + r + u + d - 4 * h[n]) - 0.05 * h[n];
            v[n] *= 0.88; // heavily damped, so it settles instead of shaking
          }
        }
        for (let n = 0; n < N; n++) {
          h[n] = clamp(h[n] + v[n], -34, 34);
          dragX[n] *= 0.92;
          dragY[n] *= 0.92;
          energy += Math.abs(h[n]) + Math.abs(v[n]) + Math.abs(dragX[n]) + Math.abs(dragY[n]);
        }
        // scroll flex: a spring towards the page's fling, so it overshoots a touch and settles
        bendV += (clamp(scrollBend, -26, 26) - bend) * 0.09;
        bendV *= 0.8;
        bend += bendV;

        // the still drifts in slowly while open with no clip, like the DOM version did
        const rate = open ? 0.006 : 0.06;
        zoom += (zt - zoom) * rate;
        shiftX += ((open && !playing ? 0.012 : 0) - shiftX) * rate;
        shiftY += ((open && !playing ? 0.01 : 0) - shiftY) * rate;
        mixv += ((playing ? 1 : 0) - mixv) * 0.12;
      }

      if (playing && video) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, clipTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
        clipSize = [video.videoWidth || 16, video.videoHeight || 10];
      }
      return (
        energy / N > 0.02 ||
        Math.abs(bend) > 0.05 ||
        Math.abs(bendV) > 0.02 ||
        Math.abs(zoom - zt) > 0.0005 ||
        Math.abs(mixv - (playing ? 1 : 0)) > 0.002 ||
        playing
      );
    },
    draw() {
      if (!stillReady) return;
      const cw = w / (NX - 1), ch = hh / (NY - 1);
      for (let j = 0; j < NY; j++) {
        const fy = (j / (NY - 1)) * 2 - 1;
        for (let i = 0; i < NX; i++) {
          const n = j * NX + i;
          const fx = (i / (NX - 1)) * 2 - 1;
          const l = h[i > 0 ? n - 1 : n], r = h[i < NX - 1 ? n + 1 : n];
          const u = h[j > 0 ? n - NX : n], d = h[j < NY - 1 ? n + NX : n];
          // the sheet gathers a little towards its folds and follows the pointer's pull, so the edges flex
          off[n * 3] = (-(r - l) / (2 * cw)) * 5 + dragX[n];
          // scroll flex: the sides trail the middle, and the middle bows out towards the viewer
          off[n * 3 + 1] = (-(d - u) / (2 * ch)) * 5 + dragY[n] + bend * fx * fx * 0.55;
          off[n * 3 + 2] = h[n] + Math.abs(bend) * (1 - fx * fx) * (1 - fy * fy) * 0.35;
        }
      }
      // normals from the final surface, for the fold light
      for (let j = 0; j < NY; j++) {
        for (let i = 0; i < NX; i++) {
          const n = j * NX + i;
          const zl = off[(i > 0 ? n - 1 : n) * 3 + 2], zr = off[(i < NX - 1 ? n + 1 : n) * 3 + 2];
          const zu = off[(j > 0 ? n - NX : n) * 3 + 2], zd = off[(j < NY - 1 ? n + NX : n) * 3 + 2];
          const nx = -(zr - zl) / (2 * cw), ny = -(zd - zu) / (2 * ch);
          const L = Math.hypot(nx, ny, 1);
          norm[n * 3] = nx / L;
          norm[n * 3 + 1] = ny / L;
          norm[n * 3 + 2] = 1 / L;
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, offBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, off);
      gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, norm);
      gl.uniform2f(uStillSize, stillSize[0], stillSize[1]);
      gl.uniform2f(uClipSize, clipSize[0], clipSize[1]);
      gl.uniform1f(uMix, mixv);
      gl.uniform1f(uZoom, zoom);
      gl.uniform2f(uShift, shiftX, shiftY);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, stillTex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, clipTex);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0);
    },
  };

  tilt.prepend(canvas);
  size();
  new ResizeObserver(() => {
    size();
    cloth.draw();
  }).observe(tilt);
  if (still.complete && still.naturalWidth) loadStill();
  else still.addEventListener('load', loadStill, { once: true });
  // lazy images only load near the screen; ask for it now so the sheet has its picture
  still.loading = 'eager';
  return cloth;
}

/** Sets up the sheets. Returns a poke(row, x, y, speed) the row's pointer handler calls. */
export function initCloth(rows: HTMLElement[]) {
  const cloths = new Map<HTMLElement, Cloth>();
  for (const row of rows) {
    const tilt = row.querySelector<HTMLElement>('[data-work-tilt]');
    if (!tilt) continue;
    const c = makeCloth(row, tilt);
    if (c) cloths.set(row, c);
  }
  if (!cloths.size) return () => {};

  // the sheet steps at a fixed 60 Hz, so it moves the same on 60, 120 and 144 Hz screens
  const TICK = 1000 / 60;
  let raf = 0, last = 0, acc = 0;
  const live = new Set<Cloth>();
  const frame = (now: number) => {
    raf = 0;
    acc += last ? Math.min(now - last, 70) : TICK;
    last = now;
    const ticks = Math.min(4, Math.floor(acc / TICK));
    acc -= ticks * TICK;
    if (ticks) {
      for (let t = 0; t < ticks; t++) scrollBend *= 0.86;
      for (const c of [...live]) {
        const more = c.step(ticks);
        c.draw();
        if (!more && Math.abs(scrollBend) < 0.05) live.delete(c);
      }
    }
    if (live.size) raf = requestAnimationFrame(frame);
    else last = acc = 0;
  };
  const wake = (c: Cloth) => {
    if (!c.visible) return;
    live.add(c);
    if (!raf) raf = requestAnimationFrame(frame);
  };

  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const c = cloths.get(e.target as HTMLElement);
      if (c) c.visible = e.isIntersecting;
    }
  });
  for (const row of cloths.keys()) seen.observe(row);

  let lastY = window.scrollY;
  window.addEventListener(
    'scroll',
    () => {
      const y = window.scrollY;
      scrollBend = clamp(scrollBend * 0.5 + (y - lastY) * 0.5, -60, 60);
      lastY = y;
      for (const c of cloths.values()) wake(c);
    },
    { passive: true },
  );

  // open/close and clip changes need frames too
  const mo = new MutationObserver((list) => {
    for (const m of list) {
      const c = cloths.get(m.target as HTMLElement);
      if (c) wake(c);
    }
  });
  for (const row of cloths.keys()) mo.observe(row, { attributes: true, attributeFilter: ['class'] });

  return (row: HTMLElement, x: number, y: number, speed: number) => {
    const c = cloths.get(row);
    if (!c) return;
    c.poke(x, y, speed);
    wake(c);
  };
}
