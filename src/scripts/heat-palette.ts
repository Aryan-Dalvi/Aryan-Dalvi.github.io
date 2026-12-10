/*!
 * The heat map's colours, shared by the intro (heat-intro.ts) and the trail down the page (heat-trail.ts).
 * Ported from Bencho's "Heat map" block (heat-word):
 * https://bencho.dev/blocks/heat-word · https://github.com/cabralorenzo/bencho/tree/main/blocks/heat-word
 *
 * @license MIT
 * Copyright (c) 2026 Lorenzo Cabra
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

/* the block's Neon palette, rim (0) to core (1) */
const STOPS: [number, [number, number, number]][] = [
  [0.0, [255, 150, 225]],
  [0.1, [255, 90, 190]],
  [0.2, [255, 50, 60]],
  [0.32, [255, 150, 40]],
  [0.42, [255, 228, 100]],
  [0.54, [120, 215, 255]],
  [0.68, [40, 120, 245]],
  [0.84, [12, 44, 150]],
  [1.0, [6, 18, 80]],
];

/** Values below this are cool and show nothing. */
export const FLOOR = 34;

/** The cursor's circle: CSS px at a 1440 x 900 screen; scales with the screen. */
export const RADIUS = 170;

/** Mouse and trackpad only (no hover on touch screens). */
export const FINE = window.matchMedia('(hover: hover) and (pointer: fine)');

/** The palette as a 256-entry RGBA lookup table, indexed by heat (0-255). */
export function table(): Uint8ClampedArray {
  const t = new Uint8ClampedArray(256 * 4);
  for (let i = FLOOR; i < 256; i++) {
    const u = (i - FLOOR) / (255 - FLOOR);
    let k = 0;
    while (k < STOPS.length - 2 && u > STOPS[k + 1][0]) k++;
    const [u0, c0] = STOPS[k];
    const [u1, c1] = STOPS[k + 1];
    const f = Math.min(1, Math.max(0, (u - u0) / (u1 - u0)));
    for (let c = 0; c < 3; c++) t[i * 4 + c] = c0[c] + (c1[c] - c0[c]) * f;
    t[i * 4 + 3] = 255 * Math.min(1, (i - FLOOR) / 26); // the rim fades in, a glow rather than a line
  }
  return t;
}
