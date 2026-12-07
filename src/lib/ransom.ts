/**
 * Ransom-note lettering for the name: every letter is cut from a different "magazine", so each one
 * gets its own font, paper and tilt. The fonts are tiny subsets (only the letters of the name) in
 * public/fonts/ransom/. Shared by the server render (first look) and the browser (every reshuffle).
 */

/**
 * Each font, how much to scale it so its letters sit at about the same height as the rest, and any
 * glyphs it draws too strangely to read in a name (blackletter I looks like a J, for one).
 */
interface Font {
  id: string;
  family: string;
  scale: number;
  weight?: number;
  style?: string;
  avoid?: string; // glyphs (case-sensitive) this font is never used for
}
export const FONTS: Font[] = [
  { id: 'abril', family: 'Abril Fatface', scale: 1 },
  { id: 'bungee', family: 'Bungee', scale: 0.84 },
  { id: 'rubikmono', family: 'Rubik Mono One', scale: 0.78 },
  { id: 'fraktur', family: 'UnifrakturMaguntia', scale: 1, avoid: 'ARYNDLVI' }, // blackletter capitals are hard to read
  { id: 'bangers', family: 'Bangers', scale: 1.06 },
  { id: 'marker', family: 'Permanent Marker', scale: 0.92 },
  { id: 'shrikhand', family: 'Shrikhand', scale: 0.9 },
  { id: 'rye', family: 'Rye', scale: 0.9 },
  { id: 'elite', family: 'Special Elite', scale: 1.02 },
  { id: 'alfa', family: 'Alfa Slab One', scale: 0.92 },
  { id: 'pixel', family: 'Press Start 2P', scale: 0.6, avoid: 'aryndlvi' },
  { id: 'playfair', family: 'Playfair Display', scale: 1.04, style: 'italic', weight: 900 },
  { id: 'anton', family: 'Anton', scale: 1.02 },
  { id: 'lobster', family: 'Lobster', scale: 1.04 },
  { id: 'bodoni', family: 'Bodoni Moda', scale: 1.02, weight: 800 },
  { id: 'fredoka', family: 'Fredoka', scale: 1, weight: 700 },
  { id: 'dmserif', family: 'DM Serif Display', scale: 1.04 },
];

/** The scraps of paper a letter can be cut from: background and ink. A bare letter has no paper. */
interface Paper {
  bg: string;
  ink: string;
  bare?: boolean;
}
export const PAPERS: Paper[] = [
  { bg: 'transparent', ink: '#141414', bare: true },
  { bg: '#fffdf6', ink: '#141414' },
  { bg: '#ece3cf', ink: '#2a2420' },
  { bg: '#141414', ink: '#f5f1e8' },
  { bg: '#d23a2a', ink: '#ffffff' },
  { bg: '#f6d34a', ink: '#141414' },
  { bg: '#24344e', ink: '#f3efe6' },
  { bg: '#f2a7c3', ink: '#2a1020' },
  { bg: '#2f6b4f', ink: '#f6f1e4' },
  { bg: '#3b6fd8', ink: '#ffffff' },
];

export interface Cut {
  font: number; // index into FONTS
  paper: number; // index into PAPERS
  upper: boolean;
  rot: number; // degrees
  dy: number; // em
  clip: string; // a slightly crooked cut
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = (n: number) => Math.floor(Math.random() * n);

/**
 * Fresh cuts for every letter of `letters`: no two letters share a font, no letter keeps its old
 * one, and no font draws a glyph it is bad at.
 */
export function cutLetters(letters: string, previous?: Cut[]): Cut[] {
  const pool = [...FONTS.keys()].sort(() => Math.random() - 0.5);
  const cuts: Cut[] = [];
  [...letters].forEach((ch, i) => {
    // A lowercase l reads as a capital I, so l is always a capital.
    const upper = Math.random() < 0.72 || ch.toLowerCase() === 'l';
    const glyph = upper ? ch.toUpperCase() : ch.toLowerCase();
    const ok = (f: number) => f !== previous?.[i]?.font && !FONTS[f].avoid?.includes(glyph);
    const at = pool.findIndex(ok);
    const font = at >= 0 ? pool.splice(at, 1)[0] : FONTS.findIndex((f) => !f.avoid?.includes(glyph));
    let paper = pick(PAPERS.length);
    // Neighbours never share a paper, so the letters read as separate scraps.
    if (paper === cuts[i - 1]?.paper) paper = (paper + 1) % PAPERS.length;
    const c = () => `${rand(0, 7).toFixed(1)}%`;
    const e = () => `${rand(93, 100).toFixed(1)}%`;
    cuts.push({
      font,
      paper,
      upper,
      rot: +rand(-7, 7).toFixed(1),
      dy: +rand(-0.05, 0.05).toFixed(3),
      clip: `polygon(${c()} ${c()}, ${e()} ${c()}, ${e()} ${e()}, ${c()} ${e()})`,
    });
  });
  return cuts;
}

/** The inline style for one letter's cut, as CSS custom properties read by .ransom__cut. */
export function cutStyle(cut: Cut): string {
  const font = FONTS[cut.font];
  const paper = PAPERS[cut.paper];
  return [
    `--family: '${font.family}'`,
    `--scale: ${font.scale}`,
    `--weight: ${font.weight ?? 400}`,
    `--style: ${font.style ?? 'normal'}`,
    `--paper: ${paper.bg}`,
    `--paper-ink: ${paper.ink}`,
    `--shadow: ${paper.bare ? 'none' : '0 0.04em 0.08em rgb(20 20 20 / 0.22)'}`,
    `--rot: ${cut.rot}deg`,
    `--dy: ${cut.dy}em`,
    `--clip: ${paper.bare ? 'none' : cut.clip}`,
  ].join('; ');
}
