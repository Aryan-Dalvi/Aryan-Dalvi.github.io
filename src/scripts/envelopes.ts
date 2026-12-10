/**
 * "Let's chat" in the contact section: moving the pointer across the envelope or "chat" sends little paper envelopes flying
 * out of it. Each one leaves in the direction the pointer was moving, at a speed that follows the
 * pointer's, tilts gently as it glides, slows down and fades away.
 * Drawn on one canvas over the screen, only while envelopes are in the air.
 */
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');

const W = 40; // envelope size in CSS px
const H = 26;
const LIFE = 1900; // ms in the air
const FADE = 800; // the last part of the life fades out
const SPACING = 26; // px of pointer travel between envelopes
const MAX = 40;

interface Envelope {
  x: number;
  y: number;
  vx: number; // px per ms
  vy: number;
  rz: number; // rotation in the screen plane
  vrz: number;
  tx: number; // tumble phases and rates, for the 3D tilt
  ty: number;
  vtx: number;
  vty: number;
  born: number;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const easeOutBack = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

export function initEnvelopes(): () => void {
  const link = document.querySelector<HTMLElement>('[data-envelopes]');
  const canvas = document.querySelector<HTMLCanvasElement>('[data-envelopes-canvas]');
  const ctx = canvas?.getContext('2d');
  if (!link || !canvas || !ctx) return () => {};

  let envelopes: Envelope[] = [];
  let raf = 0;
  let last = 0;
  let dpr = 1;
  let prev: { x: number; y: number; t: number } | null = null;
  let travelled = 0;
  let vel = { x: 1, y: 0 }; // smoothed pointer velocity, px per ms

  const resize = () => {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
  };

  function spawn(x: number, y: number) {
    const speed = Math.hypot(vel.x, vel.y);
    const dir = speed > 0.02 ? Math.atan2(vel.y, vel.x) : rand(-Math.PI, 0);
    const a = dir + rand(-0.35, 0.35);
    const s = clamp(speed * 0.6, 0.28, 0.8) * rand(0.85, 1.15);
    envelopes.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - rand(0.05, 0.18), // a little lift
      rz: rand(-0.35, 0.35),
      vrz: rand(-0.0012, 0.0012) + Math.sign(Math.cos(a)) * 0.0006,
      tx: rand(0, Math.PI * 2),
      ty: rand(0, Math.PI * 2),
      vtx: rand(0.0012, 0.0028) * (Math.random() < 0.5 ? -1 : 1),
      vty: rand(0.0015, 0.0035) * (Math.random() < 0.5 ? -1 : 1),
      born: performance.now(),
    });
    if (envelopes.length > MAX) envelopes.splice(0, envelopes.length - MAX);
    if (!raf) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  }

  function drawEnvelope(e: Envelope, now: number) {
    const age = now - e.born;
    const alpha = age < LIFE - FADE ? 1 : Math.max(0, (LIFE - age) / FADE);
    const pop = easeOutBack(Math.min(1, age / 240));
    // A gentle tilt: each axis squashes a little and comes back, and the shading follows it. It never
    // turns edge-on or shows its back, so the drawing always reads as the same envelope.
    const cx = Math.cos(e.tx);
    const cy = Math.cos(e.ty);
    const sx = 0.8 + 0.2 * cy;
    const sy = 0.84 + 0.16 * cx;
    const light = 0.55 + 0.45 * ((cx + cy + 2) / 4);
    ctx!.save();
    ctx!.globalAlpha = alpha;
    ctx!.translate(e.x, e.y);
    ctx!.rotate(e.rz);
    ctx!.scale(pop * sx, pop * sy);

    // The paper stays the same in both modes; on the dark page its shadow has to be deeper to show.
    ctx!.shadowColor = document.documentElement.dataset.theme === 'light' ? 'rgba(23, 25, 26, 0.22)' : 'rgba(0, 0, 0, 0.55)';
    ctx!.shadowBlur = 10;
    ctx!.shadowOffsetY = 4;
    const g = ctx!.createLinearGradient(0, -H / 2, 0, H / 2);
    const top = Math.round(236 + 14 * light);
    const bottom = Math.round(214 + 18 * light);
    g.addColorStop(0, `rgb(${top}, ${top - 2}, ${top - 6})`);
    g.addColorStop(1, `rgb(${bottom}, ${bottom - 2}, ${bottom - 8})`);
    ctx!.fillStyle = g;
    ctx!.beginPath();
    if (typeof ctx!.roundRect === 'function') ctx!.roundRect(-W / 2, -H / 2, W, H, 2.5);
    else ctx!.rect(-W / 2, -H / 2, W, H); // Safari before 16, Firefox before 112
    ctx!.fill();
    ctx!.shadowColor = 'transparent';

    ctx!.lineWidth = 1 / Math.max(sx, sy);
    ctx!.strokeStyle = 'rgba(23, 25, 26, 0.14)';
    ctx!.stroke();
    ctx!.strokeStyle = 'rgba(23, 25, 26, 0.4)';
    ctx!.lineJoin = 'round';
    // the flap, and the faint lower folds
    ctx!.beginPath();
    ctx!.moveTo(-W / 2 + 1, -H / 2 + 1);
    ctx!.lineTo(0, H * 0.12);
    ctx!.lineTo(W / 2 - 1, -H / 2 + 1);
    ctx!.stroke();
    ctx!.strokeStyle = 'rgba(23, 25, 26, 0.16)';
    ctx!.beginPath();
    ctx!.moveTo(-W / 2 + 1, H / 2 - 1);
    ctx!.lineTo(-W * 0.12, -H * 0.02);
    ctx!.moveTo(W / 2 - 1, H / 2 - 1);
    ctx!.lineTo(W * 0.12, -H * 0.02);
    ctx!.stroke();
    ctx!.restore();
  }

  function frame(now: number) {
    raf = 0;
    const dt = last ? Math.min(48, now - last) : 16;
    last = now;
    const drag = Math.exp(-dt / 480);
    envelopes = envelopes.filter((e) => now - e.born < LIFE);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx!.clearRect(0, 0, canvas!.width / dpr, canvas!.height / dpr);
    for (const e of envelopes) {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.vx *= drag;
      e.vy = e.vy * drag - 0.00002 * dt; // keeps drifting gently upward as it slows
      e.rz += e.vrz * dt;
      e.tx += e.vtx * dt;
      e.ty += e.vty * dt;
      drawEnvelope(e, now);
    }
    if (envelopes.length) raf = requestAnimationFrame(frame);
    else last = 0;
  }

  const onMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || REDUCED.matches) return;
    const t = performance.now();
    if (prev) {
      const dx = e.clientX - prev.x;
      const dy = e.clientY - prev.y;
      const dt = Math.max(8, t - prev.t);
      vel = { x: vel.x * 0.5 + (dx / dt) * 0.5, y: vel.y * 0.5 + (dy / dt) * 0.5 };
      travelled += Math.hypot(dx, dy);
    }
    prev = { x: e.clientX, y: e.clientY, t };
    if (travelled >= SPACING) {
      travelled %= SPACING;
      spawn(e.clientX, e.clientY);
    }
  };
  const onEnter = (e: PointerEvent) => {
    if (e.pointerType === 'touch' || REDUCED.matches) return;
    prev = { x: e.clientX, y: e.clientY, t: performance.now() };
    travelled = 0;
    spawn(e.clientX, e.clientY); // one straight away, so the hover always answers
  };
  const onLeave = () => {
    prev = null;
  };

  resize();
  link.addEventListener('pointerenter', onEnter);
  link.addEventListener('pointermove', onMove);
  link.addEventListener('pointerleave', onLeave);
  window.addEventListener('resize', resize);

  return () => {
    cancelAnimationFrame(raf);
    link.removeEventListener('pointerenter', onEnter);
    link.removeEventListener('pointermove', onMove);
    link.removeEventListener('pointerleave', onLeave);
    window.removeEventListener('resize', resize);
  };
}
