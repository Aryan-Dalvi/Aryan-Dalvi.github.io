/**
 * The contents list on the right. The section that crosses a line about a third of the way down
 * the screen is the current one: its entry is highlighted, the rail segments before it are full,
 * and its own segment fills as the section is read. Clicking an entry scrolls there (nav.ts makes
 * same-page links scroll smoothly), and the highlight follows the scroll on the way.
 */
const PROBE = 0.35; // where on the screen a section counts as "the one being read"

export function initContents(): () => void {
  const nav = document.querySelector<HTMLElement>('[data-contents]');
  if (!nav) return () => {};
  const links = Array.from(nav.querySelectorAll<HTMLAnchorElement>('[data-contents-link]'));
  const fills = links.map((a) => a.querySelector<HTMLElement>('.contents__fill'));
  const sections = links.map((a) => document.getElementById(a.dataset.contentsLink ?? ''));
  let current = -1;
  let raf = 0;
  let pinned: number | null = null; // an entry just clicked stays highlighted until the visitor scrolls themselves

  /** Top of an element in the document, ignoring transforms. */
  const docTop = (el: HTMLElement) => {
    let y = 0;
    for (let n: HTMLElement | null = el; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
    return y;
  };

  function update() {
    raf = 0;
    // Over the last screen of the page the reading line slides down to the bottom edge, so short
    // sections at the end still get their turn instead of being skipped.
    const remaining = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
    const tail = Math.min(1, Math.max(0, 1 - remaining / window.innerHeight));
    const probe = window.scrollY + window.innerHeight * (PROBE + (1 - PROBE) * tail * tail);
    const atEnd = remaining <= 2;
    const tops = sections.map((s) => (s ? docTop(s) : Infinity));
    let i = 0;
    tops.forEach((t, k) => {
      if (t <= probe) i = k;
    });
    if (atEnd) i = sections.length - 1;
    if (pinned !== null) i = pinned;

    sections.forEach((s, k) => {
      let p = 0;
      if (k < i) p = 1;
      else if (k === i && s) p = atEnd && pinned === null ? 1 : Math.min(1, Math.max(0, (probe - tops[k]) / Math.max(1, s.offsetHeight)));
      fills[k]?.style.setProperty('transform', `scaleY(${p.toFixed(3)})`);
    });

    if (i !== current) {
      current = i;
      links.forEach((a, k) => {
        if (k === i) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
    }
  }

  const schedule = () => {
    if (!raf) raf = requestAnimationFrame(update);
  };

  const onClick = (e: Event) => {
    const k = links.indexOf(e.currentTarget as HTMLAnchorElement);
    if (k < 0) return;
    pinned = k;
    schedule();
  };
  const unpin = () => {
    if (pinned === null) return;
    pinned = null;
    schedule();
  };
  const unpinOn = ['wheel', 'touchstart', 'keydown'] as const;

  links.forEach((a) => a.addEventListener('click', onClick));
  unpinOn.forEach((name) => window.addEventListener(name, unpin, { passive: true }));
  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule);
  update();
  // Images and fonts can shift section positions after load.
  const late = window.setTimeout(update, 600);

  return () => {
    cancelAnimationFrame(raf);
    clearTimeout(late);
    links.forEach((a) => a.removeEventListener('click', onClick));
    unpinOn.forEach((name) => window.removeEventListener(name, unpin));
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
  };
}
