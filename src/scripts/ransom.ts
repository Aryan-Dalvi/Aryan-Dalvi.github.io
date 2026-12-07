/**
 * Every 7 seconds the name's letters flip over, one after another, to new scraps: a new font, paper
 * and tilt for each. A click reshuffles them straight away. With reduced motion the letters stay put
 * unless clicked, and then change without the flip. Nothing runs while the tab is hidden.
 */
import { cutLetters, cutStyle, type Cut } from '../lib/ransom';

const EVERY = 7000; // ms between reshuffles
const STAGGER = 70; // ms between one letter's flip and the next
const FLIP = 360; // ms for one flip; the new scrap shows at its midpoint

export function initRansom(): () => void {
  const button = document.querySelector<HTMLButtonElement>('[data-ransom]');
  if (!button) return () => {};
  const slots = [...button.querySelectorAll<HTMLElement>('.ransom__slot')];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let cuts: Cut[] | undefined;
  let timer = 0;
  const pending: number[] = [];

  const apply = (slot: HTMLElement, cut: Cut) => {
    const el = slot.querySelector<HTMLElement>('.ransom__cut')!;
    const glyph = slot.querySelector<HTMLElement>('.ransom__glyph')!;
    const ch = slot.dataset.letter ?? '';
    el.setAttribute('style', cutStyle(cut));
    glyph.textContent = cut.upper ? ch.toUpperCase() : ch.toLowerCase();
  };

  const shuffle = () => {
    pending.splice(0).forEach((t) => window.clearTimeout(t));
    cuts = cutLetters(slots.map((s) => s.dataset.letter ?? '').join(''), cuts);
    slots.forEach((slot, i) => {
      const cut = cuts![i];
      if (reduced.matches) return apply(slot, cut);
      pending.push(
        window.setTimeout(() => {
          slot.classList.remove('is-flipping');
          void slot.offsetWidth; // restart the animation
          slot.classList.add('is-flipping');
          pending.push(window.setTimeout(() => apply(slot, cut), FLIP / 2));
        }, i * STAGGER),
      );
    });
  };

  const schedule = () => {
    window.clearInterval(timer);
    if (!reduced.matches && !document.hidden) timer = window.setInterval(shuffle, EVERY);
  };

  const onClick = () => {
    shuffle();
    schedule(); // a full 7 seconds before the next one
  };

  button.addEventListener('click', onClick);
  document.addEventListener('visibilitychange', schedule);
  reduced.addEventListener('change', schedule);
  schedule();

  return () => {
    button.removeEventListener('click', onClick);
    document.removeEventListener('visibilitychange', schedule);
    reduced.removeEventListener('change', schedule);
    window.clearInterval(timer);
    pending.forEach((t) => window.clearTimeout(t));
  };
}
