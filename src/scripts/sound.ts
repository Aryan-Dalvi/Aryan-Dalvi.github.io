/**
 * Background music, on by default. Browsers only let a page play sound after the visitor
 * clicks, taps or presses a key, so the music fades in on their first interaction anywhere.
 * The button mutes it: the music fades out over about a second and a half while the little
 * soundwave beside the label slowly flattens, and unmuting brings both back up.
 * The <audio> element persists across page changes, so the music carries on between pages,
 * and a visitor who muted it stays muted on their next visit.
 */
const KEY = 'sound';
const VOLUME = 0.25;
const FADE_IN = 1800;
const FADE_OUT = 1500;
const WAIT_AMP = 0.3; // wave height while sound is on but has not started yet

const remember = (value: 'on' | 'off') => {
  try {
    localStorage.setItem(KEY, value);
  } catch {
    /* storage can be blocked */
  }
};

const editable = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export function initSound(): void {
  const audio = document.querySelector<HTMLAudioElement>('[data-sound]');
  const button = document.querySelector<HTMLButtonElement>('[data-sound-toggle]');
  if (!audio || !button || button.dataset.ready) return;
  button.dataset.ready = 'true';
  const label = button.querySelector<HTMLElement>('[data-sound-label]');
  const canvas = button.querySelector<HTMLCanvasElement>('[data-sound-wave]');
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  let saved: string | null = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    /* treat as no preference */
  }
  let on = saved !== 'off';

  /* ---------- volume: a Web Audio gain node where possible, so fades also work on iOS ---------- */
  let ctx: AudioContext | null = null;
  let gain: GainNode | null = null;
  let fade = 0;
  let pauseTimer = 0;

  const graph = () => {
    if (ctx || !('AudioContext' in window)) return;
    try {
      ctx = new AudioContext();
      gain = ctx.createGain();
      gain.gain.value = 0;
      ctx.createMediaElementSource(audio).connect(gain).connect(ctx.destination);
      audio.volume = 1;
    } catch {
      ctx = null;
      gain = null;
    }
  };

  const level = (to: number, ms: number) => {
    if (ctx && gain) {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(to, now + ms / 1000);
      return;
    }
    cancelAnimationFrame(fade);
    const from = audio.volume;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      audio.volume = from + (to - from) * p;
      if (p < 1) fade = requestAnimationFrame(step);
    };
    fade = requestAnimationFrame(step);
  };

  const start = async (): Promise<boolean> => {
    clearTimeout(pauseTimer);
    graph();
    if (!gain && audio.paused) audio.volume = 0;
    try {
      await ctx?.resume();
      await audio.play();
    } catch {
      return false; // no user interaction yet; the next one tries again
    }
    if (on) level(VOLUME, FADE_IN);
    return true;
  };

  const stop = () => {
    level(0, FADE_OUT);
    clearTimeout(pauseTimer);
    pauseTimer = window.setTimeout(() => audio.pause(), FADE_OUT + 60);
  };

  /* ---------- the soundwave ---------- */
  let amp = 0;
  let phase = 0;
  let last = 0;
  let raf = 0;
  const target = () => (!on ? 0 : audio.paused ? WAIT_AMP : 1);

  const draw = () => {
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (canvas.width !== Math.round(w * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const g = canvas.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.strokeStyle = getComputedStyle(button).color;
    g.lineWidth = 1.5;
    g.lineCap = 'round';
    g.beginPath();
    for (let x = 0; x <= w; x += 0.5) {
      const u = x / w;
      const taper = Math.sin(Math.PI * u); // pinned flat at both ends
      const y = h / 2 + Math.sin(u * Math.PI * 4 + phase) * taper * amp * (h / 2 - 1.5);
      if (x === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  };

  const tick = (t: number) => {
    const dt = last ? Math.min(64, t - last) : 16;
    last = t;
    const goal = target();
    amp += (goal - amp) * (1 - Math.exp(-dt / 420)); // eases out over about a second and a half
    if (Math.abs(goal - amp) < 0.002) amp = goal;
    phase -= dt * 0.006;
    draw();
    raf = amp > 0 || goal > 0 ? requestAnimationFrame(tick) : 0;
    if (!raf) last = 0;
  };

  const animate = () => {
    if (still.matches) {
      amp = target();
      draw();
      return;
    }
    if (!raf && !document.hidden) raf = requestAnimationFrame(tick);
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
    } else animate();
  });
  audio.addEventListener('playing', animate);
  audio.addEventListener('pause', animate);

  /* ---------- the button ---------- */
  const render = () => {
    if (label) label.textContent = on ? 'Mute' : 'Unmute';
    button.classList.toggle('is-muted', !on);
    button.dataset.cursor = on ? 'Mute music' : 'Play music';
    document.dispatchEvent(new Event('cursor:refresh'));
    animate();
  };

  button.addEventListener('click', () => {
    on = !on;
    remember(on ? 'on' : 'off');
    if (on) start();
    else stop();
    render();
  });

  // M toggles the sound from anywhere, as the button advertises with aria-keyshortcuts.
  document.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'm' || e.metaKey || e.ctrlKey || e.altKey || e.repeat || editable(e.target)) return;
    button.click();
  });

  // Sound is on by default: start it on the visitor's first click, tap or key press.
  const events = ['pointerdown', 'pointerup', 'keydown', 'touchend'] as const;
  const first = async (e: Event) => {
    if (!on || !audio.paused) return;
    if ((e.target as Element | null)?.closest?.('[data-sound-toggle]')) return; // the button decides for itself
    if (e instanceof KeyboardEvent && e.key.toLowerCase() === 'm') return; // that key is the mute shortcut
    if (await start()) events.forEach((name) => window.removeEventListener(name, first, true));
  };
  events.forEach((name) => window.addEventListener(name, first, true));

  render();
}
