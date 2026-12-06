/**
 * Background music, on by default. Most browsers only let a page play sound after the visitor
 * clicks, taps or presses a key (scrolling does not count), so until then the button reads
 * "Play", and the music fades in on their first interaction anywhere.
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

  /* ---------- volume ----------
   * Fades use the element's own volume. An earlier version routed the sound through Web Audio,
   * but when the browser suspended that audio graph (after sleep, a headphone switch, or a
   * gesture the browser did not count) the element kept "playing" in silence while the button
   * said the music was on. iOS ignores element volume, so there the music simply starts and stops.
   */
  const fadeable = (() => {
    const v = audio.volume;
    audio.volume = 0.5;
    const ok = audio.volume === 0.5;
    audio.volume = v;
    return ok;
  })();
  let fade = 0;
  let pauseTimer = 0;

  const level = (to: number, ms: number, done?: () => void) => {
    cancelAnimationFrame(fade);
    if (!fadeable || still.matches) {
      if (fadeable) audio.volume = to;
      done?.();
      return;
    }
    const from = audio.volume;
    const t0 = performance.now();
    const step = (t: number) => {
      // A frame's timestamp can be slightly earlier than t0, so keep p (and the volume) in range.
      const p = Math.min(1, Math.max(0, (t - t0) / ms));
      audio.volume = Math.min(1, Math.max(0, from + (to - from) * p));
      if (p < 1) fade = requestAnimationFrame(step);
      else done?.();
    };
    fade = requestAnimationFrame(step);
  };

  /** Starts the music. Must be called straight from the click or key press, with no await before play(). */
  const start = () => {
    clearTimeout(pauseTimer);
    cancelAnimationFrame(fade); // a fade-out still running must not pause the music we are starting
    if (audio.paused && fadeable) audio.volume = 0;
    let attempt: Promise<void> | undefined;
    try {
      attempt = audio.play();
    } catch {
      attempt = Promise.reject();
    }
    return Promise.resolve(attempt).then(
      () => {
        if (on) level(VOLUME, FADE_IN);
        render();
        return true;
      },
      () => {
        render();
        return false; // the browser wants an interaction first; the next one tries again
      },
    );
  };

  const stop = () => {
    clearTimeout(pauseTimer);
    const pause = () => audio.pause();
    // Hidden tabs barely run animation frames, so finish the fade on a timer too.
    level(0, FADE_OUT, pause);
    pauseTimer = window.setTimeout(pause, FADE_OUT + 200);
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

  /* ---------- the button ---------- */
  // "waiting" = sound is on, but the browser has not let it start yet. The button then offers to
  // play rather than claiming the music is on, and clicking it starts the music.
  const render = () => {
    const waiting = on && audio.paused;
    if (label) label.textContent = !on ? 'Unmute' : waiting ? 'Play' : 'Mute';
    button.classList.toggle('is-muted', !on);
    button.classList.toggle('is-waiting', waiting);
    button.setAttribute('aria-label', !on ? 'Unmute music' : waiting ? 'Play music' : 'Mute music');
    button.dataset.cursor = !on || waiting ? 'Play music' : 'Mute music';
    document.dispatchEvent(new Event('cursor:refresh'));
    animate();
  };

  button.addEventListener('click', () => {
    if (on && audio.paused) {
      start(); // waiting: this click is the interaction the browser asked for
      return;
    }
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

  // Sound is on by default: start it on the visitor's first click, tap or key press. Scrolling does
  // not count as one in any browser. The listeners stay armed whenever the music is meant to be on
  // but is not playing, so it also recovers if the browser pauses it (sleep, unplugged headphones).
  const events = ['pointerdown', 'mousedown', 'click', 'keydown', 'touchend'] as const;
  let armed = false;
  const first = (e: Event) => {
    if (!on || !audio.paused) return disarm();
    if ((e.target as Element | null)?.closest?.('[data-sound-toggle]')) return; // the button decides for itself
    if (e instanceof KeyboardEvent && (e.key.toLowerCase() === 'm' || e.key === 'Escape')) return;
    start().then((ok) => ok && disarm());
  };
  function arm() {
    if (armed) return;
    armed = true;
    events.forEach((name) => window.addEventListener(name, first, true));
  }
  function disarm() {
    if (!armed) return;
    armed = false;
    events.forEach((name) => window.removeEventListener(name, first, true));
  }

  audio.addEventListener('playing', () => {
    disarm();
    render();
  });
  audio.addEventListener('pause', () => {
    if (!on) return; // the visitor muted it
    // Paused by the browser or the system, not by the visitor: show it, and resume on the next interaction.
    render();
    arm();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && on && audio.paused) start();
  });

  render();
  if (on) {
    arm();
    start(); // some browsers allow sound straight away (Safari's "Allow All Auto-Play", sites Chrome knows you use)
  }
}
