// The ASCII home run scene (see HomeRun in index.astro). Pure drawing code: give it a grid and a time.
// Glyph shapes measured from JetBrains Mono Bold (OFL).
const GLYPHS = {" ":[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],".":[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.582,0.0,0.0,0.029,0.0],",":[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.002,0.45,0.0,0.103,0.35,0.0],"'":[0.0,0.067,0.0,0.0,0.606,0.0,0.0,0.093,0.0,0.0,0.0,0.0,0.0,0.0,0.0],"`":[0.018,0.212,0.0,0.0,0.175,0.001,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0],"-":[0.0,0.0,0.0,0.0,0.0,0.0,0.146,0.5,0.156,0.0,0.0,0.0,0.0,0.0,0.0],"_":[0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.0,0.342,0.482,0.331],"|":[0.0,0.335,0.0,0.0,0.625,0.0,0.0,0.625,0.0,0.0,0.625,0.0,0.0,0.324,0.0],"/":[0.0,0.037,0.306,0.0,0.394,0.256,0.002,0.646,0.002,0.26,0.39,0.0,0.302,0.035,0.0],"\\":[0.306,0.036,0.0,0.257,0.393,0.0,0.002,0.646,0.002,0.0,0.394,0.256,0.0,0.037,0.3],"(":[0.0,0.181,0.217,0.063,0.616,0.012,0.166,0.459,0.0,0.062,0.632,0.024,0.0,0.169,0.211],")":[0.212,0.185,0.0,0.011,0.615,0.063,0.0,0.459,0.166,0.023,0.631,0.062,0.206,0.171,0.0],"[":[0.045,0.519,0.156,0.083,0.542,0.0,0.083,0.542,0.0,0.083,0.542,0.0,0.043,0.51,0.156],"]":[0.167,0.52,0.033,0.0,0.562,0.062,0.0,0.562,0.062,0.0,0.562,0.062,0.167,0.51,0.032],":":[0.0,0.0,0.0,0.0,0.302,0.0,0.0,0.251,0.0,0.0,0.524,0.0,0.0,0.03,0.0],";":[0.0,0.0,0.0,0.0,0.289,0.0,0.0,0.273,0.0,0.0,0.45,0.0,0.091,0.36,0.0],"#":[0.0,0.049,0.049,0.275,0.58,0.588,0.393,0.426,0.381,0.558,0.541,0.225,0.016,0.016,0.0],"@":[0.009,0.14,0.021,0.518,0.301,0.55,0.521,0.574,0.591,0.525,0.454,0.46,0.33,0.415,0.0],"%":[0.078,0.022,0.054,0.542,0.514,0.369,0.239,0.638,0.276,0.397,0.464,0.543,0.014,0.002,0.022],"=":[0.0,0.0,0.0,0.094,0.161,0.097,0.26,0.446,0.27,0.229,0.393,0.237,0.0,0.0,0.0],"+":[0.0,0.0,0.0,0.0,0.257,0.0,0.354,0.812,0.354,0.0,0.402,0.0,0.0,0.0,0.0],"*":[0.0,0.0,0.0,0.002,0.324,0.002,0.379,0.691,0.386,0.206,0.264,0.216,0.0,0.0,0.0],"&":[0.01,0.13,0.001,0.449,0.445,0.198,0.55,0.516,0.307,0.604,0.619,0.485,0.011,0.031,0.022],"$":[0.008,0.309,0.012,0.532,0.599,0.379,0.218,0.715,0.356,0.42,0.631,0.544,0.0,0.228,0.0],"o":[0.0,0.0,0.0,0.083,0.352,0.083,0.602,0.164,0.602,0.496,0.469,0.496,0.0,0.048,0.0]};
const LINE_CHARS = " .,'`-_|/\\()[]:;";

// ASCII home run, take 3. The players are simple 3D bodies with real proportions (ellipsoids for the
// head, chest, belly and hips; rounded limbs), posed after the reference clip and lit from the upper
// left. Inside each part a shading character, along the outlines the line character that best
// matches the edge's shape in that cell.

const CW = 7.2, CH = 14, COLS = 200, ROWS = 65;
const GROUND = 830;
const S = 2.0; // screen px per cm
const INK = 0, WOOD = 1, RED = 2, BLUE = 3, ORANGE = 4, GREEN = 5, MUTED = 6;

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(t) { return t < 0 ? 0 : t > 1 ? 1 : t; }
function ease(t) { t = clamp(t); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
function easeOut(t) { t = clamp(t); return 1 - Math.pow(1 - t, 3); }
function easeIn(t) { t = clamp(t); return t * t * t; }
function linear(t) { return clamp(t); }

function hash(c, r, k) {
  let h = Math.imul(c | 0, 374761393) ^ Math.imul(r | 0, 668265263) ^ Math.imul((k | 0) + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function rng(seed) { let t = seed >>> 0; return () => { t = (t + 0x6d2b79f5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }

// ---------- characters by shape ----------
const MATCH = [];
let GMAX = 0;
for (const ch in GLYPHS) for (const x of GLYPHS[ch]) GMAX = Math.max(GMAX, x);
for (const ch of LINE_CHARS) MATCH.push({ ch, v: GLYPHS[ch].map((x) => x / GMAX) });
const MATCH_CACHE = new Map();
const TGAIN = 0.8, CONTRAST = 1.6;
function matchGlyph(t) {
  let mx = 0;
  for (let i = 0; i < 15; i++) if (t[i] > mx) mx = t[i];
  if (mx < 0.08) return ' ';
  let key = '';
  const e = new Array(15);
  for (let i = 0; i < 15; i++) {
    const q = Math.min(9, Math.round(mx * Math.pow(t[i] / mx, CONTRAST) * TGAIN * 9));
    e[i] = q / 9; key += q;
  }
  let hit = MATCH_CACHE.get(key);
  if (hit) return hit;
  let best = ' ', bd = 1e9;
  for (const m of MATCH) {
    let d = 0;
    for (let i = 0; i < 15; i++) { const x = e[i] - m.v[i]; d += x * x; }
    if (d < bd) { bd = d; best = m.ch; }
  }
  MATCH_CACHE.set(key, best);
  return best;
}

// ---------- grid ----------
function makeGrid() { return { ch: new Array(COLS * ROWS).fill(' '), col: new Uint8Array(COLS * ROWS), mask: new Uint8Array(COLS * ROWS) }; }
function clearGrid(g) { g.ch.fill(' '); g.col.fill(0); }
function put(g, c, r, ch, color) {
  if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return;
  const i = r * COLS + c;
  if (g.mask[i]) return;
  g.ch[i] = ch; g.col[i] = color;
}
function putPx(g, x, y, ch, color) { put(g, Math.floor(x / CW), Math.floor(y / CH), ch, color); }
function text(g, c, r, s, color) { for (let i = 0; i < s.length; i++) if (s[i] !== ' ') put(g, c + i, r, s[i], color); }
function setMask(g, rects, pad) {
  g.mask.fill(0);
  for (const [x0, y0, x1, y1] of rects) {
    const c0 = Math.max(0, Math.floor((x0 - pad) / CW)), c1 = Math.min(COLS - 1, Math.floor((x1 + pad) / CW));
    const r0 = Math.max(0, Math.floor((y0 - pad) / CH)), r1 = Math.min(ROWS - 1, Math.floor((y1 + pad) / CH));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) g.mask[r * COLS + c] = 1;
  }
}

// ---------- 3D bodies ----------
// Figure space, in cm: x towards the other player, y up from the ground, z towards the viewer.
// Screen: X = rootX + facing * x * S, Y = groundY - y * S, Z = z * S (bigger Z is nearer).
const DEG = Math.PI / 180;
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vmul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
const vnorm = (a) => { const L = vlen(a) || 1; return [a[0] / L, a[1] / L, a[2] / L]; };
const vlerp = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// A body frame: yaw about the vertical (0 faces the viewer, 90 faces the other player), then a lean
// forward, then a tilt that dips the front side. x = towards the front side, y = up, z = facing.
function frame(yaw, lean, tilt) {
  const a = yaw * DEG, l = (lean || 0) * DEG, s = (tilt || 0) * DEG;
  const side = [Math.cos(a), 0, -Math.sin(a)], up = [0, 1, 0], fwd = [Math.sin(a), 0, Math.cos(a)];
  const up1 = vadd(vmul(up, Math.cos(l)), vmul(fwd, Math.sin(l)));
  const fwd1 = vsub(vmul(fwd, Math.cos(l)), vmul(up, Math.sin(l)));
  return { x: vsub(vmul(side, Math.cos(s)), vmul(up1, Math.sin(s))), y: vadd(vmul(up1, Math.cos(s)), vmul(side, Math.sin(s))), z: fwd1 };
}
const at = (f, o, v) => [o[0] + f.x[0] * v[0] + f.y[0] * v[1] + f.z[0] * v[2], o[1] + f.x[1] * v[0] + f.y[1] * v[1] + f.z[1] * v[2], o[2] + f.x[2] * v[0] + f.y[2] * v[1] + f.z[2] * v[2]];

// Two-bone reach: from joint a towards target t, bending towards pole. Returns [middle, end].
function reach(a, t, l1, l2, pole) {
  const d = vsub(t, a);
  let L = vlen(d);
  const u = L > 1e-6 ? vmul(d, 1 / L) : [0, -1, 0];
  L = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(l1 + l2 - 0.01, L));
  const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  let v = vsub(pole, vmul(u, vdot(pole, u)));
  if (vlen(v) < 1e-4) { v = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]; v = vsub(v, vmul(u, vdot(v, u))); }
  v = vnorm(v);
  return [vadd(vadd(a, vmul(u, x)), vmul(v, h)), vadd(a, vmul(u, L))];
}

const THIGH = 45, SHIN = 44, UPPER = 30, FORE = 31, BAT_LEN = 86;
// Materials: the characters a part is filled with, from its lit side to its shadow side, and a colour.
const MAT = {
  jerseyB: { ramp: '=+#', col: BLUE }, helmetB: { ramp: '#@', col: BLUE },
  pantsW: { ramp: '.:', col: INK }, skin: { ramp: '.:', col: INK },
  jerseyG: { ramp: '=+', col: INK }, pantsG: { ramp: '.:', col: INK },
  dark: { ramp: '#@', col: INK }, socks: { ramp: '#', col: INK },
  shoe: { ramp: '@', col: INK }, belt: { ramp: '=', col: INK },
  glove: { ramp: '%@', col: WOOD }, bat: { ramp: '=#', col: WOOD },
  gear: { ramp: '=#', col: INK },
};
// Light from the upper left, a little towards the viewer (screen axes: X right, Y down, Z out).
const LIGHT = vnorm([-0.55, -0.7, 0.5]);

// Turn a pose into joints. Pose fields: root [x,y,z]; hy, cy (hip and chest yaw); lean; tilt;
// head [yaw, pitch]; fa, ba (front and back ankle); ff, bf (toe yaw); ftp, btp (toe pitch, heel up);
// fw, bw (hand centres); fe, be (elbow poles); fkp, bkp (knee poles); bat {g, d} or null.
function joints(p) {
  const hipF = frame(p.hy, (p.lean || 0) * 0.25, 0);
  const midF = frame((p.hy + p.cy) / 2, (p.lean || 0) * 0.6, (p.tilt || 0) * 0.5);
  const cheF = frame(p.cy, p.lean || 0, p.tilt || 0);
  const root = p.root;
  const waist = at(midF, root, [0, 24, 0]);
  const neck = at(cheF, waist, [0, 36, 0]);
  const headF = frame(p.head[0], -p.head[1], 0);
  const neckTop = vadd(at(cheF, neck, [0, 6, 0]), vmul(headF.y, 3));
  const head = at(headF, neckTop, [0, 9, 2]);
  const J = { hipF, midF, cheF, headF, root, waist, neck, neckTop, head };
  const leg = (s, ank, toeYaw, toePitch, pole) => {
    const hip = at(hipF, root, [s * 9.5, -4, 0]);
    const dir = [Math.sin(toeYaw * DEG), 0, Math.cos(toeYaw * DEG)];
    const [knee, ankle] = reach(hip, ank, THIGH, SHIN, pole || vadd(dir, [0, 0.15, 0]));
    const tp = (toePitch || 0) * DEG;
    const fd = vadd(vmul(dir, Math.cos(tp)), [0, -Math.sin(tp), 0]);
    return { hip, knee, ankle, heel: vadd(vadd(ankle, vmul(fd, -4)), [0, -3.2, 0]), toe: vadd(vadd(ankle, vmul(fd, 16)), [0, -3.2, 0]) };
  };
  J.lf = leg(1, p.fa, p.ff, p.ftp, p.fkp);
  J.lb = leg(-1, p.ba, p.bf, p.btp, p.bkp);
  const arm = (s, hand, pole) => {
    const sh = at(cheF, neck, [s * 18.5, -5.5, -1]);
    const def = vadd(vadd(vmul(cheF.y, -1), vmul(cheF.z, -0.35)), vmul(cheF.x, s * 0.35));
    const [elbow, h] = reach(sh, hand, UPPER, FORE, pole || def);
    return { sh, elbow, hand: h };
  };
  J.af = arm(1, p.fw, p.fe);
  J.ab = arm(-1, p.bw, p.be);
  return J;
}

// Shapes in figure space: ellipsoids (centre, frame, half sizes) and rounded cones (two ends, two radii).
function ell(part, mat, c, f, a, b, cc, clip) { return { k: 1, part, mat, c, f, a, b, cc, clip }; }
function cone(part, mat, p0, p1, r0, r1) { return { k: 0, part, mat, p0, p1, r0, r1: r1 == null ? r0 : r1 }; }
function frameAlong(dir, hint) {
  const y = vnorm(dir);
  let x = vsub(hint, vmul(y, vdot(hint, y)));
  if (vlen(x) < 1e-4) x = Math.abs(y[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1];
  x = vnorm(x);
  return { x, y, z: vcross(x, y) };
}

// The pieces of a player. kind: 'batter', 'pitcher' or 'catcher'.
function bodyShapes(p, kind) {
  const J = joints(p);
  const out = [];
  const shirt = kind === 'batter' ? MAT.jerseyB : MAT.jerseyG;
  const pants = kind === 'batter' ? MAT.pantsW : MAT.pantsG;
  const sleeve = kind === 'batter' ? MAT.jerseyB : MAT.dark;
  // legs, back one first
  for (const [L, part] of [[J.lb, 'legB'], [J.lf, 'legF']]) {
    out.push(cone(part, pants, L.hip, L.knee, 9.8, 7.4));
    out.push(cone(part, pants, L.knee, L.knee, 7.2));
    if (kind === 'pitcher') {
      out.push(cone(part, pants, L.knee, vlerp(L.knee, L.ankle, 0.22), 7.4, 6.4));
      out.push(cone(part, MAT.socks, vlerp(L.knee, L.ankle, 0.2), L.ankle, 5.6, 4.2));
    } else out.push(cone(part, pants, L.knee, L.ankle, 6.8, 4.9));
    if (kind === 'catcher') {
      const fwd = vnorm(vsub(L.toe, L.heel));
      out.push(cone(part, MAT.gear, vadd(L.knee, vmul(fwd, 3)), vadd(L.ankle, vmul(fwd, 3)), 7.6, 6.2));
      out.push(cone(part, MAT.gear, vadd(L.knee, vmul(fwd, 2)), vadd(L.knee, vmul(fwd, 2)), 8.2));
    }
    out.push(cone(part, MAT.shoe, L.heel, L.toe, 4.6, 3.7));
  }
  // hips, belly, chest, shoulders
  const { hipF, midF, cheF, headF } = J;
  out.push(ell('body', pants, at(hipF, J.root, [0, 1, -1]), hipF, 17, 12.5, 12.5));
  out.push(ell('body', pants, at(hipF, J.root, [0, -3, -5.5]), hipF, 15.5, 10.5, 10));
  out.push(ell('body', shirt, at(midF, J.root, [0, 21, 0.5]), midF, 15.8, 12.5, 12.2));
  out.push(ell('body', MAT.belt, at(hipF, J.root, [0, 10.5, 0]), hipF, 16.6, 2.1, 12.8));
  out.push(ell('body', shirt, at(cheF, J.waist, [0, 18, 2]), cheF, 18.5, 15, 13));
  out.push(ell('body', shirt, at(cheF, J.neck, [0, -7, -1.5]), cheF, 21, 7.5, 10.5));
  if (kind === 'catcher') out.push(ell('gear', MAT.gear, at(cheF, J.waist, [0, 14, 12]), cheF, 15.5, 19, 4.5));
  // head and neck
  out.push(cone('head', MAT.skin, J.neck, J.neckTop, 6.6, 6.1));
  out.push(ell('head', MAT.skin, J.head, headF, 8, 11, 9.5));
  out.push(ell('head', MAT.skin, at(headF, J.head, [0, -5.5, 3]), headF, 6.6, 5.5, 6.6));
  if (kind === 'batter') {
    out.push(ell('head', MAT.helmetB, at(headF, J.head, [0, 2.5, -1]), headF, 10.6, 10.2, 11.6, -0.15));
    out.push(ell('head', MAT.helmetB, at(headF, J.head, [-8.6, -2.5, -1]), headF, 3.6, 6.8, 6.8));
    out.push(ell('head', MAT.helmetB, at(headF, J.head, [0, 3.5, 10.5]), headF, 8.6, 1.4, 4.6));
  } else if (kind === 'pitcher') {
    out.push(ell('head', MAT.dark, at(headF, J.head, [0, 4.5, -0.5]), headF, 9.3, 7.6, 10.6, -0.05));
    out.push(ell('head', MAT.dark, at(headF, J.head, [0, 3.4, 11]), headF, 7.6, 1.1, 5.6));
  } else {
    out.push(ell('head', MAT.dark, at(headF, J.head, [0, 2.5, -1]), headF, 10.4, 10, 11.4, -0.15));
    out.push(ell('head', MAT.gear, at(headF, J.head, [0, -1.5, 9.5]), headF, 7.8, 10.8, 2.6));
  }
  // arms: the one further from the viewer first
  const arms = [[J.af, 'armF', p.fw], [J.ab, 'armB', p.bw]];
  if (J.af.sh[2] > J.ab.sh[2]) arms.reverse();
  for (const [A, part] of arms) {
    out.push(cone(part, shirt, A.sh, vlerp(A.sh, A.elbow, 0.45), 7.9, 7.2));
    out.push(cone(part, sleeve, vlerp(A.sh, A.elbow, 0.4), A.elbow, 7.0, 5.4));
    const fdir = vnorm(vsub(A.hand, A.elbow));
    out.push(cone(part, sleeve, A.elbow, vadd(A.hand, vmul(fdir, -4.5)), 5.3, 4.0));
    const isGlove = (kind === 'pitcher' && part === 'armF') || (kind === 'catcher' && part === 'armB');
    if (isGlove) {
      const gf = frameAlong(fdir, cheF.z);
      out.push(ell(part, MAT.glove, vadd(A.hand, vmul(fdir, 4)), gf, kind === 'catcher' ? 11 : 9, kind === 'catcher' ? 11.5 : 11.5, 5.5));
    } else out.push(cone(part, kind === 'batter' ? MAT.dark : MAT.skin, A.hand, A.hand, 4.5));
  }
  if (p.bat) out.push(...batShapes(p.bat.g, p.bat.d, 'bat'));
  return out;
}
function batShapes(g, d, part) {
  d = vnorm(d);
  const knob = vadd(g, vmul(d, -5));
  const P = (s) => vadd(knob, vmul(d, s));
  return [cone(part, MAT.bat, knob, knob, 2.4), cone(part, MAT.bat, knob, P(38), 1.6, 2.1), cone(part, MAT.bat, P(38), P(58), 2.1, 3.2), cone(part, MAT.bat, P(58), P(BAT_LEN), 3.2, 3.4)];
}

// To screen space, with bounding boxes and what the ray test needs.
function toScreen(shapes, rootX, gy, facing) {
  const X = (v) => [rootX + facing * v[0] * S, gy - v[1] * S, v[2] * S];
  const D = (v) => [facing * v[0], -v[1], v[2]];
  return shapes.map((s) => {
    if (s.k === 0) {
      const A = X(s.p0), B = X(s.p1), r0 = s.r0 * S, r1 = s.r1 * S;
      const dx = B[0] - A[0], dy = B[1] - A[1];
      return { k: 0, part: s.part, mat: s.mat, ax: A[0], ay: A[1], az: A[2], dx, dy, dz: B[2] - A[2], L2: dx * dx + dy * dy, r0, r1,
        bb: [Math.min(A[0] - r0, B[0] - r1), Math.min(A[1] - r0, B[1] - r1), Math.max(A[0] + r0, B[0] + r1), Math.max(A[1] + r0, B[1] + r1)] };
    }
    const C = X(s.c), e1 = D(s.f.x), e2 = D(s.f.y), e3 = D(s.f.z);
    const a = s.a * S, b = s.b * S, c = s.cc * S, m = Math.max(a, b, c);
    const ku = e1[2] / a, kv = e2[2] / b, kw = e3[2] / c;
    return { k: 1, part: s.part, mat: s.mat, cx: C[0], cy: C[1], cz: C[2], e1, e2, e3, a, b, c, ku, kv, kw, A: ku * ku + kv * kv + kw * kw, clip: s.clip,
      bb: [C[0] - m, C[1] - m, C[0] + m, C[1] + m] };
  });
}

// The nearest surface along the view ray through (x, y): fills hit {i, z, nx, ny, nz}; false if none.
function rayHit(prims, list, x, y, hit) {
  let best = -1e9, bi = -1, nx = 0, ny = 0, nz = 0;
  for (let q = 0; q < list.length; q++) {
    const s = prims[list[q]];
    if (x < s.bb[0] || x > s.bb[2] || y < s.bb[1] || y > s.bb[3]) continue;
    if (s.k === 0) {
      let t = s.L2 > 1e-6 ? ((x - s.ax) * s.dx + (y - s.ay) * s.dy) / s.L2 : (s.dz > 0 ? 1 : 0);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = x - (s.ax + s.dx * t), qy = y - (s.ay + s.dy * t), r = s.r0 + (s.r1 - s.r0) * t;
      const d2 = qx * qx + qy * qy;
      if (d2 >= r * r) continue;
      const h = Math.sqrt(r * r - d2), z = s.az + s.dz * t + h;
      if (z > best) { best = z; bi = list[q]; nx = qx / r; ny = qy / r; nz = h / r; }
    } else {
      const dx = x - s.cx, dy = y - s.cy;
      const u0 = (dx * s.e1[0] + dy * s.e1[1]) / s.a, v0 = (dx * s.e2[0] + dy * s.e2[1]) / s.b, w0 = (dx * s.e3[0] + dy * s.e3[1]) / s.c;
      const B = u0 * s.ku + v0 * s.kv + w0 * s.kw, C = u0 * u0 + v0 * v0 + w0 * w0 - 1;
      const disc = B * B - s.A * C;
      if (disc < 0) continue;
      const t = (-B + Math.sqrt(disc)) / s.A;
      const u = u0 + t * s.ku, v = v0 + t * s.kv, w = w0 + t * s.kw;
      if (s.clip != null && v < s.clip) continue;
      const z = s.cz + t;
      if (z > best) {
        best = z; bi = list[q];
        const gx = s.e1[0] * u / s.a + s.e2[0] * v / s.b + s.e3[0] * w / s.c;
        const gy = s.e1[1] * u / s.a + s.e2[1] * v / s.b + s.e3[1] * w / s.c;
        const gz = s.e1[2] * u / s.a + s.e2[2] * v / s.b + s.e3[2] * w / s.c;
        const L = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
        nx = gx / L; ny = gy / L; nz = gz / L;
      }
    }
  }
  if (bi < 0) return false;
  hit.i = bi; hit.z = best; hit.nx = nx; hit.ny = ny; hit.nz = nz;
  return true;
}

const JUMP = 5 * S; // a step in depth this big between two parts draws an outline
// Draw a figure's screen-space pieces into the grid.
function drawBody(g, prims, reveal, seed, tint) {
  if (!prims.length) return;
  let X0 = 1e9, Y0 = 1e9, X1 = -1e9, Y1 = -1e9;
  for (const s of prims) { X0 = Math.min(X0, s.bb[0]); Y0 = Math.min(Y0, s.bb[1]); X1 = Math.max(X1, s.bb[2]); Y1 = Math.max(Y1, s.bb[3]); }
  const c0 = Math.max(0, Math.floor(X0 / CW)), c1 = Math.min(COLS - 1, Math.floor(X1 / CW));
  const r0 = Math.max(0, Math.floor(Y0 / CH)), r1 = Math.min(ROWS - 1, Math.floor(Y1 / CH));
  const list = [], hit = { i: 0, z: 0, nx: 0, ny: 0, nz: 0 };
  const hi = new Int16Array(15), hz = new Float32Array(15), lum = new Float32Array(15);
  const t = new Array(15), mats = [], mcount = new Int16Array(16);
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
    const ci = r * COLS + c;
    if (g.mask[ci]) continue;
    if (reveal < 1 && hash(c, r, seed) >= reveal) continue;
    const x0 = c * CW, y0 = r * CH;
    list.length = 0;
    for (let k = 0; k < prims.length; k++) { const b = prims[k].bb; if (b[0] < x0 + CW && b[2] > x0 && b[1] < y0 + CH && b[3] > y0) list.push(k); }
    if (!list.length) continue;
    let hits = 0;
    for (let ry = 0; ry < 5; ry++) for (let rx = 0; rx < 3; rx++) {
      const k = ry * 3 + rx;
      if (rayHit(prims, list, x0 + (rx + 0.5) * CW / 3, y0 + (ry + 0.5) * CH / 5, hit)) {
        hi[k] = hit.i; hz[k] = hit.z; hits++;
        lum[k] = 0.12 + 0.88 * Math.max(0, hit.nx * LIGHT[0] + hit.ny * LIGHT[1] + hit.nz * LIGHT[2]);
      } else hi[k] = -1;
    }
    if (!hits) continue;
    // an outline? the figure's edge, or one part standing in front of another
    let edge = hits < 15, front = -1, fz = -1e9;
    if (!edge) {
      for (let k = 0; k < 15; k++) {
        for (let e = 0; e < 2; e++) {
          const j = e === 0 ? (k % 3 < 2 ? k + 1 : -1) : (k < 12 ? k + 3 : -1);
          if (j < 0) continue;
          if (prims[hi[k]].part !== prims[hi[j]].part && Math.abs(hz[k] - hz[j]) > JUMP) {
            edge = true;
            const f = hz[k] > hz[j] ? k : j;
            if (hz[f] > fz) { fz = hz[f]; front = prims[hi[f]].part; }
          }
        }
      }
    }
    // the material most of the cell shows, and its colour
    let nm = 0, mat = null, mc = 0;
    for (let k = 0; k < 15; k++) {
      if (hi[k] < 0 || (front !== -1 && prims[hi[k]].part !== front)) continue;
      const m = prims[hi[k]].mat;
      let j = 0;
      while (j < nm && mats[j] !== m) j++;
      if (j === nm) { mats[nm] = m; mcount[nm] = 0; nm++; }
      if (++mcount[j] > mc) { mc = mcount[j]; mat = m; }
    }
    const col = tint != null ? tint : mat.col;
    if (edge) {
      // shape of the edge, finer: 2 x 2 rays in each of the 15 regions
      for (let ry = 0; ry < 5; ry++) for (let rx = 0; rx < 3; rx++) {
        let acc = 0;
        for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) {
          const ok = rayHit(prims, list, x0 + (rx + (sx + 0.5) / 2) * CW / 3, y0 + (ry + (sy + 0.5) / 2) * CH / 5, hit);
          if (ok && (front === -1 || prims[hit.i].part === front)) acc++;
        }
        t[ry * 3 + rx] = acc / 4;
      }
      const ch = matchGlyph(t);
      if (ch !== ' ') { g.ch[ci] = ch; g.col[ci] = col; continue; }
      if (hits < 15) continue;
    }
    let ls = 0, ln = 0;
    for (let k = 0; k < 15; k++) if (hi[k] >= 0 && prims[hi[k]].mat === mat) { ls += lum[k]; ln++; }
    const L = ls / ln, n = mat.ramp.length;
    g.ch[ci] = mat.ramp[Math.min(n - 1, Math.floor((1 - L) * n * 1.05))]; g.col[ci] = col;
  }
}
function bezier(p0, p1, p2, s) {
  const a = (1 - s) * (1 - s), b = 2 * (1 - s) * s, c = s * s;
  return [a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]];
}
function cycleSetup(n) {
  const R = rng(9001 + n * 7919);
  const feet = 412 + Math.floor(R() * 88);
  const mph = 104 + Math.floor(R() * 11);
  const vanish = [200 + R() * 80, 96 + R() * 40];
  const cols = [RED, BLUE, ORANGE, GREEN].sort(() => R() - 0.5);
  return { feet, mph, vanish, cols };
}

const GL = {
  H: ['#...#', '#...#', '#####', '#...#', '#...#'], O: ['.###.', '#...#', '#...#', '#...#', '.###.'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'], E: ['#####', '#....', '####.', '#....', '#####'],
  R: ['####.', '#...#', '####.', '#..#.', '#...#'], U: ['#...#', '#...#', '#...#', '#...#', '.###.'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#'], '!': ['#', '#', '#', '.', '#'], ' ': ['..', '..', '..', '..', '..'],
};
function bannerCells(word) {
  const cells = []; let x = 0;
  for (const ch of word) {
    const gl = GL[ch];
    for (let r = 0; r < 5; r++) for (let i = 0; i < gl[r].length; i++) if (gl[r][i] === '#') { cells.push([x + i * 2, r]); cells.push([x + i * 2 + 1, r]); }
    x += gl[0].length * 2 + 2;
  }
  return { cells, width: x - 2 };
}
const BANNER = bannerCells('HOME RUN!');
const NOISE = '#@%&*+=-:;/\\|<>?!$';

function drawFirework(g, cx, cy, tau, color, seed) {
  if (tau < 0 || tau > 1.3) return;
  const R0 = rng(seed);
  const n = 26, Rmax = 92 + R0() * 30;
  if (tau < 0.09) { putPx(g, cx, cy, '*', color); putPx(g, cx - CW, cy, '-', color); putPx(g, cx + CW, cy, '-', color); putPx(g, cx, cy - CH, '|', color); putPx(g, cx, cy + CH, '|', color); return; }
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + R0() * 0.25;
    const sp = Rmax * (0.75 + R0() * 0.35);
    const k = 1 - Math.pow(1 - Math.min(1, tau / 0.75), 3);
    const drop = 38 * tau * tau;
    const x = cx + Math.cos(a) * sp * k, y = cy + Math.sin(a) * sp * k + drop;
    let ch;
    if (tau < 0.5) {
      const ca = Math.cos(a), sa = Math.sin(a);
      ch = Math.abs(ca) > 0.92 ? '-' : Math.abs(sa) > 0.92 ? '|' : (ca * sa > 0 ? '\\' : '/');
      putPx(g, cx + Math.cos(a) * sp * k * 0.72, cy + Math.sin(a) * sp * k * 0.72 + drop, '.', color);
    } else if (tau < 0.85) ch = (i % 3 === 0) ? '*' : '+';
    else ch = (hash(i, 1, seed) < 0.6) ? '.' : ' ';
    if (ch !== ' ') putPx(g, x, y, ch, color);
  }
}

// ---------- poses (cm; after the reference clip) ----------
// Batter: chest to the viewer in his stance, turning to face the pitcher through the swing.
// bat {g, d}: both hands, g = bottom hand, d = knob-to-barrel; bat1: one hand (the back one) at g.
const B = {
  stance:   { root: [-2, 90, -5], hy: 0, cy: -12, lean: 20, head: [88, -6], fa: [36, 7, 2], ff: 15, ba: [-36, 7, -2], bf: -5, bat: { g: [-14, 146, 16], d: [-0.45, 0.85, -0.28] }, be: [-1, 0.25, -0.3], fe: [0.2, -1, 0.3] },
  legKick:  { root: [-8, 93, -5], hy: -12, cy: -24, lean: 18, head: [86, -6], fa: [8, 40, 10], ff: 30, ftp: 30, fkp: [0.4, 0.3, 1], ba: [-36, 7, -2], bf: -5, bat: { g: [-20, 150, 12], d: [-0.5, 0.82, -0.25] }, be: [-1, 0.25, -0.3], fe: [0.2, -1, 0.3] },
  stride:   { root: [4, 86, -4], hy: -6, cy: -22, lean: 17, head: [88, -8], fa: [52, 7, 4], ff: 25, ba: [-36, 7, -2], bf: -5, bat: { g: [-24, 146, 10], d: [-0.6, 0.72, -0.35] }, be: [-1, 0.2, -0.3], fe: [0.2, -1, 0.3] },
  launch:   { root: [10, 85, -2], hy: 35, cy: 10, lean: 15, tilt: -8, head: [88, -12], fa: [52, 7, 4], ff: 30, ba: [-34, 9, -2], bf: 10, btp: 25, bat: { g: [-6, 124, 22], d: [-0.85, 0.3, -0.45] }, be: [-0.3, -1, 0.2], fe: [0.3, -1, 0.3] },
  contact:  { root: [14, 86, 0], hy: 70, cy: 55, lean: 15, tilt: -12, head: [85, -18], fa: [52, 7, 4], ff: 40, ba: [-30, 10, -2], bf: 50, btp: 40, bat: { g: [14, 104, 24], d: [0.86, -0.1, 0.5] }, be: [0, -1, 0.3], fe: [0, -1, -0.2] },
  extend:   { root: [16, 87, 0], hy: 85, cy: 85, lean: 12, tilt: -8, head: [85, -6], fa: [52, 7, 4], ff: 40, ba: [-30, 10, -2], bf: 60, btp: 45, bat: { g: [24, 112, 18], d: [0.82, 0.45, -0.35] }, be: [0, -1, 0.3], fe: [0, -1, -0.3] },
  follow:   { root: [16, 89, 0], hy: 95, cy: 120, lean: 6, tilt: 5, head: [80, 22], fa: [52, 7, 4], ff: 45, ba: [-28, 10, -2], bf: 70, btp: 50, bat: { g: [18, 158, -6], d: [-0.55, 0.35, -0.76] }, be: [0, -0.4, 1], fe: [0.3, 0.2, -1] },
  high:     { root: [14, 94, 0], hy: 95, cy: 115, lean: 0, head: [80, 30], fa: [52, 7, 4], ff: 45, ba: [-26, 9, -2], bf: 70, btp: 40, bat: { g: [8, 176, -8], d: [-0.75, -0.25, -0.6] }, be: [0, -0.4, 1], fe: [0.3, 0.2, -1] },
  oneHand:  { root: [12, 97, 0], hy: 80, cy: 85, lean: 0, head: [82, 32], fa: [48, 7, 4], ff: 40, ba: [-24, 7, -2], bf: 50, bat1: { g: [18, 172, 14], d: [0.1, 0.98, -0.12] }, fw: [14, 96, 18] },
  stare:    { root: [10, 99, 0], hy: 60, cy: 70, lean: 0, head: [84, 22], fa: [44, 7, 4], ff: 40, ba: [-20, 7, -4], bf: 40, bat1: { g: [8, 98, 22], d: [0.5, -0.78, 0.38] }, fw: [16, 96, 10] },
  flipWind: { root: [10, 97, 0], hy: 55, cy: 60, lean: 2, head: [80, 20], fa: [44, 7, 4], ff: 40, ba: [-20, 7, -4], bf: 40, bat1: { g: [-8, 98, 18], d: [-0.35, -0.9, 0.25] }, fw: [16, 96, 10] },
  flipRel:  { root: [12, 100, 2], hy: 60, cy: 75, lean: -4, head: [80, 24], fa: [44, 7, 4], ff: 40, ba: [-20, 7, -4], bf: 40, bat1: { g: [22, 150, 26], d: [0.35, 0.92, 0.18] }, fw: [16, 96, 10] },
  flipDone: { root: [12, 100, 2], hy: 60, cy: 80, lean: -6, head: [78, 26], fa: [44, 7, 4], ff: 40, ba: [-20, 7, -4], bf: 40, bw: [30, 176, 20], fw: [16, 98, 10] },
  watch:    { root: [12, 100, 2], hy: 60, cy: 72, lean: -2, head: [70, 18], fa: [44, 7, 4], ff: 40, ba: [-20, 7, -4], bf: 40, bw: [26, 96, 16], fw: [16, 98, 10] },
};
// Pitcher: glove side towards the batter in the set, square to him at release, bent over after.
const P = {
  set:     { root: [0, 100, 0], hy: 0, cy: -5, lean: 4, head: [88, 0], fa: [26, 7, 2], ff: 10, ba: [-8, 7, -2], bf: 0, fw: [4, 130, 22], bw: [0, 128, 20], fe: [0.6, -1, 0], be: [-0.6, -1, 0] },
  lift:    { root: [-2, 104, -2], hy: -40, cy: -40, lean: 0, head: [86, 0], fa: [-26, 58, 8], ff: -40, ftp: 40, fkp: [-1, 0.5, 0.35], ba: [-8, 7, -2], bf: 0, fw: [-2, 136, 18], bw: [-4, 134, 16], fe: [0.6, -1, 0], be: [-0.6, -1, 0] },
  stride:  { root: [30, 88, 0], hy: 5, cy: -25, lean: 0, head: [88, -2], fa: [84, 9, 6], ff: 50, ftp: -10, ba: [-8, 7, -2], bf: 0, fw: [76, 142, 10], bw: [-48, 112, -12], fe: [0, -1, 0.3], be: [0, -1, -0.5] },
  cock:    { root: [42, 86, 0], hy: 55, cy: 15, lean: 8, tilt: -10, head: [88, 0], fa: [86, 7, 6], ff: 60, ba: [-6, 9, -2], bf: 20, btp: 30, fw: [64, 138, 16], bw: [-6, 182, -26], fe: [0, -1, 0.3], be: [0, -0.3, -1] },
  release: { root: [52, 86, 0], hy: 85, cy: 95, lean: 28, tilt: 12, head: [90, -10], fa: [86, 7, 6], ff: 70, ba: [-2, 14, -6], bf: 60, btp: 60, fw: [52, 120, -6], bw: [86, 162, 14], fe: [0, -1, -0.3], be: [0, 0.2, 1] },
  finish:  { root: [62, 86, 0], hy: 100, cy: 112, lean: 42, tilt: 8, head: [92, -18], fa: [86, 7, 6], ff: 70, ba: [10, 58, 6], bf: 90, btp: 70, bkp: [0.3, -1, 0.2], fw: [46, 116, -14], bw: [84, 70, -18], fe: [0, -1, -0.3], be: [0, -0.5, 1] },
  field:   { root: [84, 92, 0], hy: 80, cy: 85, lean: 22, head: [90, -5], fa: [104, 7, -12], ff: 70, ba: [70, 7, 14], bf: 70, fw: [110, 112, 6], bw: [100, 108, 14] },
  watch:   { root: [84, 100, 0], hy: 60, cy: 20, lean: -4, head: [-80, 42], fa: [104, 7, -12], ff: 50, ba: [70, 7, 14], bf: 40, fw: [96, 96, -14], bw: [76, 96, 18] },
  down:    { root: [84, 99, 0], hy: 60, cy: 50, lean: 10, head: [40, -40], fa: [104, 7, -12], ff: 50, ba: [70, 7, 14], bf: 40, fw: [98, 100, -6], bw: [72, 102, 14] },
};
// Catcher: side on, facing the pitcher; the mitt is on the near (back) hand.
const C = {
  crouch: { root: [0, 46, 0], hy: 90, cy: 90, lean: 22, head: [90, 6], fa: [14, 7, -24], ff: 110, ba: [14, 7, 24], bf: 70, fkp: [0.8, 0.2, -0.6], bkp: [0.8, 0.2, 0.6], bw: [42, 64, 8], fw: [18, 56, -16] },
  stand:  { root: [0, 98, 0], hy: 80, cy: 70, lean: -2, head: [80, 34], fa: [8, 7, -16], ff: 90, ba: [8, 7, 16], bf: 80, bw: [26, 112, 18], fw: [10, 98, -16] },
};

// Every pose made explicit (hands, poles, bat), so that any two can be blended.
function resolve(p) {
  if (p._r) return p._r;
  const q = Object.assign({ lean: 0, tilt: 0, ftp: 0, btp: 0 }, p);
  const cheF = frame(q.cy, q.lean, q.tilt);
  const dflt = (s) => vadd(vadd(vmul(cheF.y, -1), vmul(cheF.z, -0.35)), vmul(cheF.x, s * 0.35));
  q.fe = vnorm(p.fe || dflt(1)); q.be = vnorm(p.be || dflt(-1));
  const kp = (yaw) => vnorm([Math.sin(yaw * DEG), 0.15, Math.cos(yaw * DEG)]);
  q.fkp = vnorm(p.fkp || kp(q.ff)); q.bkp = vnorm(p.bkp || kp(q.bf));
  if (p.bat) { const d = vnorm(p.bat.d); q.bat = { g: p.bat.g, d }; q.grip = 2; q.fw = p.bat.g; q.bw = vadd(p.bat.g, vmul(d, 9.5)); }
  else if (p.bat1) { const d = vnorm(p.bat1.d); q.bat = { g: p.bat1.g, d }; q.grip = 1; q.bw = p.bat1.g; }
  else { q.bat = null; q.grip = 0; }
  delete q.bat1;
  p._r = q;
  return q;
}
function mixPose(a, b, t) {
  a = resolve(a); b = resolve(b);
  const o = {};
  for (const k of ['root', 'fa', 'ba', 'fw', 'bw']) o[k] = vlerp(a[k], b[k], t);
  for (const k of ['fe', 'be', 'fkp', 'bkp']) o[k] = vnorm(vlerp(a[k], b[k], t));
  for (const k of ['hy', 'cy', 'lean', 'tilt', 'ff', 'bf', 'ftp', 'btp']) o[k] = lerp(a[k], b[k], t);
  o.head = [lerp(a.head[0], b.head[0], t), lerp(a.head[1], b.head[1], t)];
  if (a.bat && b.bat) o.bat = { g: vlerp(a.bat.g, b.bat.g, t), d: vnorm(vlerp(a.bat.d, b.bat.d, t)) };
  else o.bat = t < 0.5 ? a.bat : b.bat;
  o.grip = t < 0.5 ? a.grip : b.grip;
  if (a.grip === 2 && b.grip === 2) { o.fw = o.bat.g; o.bw = vadd(o.bat.g, vmul(o.bat.d, 9.5)); }
  else if (a.grip === 1 && b.grip === 1) o.bw = o.bat.g;
  o._r = o;
  return o;
}
function track(keys, t) {
  if (t <= keys[0][0]) return resolve(keys[0][1]);
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, p0] = keys[i], [t1, p1, e] = keys[i + 1];
    if (t <= t1) return mixPose(p0, p1, (e || ease)((t - t0) / (t1 - t0)));
  }
  return resolve(keys[keys.length - 1][1]);
}

// ---------- the scene ----------
const PITCHER_X = 110, BATTER_X = 1240, CATCHER_X = 1385, MOUND = 12;
const FLIP_AIR = 1.15;
// the round ends a beat after the bat comes to rest, then starts again
const T = { release: 1.58, contact: 1.98, flight: 2.2, flip: 4.64, land: 4.64 + FLIP_AIR, reset: 4.64 + FLIP_AIR + 0.25 + 0.45, cycle: 4.64 + FLIP_AIR + 0.25 + 0.45 + 0.6 };

function batterPose(t) {
  if (t < 1.3) {
    // a little waggle of the bat while he waits
    const w = Math.sin(t * Math.PI * 2 * 1.3) * (1 - clamp((t - 1.0) / 0.3));
    const p = mixPose(B.stance, B.stance, 0);
    p.bat = { g: vadd(p.bat.g, [w * 1.2, w * 1.5, 0]), d: vnorm(vadd(p.bat.d, [w * 0.12, 0, w * 0.05])) };
    p.fw = p.bat.g; p.bw = vadd(p.bat.g, vmul(p.bat.d, 9.5));
    return p;
  }
  // hit, stare, flip, then he just stands there watching while the bat comes down
  return track([[1.3, B.stance], [1.52, B.legKick, easeOut], [1.6, B.legKick], [1.78, B.stride, ease], [1.88, B.stride], [1.95, B.launch, easeIn], [T.contact, B.contact, linear], [2.04, B.extend, linear], [2.14, B.follow, easeOut], [2.32, B.high, ease], [2.55, B.oneHand, ease], [2.8, B.oneHand], [3.15, B.stare, ease], [4.42, B.stare], [4.54, B.flipWind, ease], [T.flip, B.flipRel, linear], [4.82, B.flipDone, easeOut], [5.05, B.flipDone], [5.45, B.watch, ease]], t);
}
function batterRootX(t) { return BATTER_X; }
function pitcherPose(t) {
  return track([[0, P.set], [0.75, P.set], [1.0, P.lift, easeOut], [1.12, P.lift], [1.32, P.stride, ease], [1.48, P.cock, ease], [T.release, P.release, linear], [1.78, P.finish, easeOut], [1.95, P.finish], [2.25, P.field, ease], [2.45, P.field], [2.85, P.watch, ease], [4.7, P.watch], [5.1, P.down, ease]], t);
}
function catcherPose(t) { return track([[0, C.crouch], [2.2, C.crouch], [2.6, C.stand, ease]], t); }

const scr = (v, rootX, gy, facing) => [rootX + facing * v[0] * S, gy - v[1] * S];
function batPoint(p, frac) { return vadd(p.bat.g, vmul(p.bat.d, BAT_LEN * frac - 5)); }

function renderScene(g, t, n, reveal) {
  const Cy = cycleSetup(n);
  // each round appears at the start and goes at the end
  const live = Math.min(reveal, clamp(t / 0.45), 1 - clamp((t - T.reset) / 0.4));
  if (live <= 0) return;
  const gr = Math.floor(GROUND / CH);
  // ground: the mound under the pitcher, the dirt round the plate
  const mound = "__.--''''''''''''''--.__";
  const mc = Math.floor((PITCHER_X + 50) / CW) - Math.floor(mound.length / 2);
  for (let c = 1; c < mc; c++) put(g, c, gr, '_', MUTED);
  for (let i = 0; i < mound.length; i++) put(g, mc + i, mound[i] === "'" ? gr - 1 : gr, mound[i] === "'" ? '_' : mound[i], MUTED);
  for (let c = mc + mound.length; c < Math.floor(400 / CW); c++) put(g, c, gr, '_', MUTED);
  for (let c = Math.floor(990 / CW); c < COLS - 1; c++) put(g, c, gr, hash(c, gr, 3) < 0.1 ? '.' : '_', MUTED);
  text(g, Math.floor((BATTER_X - 30) / CW), gr, '\\_________/', MUTED);

  // the three players, back to front
  const pp = pitcherPose(t), bp = batterPose(t), cp = catcherPose(t);
  const seedBase = 40 + (n % 7);
  const PG = GROUND - MOUND;
  drawBody(g, toScreen(bodyShapes(cp, 'catcher'), CATCHER_X, GROUND, -1), live, seedBase, MUTED);
  drawBody(g, toScreen(bodyShapes(pp, 'pitcher'), PITCHER_X, PG, 1), live, seedBase + 1);
  const bq = t >= T.flip ? Object.assign({}, bp, { bat: null }) : bp;
  drawBody(g, toScreen(bodyShapes(bq, 'batter'), batterRootX(t), GROUND, -1), live, seedBase + 2);

  // the bat flip: tossed high, turning end over end at an even rate, lands on the grass in front
  if (t >= T.flip) {
    const rp = resolve(B.flipRel);
    const g0 = scr(batPoint(rp, 0.5), BATTER_X, GROUND, -1);
    const d0 = [-rp.bat.d[0], -rp.bat.d[1]];
    const a0 = Math.atan2(d0[1], d0[0]) / DEG;
    const spin = Math.round((a0 - 730) / 180) * 180 - a0; // 3/4 of take 2's rate, ending flat
    const land = [BATTER_X - 170, GROUND - 11]; // lies along one row of characters
    const u = clamp((t - T.flip) / FLIP_AIR);
    let x = lerp(g0[0], land[0], u), y = lerp(g0[1], land[1], u) - 4 * 430 * u * (1 - u);
    let ang = a0 + spin * u;
    if (t > T.land) { const b = clamp((t - T.land) / 0.25); y -= 12 * Math.sin(Math.PI * b); ang = a0 + spin + 7 * Math.sin(Math.PI * b); }
    if (t > T.land + 0.25) {
      // at rest on the grass: knob, handle, barrel
      const n = Math.round(BAT_LEN * S / CW), left = Math.round(Math.cos((a0 + spin) * DEG)) > 0;
      let s = 'o' + '-'.repeat(Math.round(n * 0.44)) + '='.repeat(n - 2 - Math.round(n * 0.44)) + ')';
      if (!left) s = '(' + '='.repeat(n - 2 - Math.round(n * 0.44)) + '-'.repeat(Math.round(n * 0.44)) + 'o';
      const c0 = Math.round(x / CW - n / 2), r0 = Math.floor(y / CH);
      for (let i = 0; i < s.length; i++) if (live >= 1 || hash(c0 + i, r0, seedBase + 3) < live) put(g, c0 + i, r0, s[i], WOOD);
    } else {
      const dd = [Math.cos(ang * DEG), -Math.sin(ang * DEG), 0];
      const mid = [x / S, -y / S, 30];
      const gp = vadd(mid, vmul(dd, -(BAT_LEN / 2 - 5)));
      drawBody(g, toScreen(batShapes(gp, dd, 'bat'), 0, 0, 1), live, seedBase + 3);
    }
  }

  // the ball: in his hand, then the pitch
  const hand = (p) => scr(joints(p).ab.hand, PITCHER_X, PG, 1);
  if (t >= 1.2 && t < T.release) { const h = hand(pp); putPx(g, h[0], h[1], 'o', RED); }
  const rel = hand(resolve(P.release));
  const hit = scr(batPoint(resolve(B.contact), 0.72), BATTER_X, GROUND, -1);
  if (t >= T.release && t < T.contact) {
    const u = (t - T.release) / (T.contact - T.release);
    const x = lerp(rel[0], hit[0], u), y = rel[1] + (hit[1] - rel[1]) * Math.pow(u, 1.35);
    for (let k = 1; k <= 7; k++) putPx(g, x - k * CW, y - (hit[1] - rel[1]) * 0.012 * k, k < 3 ? '=' : '-', RED);
    putPx(g, x, y, 'o', RED);
  }
  // CRACK and sparks
  if (t >= T.contact && t < T.contact + 0.6) {
    const u = t - T.contact;
    const jig = u < 0.12 ? (Math.floor(u * 30) % 2 ? 1 : -1) : 0;
    const cr = Math.floor((hit[1] - 110) / CH), cc = Math.floor((hit[0] - 40) / CW) + jig;
    const word = 'CRACK!';
    for (let i = 0; i < word.length; i++) if (u < 0.42 || hash(cc + i, cr, Math.floor(u * 40)) < 1 - (u - 0.42) / 0.18) put(g, cc + i, cr, word[i], RED);
    if (u < 0.28) {
      const d = 14 + u * 120;
      const rays = [[1, 0, '-'], [-1, 0, '-'], [0, -1, '|'], [0, 1, '|'], [0.7, -0.7, '/'], [-0.7, 0.7, '/'], [0.7, 0.7, '\\'], [-0.7, -0.7, '\\']];
      for (const [rx, ry, ch] of rays) putPx(g, hit[0] + rx * d, hit[1] + ry * d * 0.7, ch, ORANGE);
    }
  }
  // the flight: up and away over the pitcher, smaller and smaller, then a twinkle
  const P1 = [820, -70];
  if (t >= T.contact && t < T.contact + T.flight + 0.35) {
    const u = clamp((t - T.contact) / T.flight);
    const s = 1 - (1 - u) * (1 - u);
    const tail = u >= 1 ? 0.26 * (1 - (t - T.contact - T.flight) / 0.35) : 0.26;
    for (let k = 1; k * 0.011 < tail; k++) {
      const sk = s - k * 0.011; if (sk <= 0) break;
      const q = bezier(hit, P1, Cy.vanish, sk);
      putPx(g, q[0], q[1], '.', RED);
    }
    if (u < 1) { const q = bezier(hit, P1, Cy.vanish, s); putPx(g, q[0], q[1], s < 0.2 ? 'O' : s < 0.5 ? 'o' : s < 0.8 ? '\u00b0' : '.', RED); }
  }
  const tv = T.contact + T.flight;
  if (t >= tv && t < tv + 0.42) {
    const u = t - tv, [vx, vy] = Cy.vanish;
    if (u < 0.1) putPx(g, vx, vy, '*', ORANGE);
    else if (u < 0.28) { putPx(g, vx, vy, '*', ORANGE); putPx(g, vx - CW, vy, '-', ORANGE); putPx(g, vx + CW, vy, '-', ORANGE); putPx(g, vx, vy - CH, '|', ORANGE); putPx(g, vx, vy + CH, '|', ORANGE); }
    else { putPx(g, vx - CW, vy - CH, '\\', ORANGE); putPx(g, vx + CW, vy - CH, '/', ORANGE); putPx(g, vx - CW, vy + CH, '/', ORANGE); putPx(g, vx + CW, vy + CH, '\\', ORANGE); putPx(g, vx, vy, '.', ORANGE); }
  }
  // fireworks
  const bursts = [[tv + 0.3, Cy.vanish[0], Cy.vanish[1] + 10], [tv + 0.62, 760, 175], [tv + 0.95, 560, 70], [tv + 1.25, 960, 70], [tv + 1.7, 330, 190]];
  bursts.forEach((b, i) => { if (t < T.reset) drawFirework(g, b[1], b[2], t - b[0], Cy.cols[i % Cy.cols.length], n * 31 + i); });
  // HOME RUN! between the players, like a scoreboard
  const tb = tv + 0.5;
  if (t >= tb && t < T.reset + 0.45) {
    const bc = Math.floor((720 - BANNER.width * CW / 2) / CW), br = 46;
    const out = t >= T.reset ? clamp((t - T.reset) / 0.4) : 0;
    BANNER.cells.forEach(([c, r]) => {
      const settle = tb + 0.15 + (c / BANNER.width) * 0.45 + hash(c, r, 5) * 0.12;
      if (out > 0 && hash(c, r, 6) < out) return;
      const ch = t >= settle ? '#' : NOISE[Math.floor(hash(c, r, Math.floor(t * 24)) * NOISE.length)];
      if (t >= settle || hash(c, r, 8) < (t - tb) / 0.3) put(g, bc + c, br + r, ch, t >= settle ? INK : RED);
    });
    const stat = Cy.feet + ' ft   \u00b7   ' + Cy.mph + ' mph off the bat';
    const ts = tb + 0.75;
    if (t >= ts) {
      const shown = Math.min(stat.length, Math.floor((t - ts) * 40));
      const sc = Math.floor((720 - stat.length * CW / 2) / CW);
      for (let i = 0; i < shown; i++) if (stat[i] !== ' ' && !(out > 0 && hash(i, 3, 7) < out)) put(g, sc + i, br + 7, stat[i], MUTED);
    }
  }
  // the toggle's own fade
  if (reveal < 1) for (let i = 0; i < g.ch.length; i++) if (g.ch[i] !== ' ' && hash(i % COLS, (i / COLS) | 0, 99) >= reveal) g.ch[i] = ' ';
}

const LAYER_NAMES = ['ink', 'wood', 'red', 'blue', 'orange', 'green', 'muted'];
function toLayers(g, inkOnly) {
  const outs = LAYER_NAMES.map(() => []);
  const used = LAYER_NAMES.map(() => false);
  for (let r = 0; r < ROWS; r++) {
    const rows = LAYER_NAMES.map(() => new Array(COLS).fill(' '));
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c, ch = g.ch[i];
      if (ch === ' ') continue;
      let L = g.col[i];
      if (inkOnly && L >= 2 && L <= 5) L = 0;
      rows[L][c] = ch; used[L] = true;
    }
    rows.forEach((row, L) => outs[L].push(row.join('').replace(/\s+$/, '')));
  }
  const res = {};
  LAYER_NAMES.forEach((name, L) => { res[name] = used[L] ? outs[L].join('\n') : ''; });
  return res;
}

export { makeGrid, clearGrid, setMask, renderScene, toLayers, T, COLS, ROWS, CW, CH };
