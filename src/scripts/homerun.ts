// "home run?": a toggle at the top right of the intro. Pressed, an ASCII pitcher throws, the batter
// sends it out of the park, stares, flips his bat, and the round starts again. The page stays as it is:
// the drawing sits behind the words and never covers them. The drawing code loads on first use.

type Scene = typeof import('./homerun-scene.js');

const STAGE_W = 1440;
const STAGE_H = 900;
const FRAME_MS = 40; // about 24 drawings a second, like hand-made animation
const IN_MS = 500;
const OUT_MS = 450;

export function initHomeRun() {
  const btn = document.querySelector<HTMLButtonElement>('[data-homerun-toggle]');
  const intro = document.querySelector<HTMLElement>('.intro');
  const stage = document.querySelector<HTMLElement>('[data-homerun-stage]');
  if (!btn || !intro || !stage) return;
  const label = btn.querySelector<HTMLElement>('[data-homerun-label]') ?? btn;
  const layers = Array.from(stage.querySelectorAll<HTMLElement>('[data-layer]'));
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');

  let E: Scene | null = null;
  let grid: ReturnType<Scene['makeGrid']> | null = null;
  let loading: Promise<void> | null = null;
  let mode: 'off' | 'in' | 'on' | 'out' = 'off';
  let raf = 0;
  let t0 = 0;
  let fade0 = 0;
  let last = 0;
  let reveal = 0;
  let outFrom = 1;
  let scale = 1;
  let visible = true;
  let round = -1;

  // Fetch the drawing code and the monospace font early, so the first press starts at once.
  const load = () => {
    loading ??= Promise.all([
      import('./homerun-scene.js').then((m) => {
        E = m;
        grid = m.makeGrid();
      }),
      document.fonts?.load('700 12px "JetBrains Mono"').catch(() => undefined),
      document.fonts?.load('400 12px "JetBrains Mono"').catch(() => undefined),
    ]).then(() => undefined);
    return loading;
  };
  btn.addEventListener('pointerenter', () => void load(), { once: true });
  btn.addEventListener('focus', () => void load(), { once: true });

  // Fit the 1440 x 900 drawing to the intro: as large as fits, centred, standing on the bottom.
  const fit = () => {
    const w = intro.clientWidth;
    const h = intro.clientHeight;
    scale = Math.min(w / STAGE_W, h / STAGE_H);
    const left = (w - STAGE_W * scale) / 2;
    const top = h - STAGE_H * scale;
    stage.style.transform = `translate(${left}px, ${top}px) scale(${scale})`;
  };

  // Keep the drawing clear of the name, the lines, the arrow and the button.
  const measure = () => {
    if (!E || !grid) return;
    const S = stage.getBoundingClientRect();
    const els = ['.intro__name', '.intro__lines', '.intro__down', '[data-homerun-toggle]']
      .map((sel) => intro.querySelector(sel))
      .filter((el): el is Element => !!el);
    const rects = els.map((el) => {
      const b = el.getBoundingClientRect();
      return [(b.left - S.left) / scale, (b.top - S.top) / scale, (b.right - S.left) / scale, (b.bottom - S.top) / scale];
    });
    E.setMask(grid, rects, 5);
  };

  const paint = (L: object) => {
    for (const el of layers) el.textContent = (L as Record<string, string>)[el.dataset.layer!] ?? '';
  };
  const clear = () => paint({});

  const drawStill = () => {
    if (!E || !grid) return;
    E.clearGrid(grid);
    E.renderScene(grid, 6.3, 0, 1);
    paint(E.toLayers(grid, false));
  };

  const setPressed = (on: boolean) => {
    btn.setAttribute('aria-pressed', String(on));
    label.textContent = on ? 'no more home runs' : 'home run?';
  };

  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };

  const tick = (now: number) => {
    raf = requestAnimationFrame(tick);
    if (now - last < FRAME_MS || !E || !grid) return;
    last = now;
    if (!visible && mode === 'on') return; // scrolled away: nothing to draw
    let r = 1;
    if (mode === 'in') {
      r = Math.min(1, (now - fade0) / IN_MS);
      if (r >= 1) mode = 'on';
    } else if (mode === 'out') {
      r = outFrom * (1 - Math.min(1, (now - fade0) / OUT_MS));
      if (r <= 0) {
        stop();
        mode = 'off';
        reveal = 0;
        clear();
        stage.hidden = true;
        return;
      }
    }
    reveal = r;
    const t = (now - t0) / 1000;
    const n = Math.floor(t / E.T.cycle);
    if (n !== round) { round = n; measure(); } // letters may have changed since
    E.clearGrid(grid);
    E.renderScene(grid, t - n * E.T.cycle, n, r);
    paint(E.toLayers(grid, false));
  };

  const start = async () => {
    setPressed(true);
    await load();
    if (btn.getAttribute('aria-pressed') !== 'true') return; // turned off while loading
    stage.hidden = false;
    fit();
    measure();
    if (reduced.matches) {
      mode = 'on';
      drawStill();
      return;
    }
    const now = performance.now();
    if (mode === 'off') { t0 = now; round = -1; }
    mode = 'in';
    fade0 = now;
    last = 0;
    if (!raf) raf = requestAnimationFrame(tick);
  };

  const end = () => {
    setPressed(false);
    if (reduced.matches || !raf) {
      stop();
      mode = 'off';
      clear();
      stage.hidden = true;
      return;
    }
    mode = 'out';
    fade0 = performance.now();
    outFrom = reveal || 1;
  };

  btn.addEventListener('click', () => {
    if (mode === 'off' || mode === 'out') void start();
    else end();
  });

  const refit = () => {
    if (mode === 'off') return;
    fit();
    measure();
    if (reduced.matches) drawStill();
  };
  new ResizeObserver(refit).observe(intro);
  document.fonts?.ready.then(refit);

  new IntersectionObserver((entries) => {
    visible = entries.some((e) => e.isIntersecting);
  }).observe(intro);
}
