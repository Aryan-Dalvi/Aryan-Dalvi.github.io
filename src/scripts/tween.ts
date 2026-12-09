/**
 * A tiny tweening engine for the side menu (scripts/menu.ts), so the site doesn't need GSAP for it.
 * It tweens plain numbers on plain objects; whoever owns the object draws it to the page in onUpdate.
 *
 * Starting a tween on a key that another tween is already moving takes that key over (GSAP's
 * overwrite: "auto"), so the newest instruction always wins without a jump: it starts from the value
 * as it is right now. The eases are GSAP's, by the names GSAP gives them.
 */
export type Ease = (t: number) => number;

export const ease = {
  linear: (t: number) => t,
  /** GSAP "power2.out" (a cubic) */
  power2Out: (t: number) => 1 - (1 - t) ** 3,
  /** GSAP "power3.out" (a quartic) */
  power3Out: (t: number) => 1 - (1 - t) ** 4,
  /** GSAP "expo.out" */
  expoOut: (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
};

type Obj = Record<string, number>;

interface Opts {
  duration: number; // seconds
  delay?: number; // seconds
  ease?: Ease;
  onStart?: () => void;
  onUpdate?: () => void;
  onComplete?: () => void;
}

interface Tween {
  obj: Obj;
  keys: string[];
  from: number[];
  to: number[];
  fromGiven: boolean;
  start: number; // ms, after the delay
  duration: number; // ms
  ease: Ease;
  started: boolean;
  opts: Opts;
  dead: boolean;
}

const tweens = new Set<Tween>();
let frame = 0;

function step(now: number): void {
  frame = 0;
  const touched = new Set<() => void>();
  for (const tw of [...tweens]) {
    if (tw.dead) continue;
    if (now < tw.start) continue;
    if (!tw.started) {
      tw.started = true;
      // A tween with a delay reads its start values when it actually begins, as GSAP's do.
      if (!tw.fromGiven) tw.from = tw.keys.map((k) => tw.obj[k]);
      tw.opts.onStart?.();
    }
    const p = tw.duration <= 0 ? 1 : Math.min(1, (now - tw.start) / tw.duration);
    const e = tw.ease(p);
    tw.keys.forEach((k, i) => {
      tw.obj[k] = tw.from[i] + (tw.to[i] - tw.from[i]) * e;
    });
    if (tw.opts.onUpdate) touched.add(tw.opts.onUpdate);
    if (p >= 1) {
      tw.dead = true;
      tweens.delete(tw);
      tw.opts.onComplete?.();
    }
  }
  for (const fn of touched) fn();
  if (tweens.size) frame = requestAnimationFrame(step);
}

function wake(): void {
  if (!frame) frame = requestAnimationFrame(step);
}

/** Stops whatever is moving these keys (all keys if none are named). */
export function kill(obj: Obj, keys?: string[]): void {
  for (const tw of tweens) {
    if (tw.obj !== obj) continue;
    if (!keys) {
      tw.dead = true;
      tweens.delete(tw);
      continue;
    }
    const left = tw.keys.filter((k) => !keys.includes(k));
    if (left.length === tw.keys.length) continue;
    if (!left.length) {
      tw.dead = true;
      tweens.delete(tw);
    } else {
      const idx = left.map((k) => tw.keys.indexOf(k));
      tw.keys = left;
      tw.from = idx.map((i) => tw.from[i]);
      tw.to = idx.map((i) => tw.to[i]);
    }
  }
}

function make(obj: Obj, from: Obj | null, to: Obj, opts: Opts): () => void {
  const keys = Object.keys(to);
  kill(obj, keys);
  const tw: Tween = {
    obj,
    keys,
    from: keys.map((k) => (from && k in from ? from[k] : obj[k])),
    to: keys.map((k) => to[k]),
    fromGiven: !!from,
    start: performance.now() + (opts.delay ?? 0) * 1000,
    duration: opts.duration * 1000,
    ease: opts.ease ?? ease.power2Out,
    started: false,
    opts,
    dead: false,
  };
  // fromTo puts the start values in place straight away (GSAP's immediateRender), even if it waits.
  if (from) {
    for (const k of keys) if (k in from) obj[k] = from[k];
    opts.onUpdate?.();
  }
  tweens.add(tw);
  wake();
  return () => {
    tw.dead = true;
    tweens.delete(tw);
  };
}

export const to = (obj: Obj, values: Obj, opts: Opts) => make(obj, null, values, opts);
export const fromTo = (obj: Obj, from: Obj, values: Obj, opts: Opts) => make(obj, from, values, opts);

/** Sets values at once, stopping anything that was moving them. */
export function set(obj: Obj, values: Obj): void {
  kill(obj, Object.keys(values));
  Object.assign(obj, values);
}

/** Calls fn after a pause, on the same clock as the tweens. */
export function delayed(seconds: number, fn: () => void): () => void {
  const holder: Obj = { v: 0 };
  return to(holder, { v: 1 }, { duration: 0, delay: seconds, onComplete: fn });
}
