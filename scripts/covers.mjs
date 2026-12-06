// Generates the project cover images in src/assets/covers/.
// Run with: node scripts/covers.mjs
// Generated covers are pure graphics (no text) in the site palette, 1600x1000 (16:10),
// so the blob-tracking overlay can sample their colours. Real screenshots are padded
// or cropped to the same 16:10 frame.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';

const W = 1600;
const H = 1000;
const OUT = new URL('../src/assets/covers/', import.meta.url);
const C = {
  bg: '#24344e',
  card: '#1b2840',
  panel: '#2c3e5c',
  black: '#121a29',
  ink: '#ffffff',
  accent: '#e7e4df',
  red: '#9bb0d0',
};

// Small deterministic random generator so covers are stable between runs.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const svg = (bg, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${bg}"/>${body}</svg>`;

function grain(seed, count = 900, alpha = 0.18) {
  const r = rng(seed);
  let out = '';
  for (let i = 0; i < count; i++) {
    out += `<rect x="${(r() * W).toFixed(1)}" y="${(r() * H).toFixed(1)}" width="2" height="2" fill="#fff" opacity="${(r() * alpha).toFixed(3)}"/>`;
  }
  return out;
}

function gridLines(step, color, opacity) {
  let out = '';
  for (let x = step; x < W; x += step) out += `<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="${color}" stroke-opacity="${opacity}"/>`;
  for (let y = step; y < H; y += step) out += `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="${color}" stroke-opacity="${opacity}"/>`;
  return out;
}

const covers = {
  // Leave roster: 12 people x 28 days. Red = leave, never more than 3 on one day.
  'leave-planner': () => {
    const r = rng(11);
    const cols = 28, rows = 12, cell = 40, gap = 8;
    const x0 = (W - cols * (cell + gap) + gap) / 2, y0 = 190;
    let body = gridLines(100, C.red, 0.12);
    const perDay = new Array(cols).fill(0);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = x0 + col * (cell + gap), y = y0 + row * (cell + gap);
        let fill = C.ink, op = 0.06;
        if (r() < 0.2 && perDay[col] < 3) { fill = C.red; op = 0.9; perDay[col]++; }
        else if (r() < 0.03) { fill = C.accent; op = 0.95; }
        body += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="${fill}" opacity="${op}"/>`;
      }
    }
    for (let w = 1; w < 4; w++) {
      const x = x0 + w * 7 * (cell + gap) - gap / 2;
      body += `<line x1="${x}" y1="${y0 - 30}" x2="${x}" y2="${y0 + rows * (cell + gap) + 150}" stroke="${C.red}" stroke-opacity="0.5" stroke-dasharray="6 6"/>`;
    }
    const base = y0 + rows * (cell + gap) + 150;
    for (let col = 0; col < cols; col++) {
      const x = x0 + col * (cell + gap), h = (rows - perDay[col]) * 9;
      body += `<rect x="${x}" y="${base - h}" width="${cell}" height="${h}" fill="${C.ink}" opacity="0.55"/>`;
    }
    return svg(C.card, body + grain(12));
  },

  // Adoption: 5 users in the trial to 181 across six shifts.
  yearnout: () => {
    const n = 42, x0 = 140, x1 = 1460, base = 820, top = 160;
    let body = `<line x1="${x0 - 20}" y1="${base}" x2="${x1 + 20}" y2="${base}" stroke="#fff" stroke-opacity="0.35"/>`;
    for (let s = 1; s <= 6; s++) {
      const x = x0 + ((x1 - x0) * s) / 7;
      body += `<line x1="${x}" y1="${top - 40}" x2="${x}" y2="${base}" stroke="${C.red}" stroke-opacity="0.45" stroke-dasharray="4 8"/>`;
      body += `<circle cx="${x}" cy="${top - 40}" r="6" fill="${C.red}"/>`;
    }
    const bw = (x1 - x0) / n - 8;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const users = 5 + 176 / (1 + Math.exp(-9 * (t - 0.55)));
      const h = ((users - 0) / 181) * (base - top);
      const x = x0 + i * ((x1 - x0) / n);
      const last = i === n - 1;
      body += `<rect x="${x.toFixed(1)}" y="${(base - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" fill="${last ? C.accent : C.ink}" opacity="${last ? 1 : (0.15 + 0.6 * t).toFixed(2)}"/>`;
    }
    return svg(C.black, body + grain(21, 600));
  },

  // Daily reminder thread, with checks coming back.
  'ppe-bot': () => {
    const r = rng(31);
    let body = `<line x1="200" y1="90" x2="200" y2="910" stroke="#fff" stroke-opacity="0.2"/>`;
    let y = 110;
    for (let i = 0; i < 9; i++) {
      const left = i % 2 === 0;
      const w = 260 + r() * 520, h = 58;
      const x = left ? 260 : W - 180 - w;
      body += `<circle cx="200" cy="${y + h / 2}" r="7" fill="${left ? C.red : C.accent}"/>`;
      body += `<rect x="${x.toFixed(0)}" y="${y}" width="${w.toFixed(0)}" height="${h}" rx="18" fill="${left ? '#ffffff' : C.accent}" opacity="${left ? 0.09 : 0.92}"/>`;
      if (!left) {
        const cx = x + w - 52, cy = y + h / 2;
        body += `<polyline points="${cx - 14},${cy} ${cx - 4},${cy + 10} ${cx + 16},${cy - 12}" fill="none" stroke="${C.card}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
      } else {
        for (let k = 0; k < 3; k++) body += `<rect x="${x + 28 + k * 90}" y="${y + 24}" width="${60 + r() * 20}" height="10" rx="5" fill="#fff" opacity="0.35"/>`;
      }
      y += h + 30;
    }
    return svg(C.panel, body + grain(32, 500));
  },

  // When is the block free? Days x hours heatmap, best slot outlined.
  openjio: () => {
    const r = rng(41);
    const cols = 14, rows = 5, cell = 84, gap = 8;
    const x0 = (W - cols * (cell + gap) + gap) / 2, y0 = (H - rows * (cell + gap) + gap) / 2;
    const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
    const stops = [[18, 26, 41], [93, 111, 143], [231, 228, 223]];
    let best = { v: -1 }, body = gridLines(50, '#fff', 0.03);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const v = Math.max(0, Math.min(1, 0.55 * Math.sin(col / 2.2 + row) * 0.5 + 0.5 * r() + (col > 9 ? 0.25 : 0)));
        const c = v < 0.5 ? mix(stops[0], stops[1], v / 0.5) : mix(stops[1], stops[2], (v - 0.5) / 0.5);
        const x = x0 + col * (cell + gap), y = y0 + row * (cell + gap);
        if (v > best.v) best = { v, x, y };
        body += `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="rgb(${c.join(',')})"/>`;
      }
    }
    body += `<rect x="${best.x - 6}" y="${best.y - 6}" width="${cell + 12}" height="${cell + 12}" fill="none" stroke="#fff" stroke-width="4"/>`;
    body += `<line x1="0" y1="${best.y + cell / 2}" x2="${W}" y2="${best.y + cell / 2}" stroke="#fff" stroke-opacity="0.35"/>`;
    body += `<line x1="${best.x + cell / 2}" y1="0" x2="${best.x + cell / 2}" y2="${H}" stroke="#fff" stroke-opacity="0.35"/>`;
    return svg(C.bg, body + grain(42, 500));
  },

  // A small neural network: layers of nodes, one highlighted path.
  'aisoc-website': () => {
    const r = rng(51);
    const layers = [5, 8, 8, 8, 3];
    const xs = layers.map((_, i) => 260 + i * 270);
    const nodes = layers.map((n, i) => Array.from({ length: n }, (_, k) => ({ x: xs[i], y: H / 2 + (k - (n - 1) / 2) * 96 })));
    let body = grain(52, 1400, 0.25);
    for (let i = 0; i < nodes.length - 1; i++)
      for (const a of nodes[i]) for (const b of nodes[i + 1]) body += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#fff" stroke-opacity="${(0.04 + r() * 0.1).toFixed(3)}"/>`;
    const path = nodes.map((l) => l[Math.floor(r() * l.length)]);
    for (let i = 0; i < path.length - 1; i++) body += `<line x1="${path[i].x}" y1="${path[i].y}" x2="${path[i + 1].x}" y2="${path[i + 1].y}" stroke="${C.accent}" stroke-width="3"/>`;
    for (const l of nodes) for (const n of l) body += `<circle cx="${n.x}" cy="${n.y}" r="13" fill="${C.black}" stroke="#fff" stroke-opacity="0.8" stroke-width="2"/>`;
    for (const n of path) body += `<circle cx="${n.x}" cy="${n.y}" r="13" fill="${C.accent}"/>`;
    return svg(C.black, body);
  },

  // Research pipeline with a loop back for the human review step.
  'aisoc-researcher': () => {
    let body = '';
    for (let x = 40; x < W; x += 40) for (let y = 40; y < H; y += 40) body += `<circle cx="${x}" cy="${y}" r="1.5" fill="#fff" opacity="0.12"/>`;
    const boxes = [0, 1, 2, 3, 4].map((i) => ({ x: 120 + i * 290, y: 430, w: 200, h: 130 }));
    boxes.forEach((b, i) => {
      body += `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="${i === 2 ? C.red : C.card}" fill-opacity="${i === 2 ? 0.85 : 1}" stroke="#fff" stroke-opacity="0.8" stroke-width="2"/>`;
      for (let k = 0; k < 3; k++) body += `<rect x="${b.x + 24}" y="${b.y + 30 + k * 28}" width="${b.w - 60 - k * 30}" height="8" fill="#fff" opacity="${i === 2 ? 0.8 : 0.3}"/>`;
      if (i < boxes.length - 1) {
        const x1 = b.x + b.w, x2 = boxes[i + 1].x, y = b.y + b.h / 2;
        body += `<line x1="${x1 + 10}" y1="${y}" x2="${x2 - 18}" y2="${y}" stroke="#fff" stroke-width="2"/><polygon points="${x2 - 10},${y} ${x2 - 22},${y - 8} ${x2 - 22},${y + 8}" fill="#fff"/>`;
      }
    });
    const a = boxes[3], s = boxes[1];
    body += `<path d="M ${a.x + a.w / 2} ${a.y - 14} C ${a.x + a.w / 2} 200, ${s.x + s.w / 2} 200, ${s.x + s.w / 2} ${s.y - 22}" fill="none" stroke="${C.accent}" stroke-width="3" stroke-dasharray="10 10"/>`;
    body += `<polygon points="${s.x + s.w / 2},${s.y - 10} ${s.x + s.w / 2 - 9},${s.y - 26} ${s.x + s.w / 2 + 9},${s.y - 26}" fill="${C.accent}"/>`;
    const l = boxes[4];
    for (let k = 0; k < 7; k++) body += `<line x1="${l.x}" y1="${l.y + l.h + 40 + k * 22}" x2="${l.x + l.w}" y2="${l.y + l.h + 40 + k * 22}" stroke="#fff" stroke-opacity="${(0.5 - k * 0.06).toFixed(2)}"/>`;
    return svg(C.bg, body);
  },

  // Curves: a bell curve, a sine wave, softmax bars and a tangent.
  'manim-engineer': () => {
    const ox = 160, oy = 760, sx = 1300, sy = 560;
    let body = gridLines(80, C.red, 0.14);
    body += `<line x1="${ox}" y1="${oy}" x2="${ox + sx}" y2="${oy}" stroke="#fff" stroke-opacity="0.6" stroke-width="2"/><line x1="${ox}" y1="${oy}" x2="${ox}" y2="${oy - sy}" stroke="#fff" stroke-opacity="0.6" stroke-width="2"/>`;
    const pts = (f, n = 200) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return `${(ox + t * sx).toFixed(1)},${(oy - f(t) * sy).toFixed(1)}`; }).join(' ');
    const bell = (t) => 0.85 * Math.exp(-((t - 0.55) ** 2) / 0.018);
    body += `<polygon points="${ox},${oy} ${pts(bell)} ${ox + sx},${oy}" fill="${C.accent}" opacity="0.16"/>`;
    body += `<polyline points="${pts(bell)}" fill="none" stroke="${C.accent}" stroke-width="4"/>`;
    body += `<polyline points="${pts((t) => 0.32 + 0.16 * Math.sin(t * Math.PI * 5))}" fill="none" stroke="#fff" stroke-width="3"/>`;
    const logits = [0.4, 1.2, 0.2, 2.1, 0.9, 0.3];
    const ex = logits.map(Math.exp), sum = ex.reduce((a, b) => a + b, 0);
    ex.forEach((e, i) => { const h = (e / sum) * 420; body += `<rect x="${ox + 40 + i * 50}" y="${oy - h}" width="34" height="${h}" fill="#fff" opacity="0.35"/>`; });
    const t0 = 0.45, d = (bell(t0 + 0.001) - bell(t0)) / 0.001;
    const tx = (t) => ox + t * sx, ty = (t) => oy - (bell(t0) + d * (t - t0)) * sy;
    body += `<line x1="${tx(t0 - 0.12)}" y1="${ty(t0 - 0.12)}" x2="${tx(t0 + 0.12)}" y2="${ty(t0 + 0.12)}" stroke="${C.red}" stroke-width="3" stroke-dasharray="12 8"/>`;
    body += `<circle cx="${tx(t0)}" cy="${oy - bell(t0) * sy}" r="10" fill="${C.red}"/>`;
    return svg(C.card, body + grain(72, 500));
  },

  // Six number tiles and a target.
  'countle-solver': () => {
    let body = gridLines(100, '#fff', 0.04);
    for (let i = 0; i < 6; i++) body += `<rect x="${170 + i * 215}" y="560" width="180" height="180" rx="16" fill="none" stroke="#fff" stroke-opacity="0.8" stroke-width="3"/><rect x="${215 + i * 215}" y="635" width="90" height="30" rx="6" fill="#fff" opacity="0.25"/>`;
    body += `<circle cx="800" cy="300" r="140" fill="none" stroke="${C.accent}" stroke-width="6"/><circle cx="800" cy="300" r="90" fill="${C.accent}" opacity="0.9"/>`;
    for (let i = 0; i < 6; i++) body += `<line x1="${260 + i * 215}" y1="550" x2="800" y2="450" stroke="${C.red}" stroke-opacity="0.5" stroke-dasharray="6 8"/>`;
    return svg(C.bg, body + grain(81, 500));
  },

  // A checklist that fills itself in.
  ermactually: () => {
    let body = '';
    for (let i = 0; i < 9; i++) {
      const y = 120 + i * 86, done = i < 5;
      body += `<rect x="300" y="${y}" width="44" height="44" rx="8" fill="${done ? C.accent : 'none'}" stroke="#fff" stroke-opacity="${done ? 0 : 0.6}" stroke-width="3"/>`;
      if (done) body += `<polyline points="310,${y + 22} 320,${y + 32} 336,${y + 12}" fill="none" stroke="${C.card}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
      body += `<rect x="380" y="${y + 14}" width="${420 + ((i * 137) % 480)}" height="14" rx="7" fill="#fff" opacity="${done ? 0.2 : 0.55}"/>`;
    }
    body += `<circle cx="1360" cy="220" r="70" fill="none" stroke="${C.red}" stroke-width="6"/><line x1="1360" y1="220" x2="1360" y2="180" stroke="${C.red}" stroke-width="6"/><line x1="1360" y1="220" x2="1392" y2="236" stroke="${C.red}" stroke-width="6"/>`;
    return svg(C.panel, body + grain(91, 500));
  },

  // A projected board on a dark table.
  tabletop: () => {
    let body = `<defs><filter id="g" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14"/></filter></defs>`;
    body += `<polygon points="260,880 1340,880 1180,220 420,220" fill="#0b0b0b" stroke="#fff" stroke-opacity="0.15" stroke-width="2"/>`;
    const cards = [[520, 300], [520, 420], [760, 300], [760, 420], [760, 540], [1000, 300]];
    cards.forEach(([x, y], i) => {
      const fill = i === 4 ? C.accent : '#ffffff';
      body += `<rect x="${x}" y="${y}" width="190" height="86" rx="10" fill="${fill}" opacity="0.5" filter="url(#g)"/><rect x="${x}" y="${y}" width="190" height="86" rx="10" fill="${fill}" opacity="${i === 4 ? 0.95 : 0.85}"/>`;
    });
    return svg(C.black, body + grain(101, 400, 0.1));
  },

  // A squat, tracked by pose keypoints, with the injured ankle in red.
  freesio: () => {
    const p = { head: [800, 230], neck: [800, 320], hip: [760, 560], lk: [900, 660], rk: [660, 660], la: [860, 860], ra: [700, 860], ls: [880, 350], rs: [720, 350], lh: [1000, 430], rh: [600, 430] };
    const bones = [['head', 'neck'], ['neck', 'hip'], ['hip', 'lk'], ['hip', 'rk'], ['lk', 'la'], ['rk', 'ra'], ['neck', 'ls'], ['neck', 'rs'], ['ls', 'lh'], ['rs', 'rh']];
    const draw = (dx, op) => bones.map(([a, b]) => `<line x1="${p[a][0] + dx}" y1="${p[a][1]}" x2="${p[b][0] + dx}" y2="${p[b][1]}" stroke="#fff" stroke-opacity="${op}" stroke-width="6" stroke-linecap="round"/>`).join('') + Object.entries(p).map(([k, [x, y]]) => `<circle cx="${x + dx}" cy="${y}" r="${k === 'head' ? 34 : 12}" fill="${k === 'la' && op > 0.5 ? C.red : '#fff'}" opacity="${op}"/>`).join('');
    return svg(C.bg, gridLines(60, C.red, 0.12) + draw(-260, 0.2) + draw(0, 1) + grain(111, 500));
  },
};

await mkdir(OUT, { recursive: true });
for (const [name, make] of Object.entries(covers)) {
  await sharp(Buffer.from(make())).png({ compressionLevel: 9, palette: false }).toFile(new URL(`${name}.png`, OUT).pathname);
  console.log('generated', name);
}

// Real screenshots, fitted to the same 16:10 frame.
const shots = [
  { name: 'gtfo', src: '/home/user/shahu-123/gtfo/docs/screenshots/room-3d.png', fit: 'contain', background: { r: 20, g: 22, b: 25 } },
  { name: 'sway', src: '/home/user/aryan-dalvi/sway/outputs/sway-video-thumbnail.png', fit: 'cover' },
];
for (const s of shots) {
  try {
    await sharp(s.src).resize({ width: W, height: H, fit: s.fit, background: s.background }).jpeg({ quality: 88, mozjpeg: true }).toFile(new URL(`${s.name}.jpg`, OUT).pathname);
    console.log('fitted', s.name);
  } catch (e) {
    console.log('skipped', s.name, '(source not found)');
  }
}
