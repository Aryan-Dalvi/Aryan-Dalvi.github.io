/**
 * The name in cut-out object letters, ransom-note style. Every letter of the name has a few photos
 * of real objects shaped like it (src/data/letters.json, made by tools/cut-letters.py); each time
 * the name changes, every letter picks a different one, with a small new tilt.
 */
import data from '../data/letters.json';

export interface Variant {
  src: string;
  w: number;
  h: number;
}

/** One letter as shown: which photo, and its tilt (degrees) and nudge (em). */
export interface Pick {
  v: number;
  rot: number;
  dy: number;
}

const LETTERS = data.letters as Record<string, Variant[]>;

/** How tall each letter photo is, in em of the name's font size. */
export const LETTER_HEIGHT = 1.06;

export function variantsOf(ch: string): Variant[] {
  return LETTERS[ch.toLowerCase()] ?? [];
}

/** A slot as wide as the widest photo of that letter (a touch less, so wide ones just meet),
 * so the name keeps the same width whichever photos are showing. */
export function slotWidth(ch: string): number {
  const widest = Math.max(0.5, ...variantsOf(ch).map((v) => v.w / v.h));
  return +(widest * LETTER_HEIGHT * 0.97).toFixed(3);
}

/** A repeatable random sequence, so the page as built always starts the same way. */
export function seeded(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * New photos for every letter of `text`. Each letter gets a photo it isn't showing now, a repeated
 * letter (the three a's) never shows the same photo twice at once, and neighbours come from
 * different sheets where they can, so two letters side by side never look like a set.
 */
export function pickLetters(text: string, previous?: Pick[], random: () => number = Math.random): Pick[] {
  const chars = [...text.toLowerCase()];
  const picks: Pick[] = [];
  chars.forEach((ch, i) => {
    const count = variantsOf(ch).length;
    const all = Array.from({ length: count }, (_, v) => v);
    const usedBySame = picks.filter((_, j) => chars[j] === ch).map((p) => p.v);
    const rules = [
      (v: number) => v !== previous?.[i]?.v,
      (v: number) => !usedBySame.includes(v),
      (v: number) => v !== picks[i - 1]?.v,
    ];
    // Drop the weakest rule until something is left to choose from.
    let options = all;
    for (let keep = rules.length; keep >= 0; keep--) {
      options = all.filter((v) => rules.slice(0, keep).every((rule) => rule(v)));
      if (options.length) break;
    }
    const v = options[Math.floor(random() * options.length)] ?? 0;
    picks.push({
      v,
      rot: +((random() * 2 - 1) * 5).toFixed(2),
      dy: +((random() * 2 - 1) * 0.035).toFixed(3),
    });
  });
  return picks;
}

export function pickStyle(pick: Pick): string {
  return `--rot: ${pick.rot}deg; --dy: ${pick.dy}em`;
}
