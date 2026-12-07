/**
 * Every 7 seconds the name's letters flip over, one after another, to other objects. The new photos
 * are loaded and decoded before anything moves, so a letter never flips to a blank. A click on the
 * name changes them straight away. With reduced motion the letters stay put unless clicked, and then
 * change without the flip. Nothing runs while the tab is hidden.
 */
import { pickLetters, pickStyle, variantsOf, type Pick } from '../lib/ransom';

const EVERY = 7000; // ms between changes
const STAGGER = 70; // ms between one letter's flip and the next
const FLIP = 360; // ms for one flip; the new photo shows at its midpoint
const WAIT = 2500; // ms to wait for new photos before skipping this change

const ready = new Map<string, Promise<void>>();
function load(src: string): Promise<void> {
  let p = ready.get(src);
  if (!p) {
    const img = new Image();
    img.src = src;
    p = img.decode().catch(() => {
      ready.delete(src); // try again next time
    });
    ready.set(src, p);
  }
  return p;
}

export function initRansom(): () => void {
  const button = document.querySelector<HTMLButtonElement>('[data-ransom]');
  if (!button) return () => {};
  const slots = [...button.querySelectorAll<HTMLElement>('.ransom__slot')];
  const imgs = slots.map((s) => s.querySelector<HTMLImageElement>('.ransom__img')!);
  const letters = slots.map((s) => s.dataset.letter ?? '');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let picks: Pick[] = imgs.map((img) => ({ v: Number(img.dataset.v ?? 0), rot: 0, dy: 0 }));
  let timer = 0;
  let busy = false;
  const pending: number[] = [];

  const photo = (i: number, pick: Pick) => variantsOf(letters[i])[pick.v];

  const apply = (i: number, pick: Pick) => {
    const { src, w, h } = photo(i, pick);
    const img = imgs[i];
    img.src = src;
    img.width = w;
    img.height = h;
    img.dataset.v = String(pick.v);
    img.setAttribute('style', pickStyle(pick));
  };

  const change = async () => {
    if (busy) return;
    busy = true;
    const next = pickLetters(letters.join(''), picks);
    const loaded = await Promise.race([
      Promise.all(next.map((pick, i) => load(photo(i, pick).src))).then(() => true),
      new Promise<boolean>((done) => window.setTimeout(() => done(false), WAIT)),
    ]);
    busy = false;
    if (!loaded) return; // slow connection: keep what's showing and try again next time
    picks = next;
    pending.splice(0).forEach((t) => window.clearTimeout(t));
    next.forEach((pick, i) => {
      if (reduced.matches) return apply(i, pick);
      pending.push(
        window.setTimeout(() => {
          slots[i].classList.remove('is-flipping');
          void slots[i].offsetWidth; // restart the animation
          slots[i].classList.add('is-flipping');
          pending.push(window.setTimeout(() => apply(i, pick), FLIP / 2));
        }, i * STAGGER),
      );
    });
  };

  const schedule = () => {
    window.clearInterval(timer);
    if (!reduced.matches && !document.hidden) timer = window.setInterval(change, EVERY);
  };

  const onClick = () => {
    void change();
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
