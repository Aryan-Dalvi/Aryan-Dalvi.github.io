/**
 * The moving background (after federicopian.com's Darko Bratina page): a soft slate-blue cloud
 * that drifts slowly over a light grey ground and leans lazily toward the pointer.
 * Drawn by a small WebGL shader on a half-resolution canvas; the browser's upscaling keeps it soft.
 * With reduced motion it draws a single still frame. Without WebGL the CSS gradient behind it stays.
 */

const VERT = `attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

const FRAG = `
precision mediump float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPointer;
uniform vec3 uBg;
uniform vec3 uMid;
uniform vec3 uDeep;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float lobe(vec2 p, vec2 c, float r) { vec2 d = p - c; return exp(-dot(d, d) / (r * r)); }

void main() {
  float aspect = uRes.x / uRes.y;
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = vec2(uv.x * aspect, uv.y);
  float t = uTime;

  // A slow domain warp gives the cloud soft, uneven edges that keep changing shape.
  vec2 w = vec2(noise(p * 1.4 + vec2(t * 0.05, 0.0)), noise(p * 1.4 + vec2(5.2, -t * 0.04))) - 0.5;
  p += w * 0.45;

  // Three lobes wander on long, unrelated loops that favour the edges of the screen.
  float f = 0.0;
  f += lobe(p, vec2(aspect * (0.82 + 0.16 * sin(t * 0.071)), 0.62 + 0.34 * sin(t * 0.053 + 1.0)), 0.34);
  f += lobe(p, vec2(aspect * (0.16 + 0.14 * sin(t * 0.063 + 2.0)), 0.30 + 0.30 * cos(t * 0.047)), 0.30);
  f += 0.8 * lobe(p, vec2(aspect * (0.5 + 0.42 * sin(t * 0.037 + 4.0)), 0.5 + 0.45 * cos(t * 0.029 + 0.5)), 0.26);
  f += 0.55 * lobe(p, vec2(uPointer.x * aspect, uPointer.y), 0.22);

  float m = smoothstep(0.08, 1.15, f);
  vec3 col = mix(uBg, uMid, smoothstep(0.0, 0.55, m));
  col = mix(col, uDeep, smoothstep(0.4, 1.0, m) * 0.4); // capped so text over the core stays readable
  col += (hash(gl_FragCoord.xy + fract(t) * 91.0) - 0.5) * 0.018; // a little grain against banding
  gl_FragColor = vec4(col, 1.0);
}`;

const rgb = (hex: string) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export function initBlob(): void {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-blob]');
  if (!canvas || canvas.dataset.ready) return;
  canvas.dataset.ready = 'true';
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return;

  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

  const u = (name: string) => gl.getUniformLocation(prog, name);
  const uRes = u('uRes');
  const uTime = u('uTime');
  const uPointer = u('uPointer');
  const css = getComputedStyle(document.documentElement);
  const tone = (name: string, fallback: string) => rgb(css.getPropertyValue(name).trim() || fallback);
  gl.uniform3fv(u('uBg'), tone('--blob-bg', '#d3d7de'));
  gl.uniform3fv(u('uMid'), tone('--blob-mid', '#969daa'));
  gl.uniform3fv(u('uDeep'), tone('--blob-deep', '#24344e'));

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const SCALE = 0.5;
  const resize = () => {
    const w = Math.max(1, Math.round(innerWidth * SCALE));
    const h = Math.max(1, Math.round(innerHeight * SCALE));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
    }
    gl.uniform2f(uRes, w, h);
  };

  // The pointer lobe follows slowly, so the cloud seems to notice the visitor rather than chase them.
  let px = 0.7, py = 0.4, tx = 0.7, ty = 0.4;
  window.addEventListener('pointermove', (e) => {
    tx = e.clientX / innerWidth;
    ty = 1 - e.clientY / innerHeight;
  }, { passive: true });

  const start = performance.now() - 40000 * Math.random(); // a different picture on every visit
  let raf = 0;
  let last = 0;
  const frame = (now: number) => {
    raf = 0;
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;
    const k = 1 - Math.exp(-dt / 1400);
    px += (tx - px) * k;
    py += (ty - py) * k;
    resize();
    gl.uniform1f(uTime, (now - start) / 1000);
    gl.uniform2f(uPointer, px, py);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.classList.add('is-drawn');
    if (!still.matches && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const run = () => {
    if (!raf) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  };
  document.addEventListener('visibilitychange', () => !document.hidden && run());
  window.addEventListener('resize', () => still.matches && run());
  still.addEventListener('change', run);
  run();
}
