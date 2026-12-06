/**
 * The intro's polaroid stack: each click flicks the top photo off to the side, then it slides back
 * in at the bottom of the pile. Positions are a CSS variable (--pos) per photo, so the styles decide
 * how the pile fans out and the script only shuffles the order.
 */
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');
const FLY = 420; // ms the top photo spends flying out before it rejoins the pile

export function initSnaps(): () => void {
  const root = document.querySelector<HTMLElement>('[data-snaps]');
  const button = root?.querySelector<HTMLButtonElement>('button');
  const cards = root ? [...root.querySelectorAll<HTMLElement>('[data-snap]')] : [];
  if (!root || !button || cards.length < 2) return () => {};

  let order = cards.slice(); // order[0] is on top
  let busy = false;
  let timer = 0;

  const place = () => {
    order.forEach((card, i) => {
      card.style.setProperty('--pos', String(i));
      if (i === 0) card.removeAttribute('aria-hidden');
      else card.setAttribute('aria-hidden', 'true');
    });
  };

  const next = () => {
    if (busy) return;
    const top = order[0];
    order = [...order.slice(1), top];
    if (REDUCED.matches) {
      place();
      return;
    }
    busy = true;
    top.classList.add('is-flying');
    place();
    // While it flies it keeps a top layer (.is-flying), then drops behind the rest and slides in.
    timer = window.setTimeout(() => {
      top.classList.remove('is-flying');
      place();
      busy = false;
    }, FLY);
  };

  button.addEventListener('click', next);
  return () => {
    button.removeEventListener('click', next);
    window.clearTimeout(timer);
  };
}
