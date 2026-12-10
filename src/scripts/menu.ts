/**
 * The side menu (components/SiteMenu.astro), with iverson.inc's motion, timings and eases:
 *
 * - Opening: the white card unrolls downwards from the name bar (clip-path, 1.2 s expo.out) while the
 *   name grows a touch; the rows drop in from 30 px above and fade up, from the bottom row upwards,
 *   0.05 s apart, starting 0.22 s in. Closing rolls the card back up in 0.6 s and blinks the rows out.
 * - It fades in once the page shows, opens unless the page is already scrolled, folds up once you
 *   scroll past 130 px, opens again back at the top or as you reach the end of the page. A click on
 *   the bar opens or closes it at any time. Hovering the bar draws its two dots together.
 * - The dot: rests beside the section you're in (if any). Rows are the full width of the card, so the
 *   pointer only has to be level with a row. The dot glides there (0.5 s power3), that row turns
 *   full strength and the others dim to 60 %, and the rows near the dot are pushed out to the right
 *   by up to 12 px on a bell curve around it. Once you're moving from row to row, a fast glide widens
 *   the curve so the rows it passes swell out too, like a wave. Leaving the list sends the dot back.
 *
 * Phones (under 768 px): the card is a bar across the top (in its own strip, global.css), starts
 * closed and closes when you scroll.
 * Reduced motion: everything jumps straight to its end state.
 */
import { ease, fromTo, kill, set, to } from './tween';
import { getLenis } from './smooth-scroll';

const OPEN_SCALE = 0.85; // the name, open
const SHUT_SCALE = 5 / 7; // the name, closed
const PUSH = 12; // px, how far the row beside the dot moves out
const SIGMA = 7; // px, the width of the bell curve when the dot is still or making its first move
const SIGMA_FAST = 15; // px added at full speed
const FOLD_AT = 130; // px scrolled before the card folds up
const END_ZONE = 0.15; // of a screen: how near the end of the page it opens again
const ENTER_DELAY = 0.5; // s after the page shows
const MOBILE = window.matchMedia('(max-width: 767px)');
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

type State = Record<string, number>;

export function initMenu(): void {
  const root = document.querySelector<HTMLElement>('[data-menu]');
  if (!root) return;
  const bg = root.querySelector<HTMLElement>('[data-menu-bg]')!;
  const edge = root.querySelector<HTMLElement>('[data-menu-edge]')!;
  const bar = root.querySelector<HTMLElement>('[data-menu-bar]')!;
  const toggle = root.querySelector<HTMLButtonElement>('[data-menu-toggle]')!;
  const name = root.querySelector<HTMLElement>('[data-menu-name]')!;
  const home = root.querySelector<HTMLAnchorElement>('[data-menu-home]')!;
  const list = root.querySelector<HTMLElement>('[data-menu-list]')!;
  const marker = root.querySelector<HTMLElement>('[data-menu-marker]')!;
  const foot = root.querySelector<HTMLElement>('[data-menu-foot]')!;
  const dotL = root.querySelector<SVGCircleElement>('[data-menu-dot-l]')!;
  const dotR = root.querySelector<SVGCircleElement>('[data-menu-dot-r]')!;
  const rows = [...root.querySelectorAll<HTMLElement>('[data-menu-item]')].map((li) => ({
    li,
    label: li.querySelector<HTMLElement>('[data-menu-label]')!,
    st: { y: 0, o: 0 } as State,
  }));
  const footer = { li: foot, label: foot, st: { y: 0, o: 0 } as State };

  // ---- what moves ----
  const panel: State = { o: 0 };
  const clip: State = { pct: 0 };
  const nm: State = { s: SHUT_SCALE };
  const dot: State = { y: 0, o: 0 };
  const push: State = { v: 0 }; // 0..1, how strongly rows are pushed out
  const width: State = { v: SIGMA }; // the bell curve's width
  const dots: State = { l: 1.5, r: 8.5 };

  let shutPct = 0; // the share of the card hidden when closed: all but the name bar
  let cardH = 0;
  const measure = () => {
    cardH = root.offsetHeight;
    shutPct = cardH ? ((cardH - bar.offsetHeight) / cardH) * 100 : 0;
  };
  measure();
  clip.pct = shutPct;

  const centre = (i: number) => rows[i].li.offsetTop + rows[i].li.offsetHeight / 2;

  // ---- drawing ----
  const drawRow = (r: { li: HTMLElement; label: HTMLElement; st: State }, x = 0) => {
    r.label.style.transform = `translate3d(${x.toFixed(3)}px, ${r.st.y.toFixed(3)}px, 0)`;
    r.li.style.opacity = String(r.st.o);
    r.li.style.visibility = r.st.o <= 0 ? 'hidden' : 'visible';
  };
  const draw = () => {
    root.style.opacity = String(panel.o);
    bg.style.clipPath = `inset(0 0 ${clip.pct.toFixed(3)}% 0 round 4px)`;
    edge.style.height = `${(cardH * (1 - clip.pct / 100)).toFixed(2)}px`;
    name.style.transform = `scale(${nm.s.toFixed(4)})`;
    const s = width.v;
    for (const r of rows) {
      const a = centre(rows.indexOf(r)) - dot.y;
      drawRow(r, PUSH * push.v * Math.exp(-(a * a) / (2 * s * s)));
    }
    drawRow(footer);
    marker.style.transform = `translate3d(0, ${dot.y.toFixed(3)}px, 0)`;
    marker.style.opacity = String(dot.o);
    marker.style.visibility = dot.o <= 0 ? 'hidden' : 'visible';
    dotL.setAttribute('cx', dots.l.toFixed(3));
    dotR.setAttribute('cx', dots.r.toFixed(3));
  };

  // ---- open / closed ----
  let open = false;
  let scrolledAway = false; // the reader has scrolled down since the page loaded

  const animateCard = (o: boolean) => {
    const all = [...rows, footer];
    if (REDUCED) {
      set(clip, { pct: o ? 0 : shutPct });
      set(nm, { s: o ? OPEN_SCALE : SHUT_SCALE });
      for (const r of all) set(r.st, { o: o ? 1 : 0, y: 0 });
      draw();
      return;
    }
    to(clip, { pct: o ? 0 : shutPct }, { duration: o ? 1.2 : 0.6, ease: ease.expoOut, onUpdate: draw });
    to(nm, { s: o ? OPEN_SCALE : SHUT_SCALE }, { duration: o ? 1.2 : 0.6, ease: ease.expoOut, onUpdate: draw });
    for (const r of all) kill(r.st);
    if (o) {
      all.forEach((r, i) => {
        const at = 0.22 + (all.length - 1 - i) * 0.05; // the bottom row first
        fromTo(r.st, { y: -30 }, { y: 0 }, { duration: 1.2, delay: at, ease: ease.expoOut, onUpdate: draw });
        fromTo(r.st, { o: 0 }, { o: 1 }, { duration: 0.3, delay: at, ease: ease.linear, onUpdate: draw });
      });
    } else {
      for (const r of all) to(r.st, { o: 0 }, { duration: 0.1, ease: ease.linear, onUpdate: draw });
    }
  };

  const setOpen = (o: boolean) => {
    if (o === open) return;
    open = o;
    root.classList.toggle('is-open', o);
    toggle.setAttribute('aria-expanded', String(o));
    animateCard(o);
    if (o) rest(false, 0.75);
    else hideDot();
  };

  // ---- the dot ----
  let dotOn = false; // showing
  let dotAt = -1; // the row it's at or heading for
  let moves = 0; // row-to-row moves since the pointer came in
  let lastY = 0;
  let lastT = 0;
  let hovering = false;

  const onGlide = () => {
    // Speed in px per 60 Hz frame, so the wave looks the same on any screen.
    const now = performance.now();
    const dt = lastT ? Math.max(1, now - lastT) : 1000 / 60;
    lastT = now;
    const speed = (Math.abs(dot.y - lastY) * (1000 / 60)) / dt;
    lastY = dot.y;
    width.v = moves >= 2 && !REDUCED ? SIGMA + SIGMA_FAST * Math.min(1, speed / 1.5) : SIGMA;
    draw();
  };

  const glideTo = (y: number) => {
    lastT = 0;
    to(dot, { y }, { duration: 0.5, ease: ease.power3Out, onUpdate: onGlide });
  };

  const moveDot = (i: number, opts: { delay?: number; hover?: boolean } = {}) => {
    const y = centre(i);
    if (dotOn) {
      if (i === dotAt) return;
      dotAt = i;
      if (REDUCED) {
        set(dot, { y });
        draw();
        return;
      }
      moves = opts.hover ? moves + 1 : 0;
      glideTo(y);
      return;
    }
    dotOn = true;
    dotAt = i;
    moves = 0;
    kill(dot);
    dot.y = y;
    lastY = y;
    width.v = SIGMA;
    if (REDUCED) {
      push.v = 1;
      dot.o = 1;
      draw();
      return;
    }
    to(dot, { o: 1 }, { duration: 0.3, delay: opts.delay ?? 0, ease: ease.linear, onUpdate: draw });
    fromTo(push, { v: 0 }, { v: 1 }, { duration: 0.4, delay: opts.delay ?? 0, ease: ease.power2Out, onUpdate: draw });
  };

  const hideDot = () => {
    dotOn = false;
    dotAt = -1;
    moves = 0;
    kill(dot);
    to(dot, { o: 0 }, { duration: REDUCED ? 0 : 0.25, ease: ease.linear, onUpdate: draw });
    if (REDUCED) {
      set(push, { v: 0 });
      draw();
    } else to(push, { v: 0 }, { duration: 0.3, ease: ease.power2Out, onUpdate: draw });
  };

  /** The row for the section in view, or -1. */
  const current = (): number => {
    const fixed = root.dataset.current;
    if (fixed) return rows.findIndex((r) => r.li.dataset.section === fixed);
    // The last section to have reached the middle of the screen (so a gap between two sections
    // still counts as the one above it; "In the works" sits inside Projects and wins over it).
    const line = window.innerHeight * 0.5;
    let found = -1;
    let top = -Infinity;
    rows.forEach((r, i) => {
      const id = r.li.dataset.section;
      const el = id ? document.getElementById(id) : null;
      if (!el) return;
      const t = el.getBoundingClientRect().top;
      if (t <= line && t >= top) {
        found = i;
        top = t;
      }
    });
    return found;
  };

  /** Back to the section you're in, or away if none; optionally lift the dimmed rows back up. */
  const rest = (undim: boolean, delay = 0) => {
    const i = current();
    if (i >= 0) moveDot(i, { delay });
    else if (dotOn || dot.o > 0) hideDot();
    if (undim) for (const r of rows) to(r.st, { o: 1 }, { duration: REDUCED ? 0 : 0.4, ease: ease.power2Out, onUpdate: draw });
  };

  const hover = (i: number) => {
    if (!open) return;
    moveDot(i, { hover: true });
    rows.forEach((r, j) =>
      to(r.st, { o: j === i ? 1 : 0.6 }, { duration: REDUCED ? 0 : 0.4, ease: ease.power2Out, onUpdate: draw }),
    );
  };

  rows.forEach((r, i) => {
    r.li.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch') return;
      hovering = true;
      hover(i);
    });
    r.li.addEventListener('focusin', () => hover(i));
  });
  list.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'touch') return;
    hovering = false;
    if (open) rest(true);
  });
  list.addEventListener('focusout', (e) => {
    if (!list.contains(e.relatedTarget as Node | null) && !hovering && open) rest(true);
  });

  // ---- the bar ----
  bar.addEventListener('pointerenter', () => {
    if (REDUCED) return;
    to(dots, { l: 2.5, r: 7.5 }, { duration: 0.6, ease: ease.expoOut, onUpdate: draw });
  });
  bar.addEventListener('pointerleave', () => {
    if (REDUCED) return;
    to(dots, { l: 1.5, r: 8.5 }, { duration: 0.6, ease: ease.expoOut, onUpdate: draw });
  });
  toggle.addEventListener('click', () => setOpen(!open));

  // The name goes home; on the home page that's a glide back to the top.
  home.addEventListener('click', (e) => {
    if (home.hasAttribute('data-tx-link') || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(0);
    else window.scrollTo({ top: 0, behavior: REDUCED ? 'auto' : 'smooth' });
  });

  // ---- scrolling ----
  // iverson opens it again half a screen before the end; this page ends on a short contact section, so
  // it opens a little later, once "In the works" has scrolled up clear of the card.
  const nearEnd = () =>
    window.scrollY + window.innerHeight * (1 + END_ZONE) >= document.documentElement.scrollHeight;
  let past = window.scrollY > FOLD_AT;
  let end = nearEnd();
  let lastCurrent = current();
  let mobileFrom = window.scrollY;
  scrolledAway = past;

  const onScroll = () => {
    if (MOBILE.matches) {
      if (open && Math.abs(window.scrollY - mobileFrom) > 8) setOpen(false);
      return;
    }
    const p = window.scrollY > FOLD_AT;
    if (p !== past) {
      past = p;
      if (p) {
        scrolledAway = true;
        setOpen(false);
      } else setOpen(true);
    }
    const e = nearEnd();
    if (e !== end) {
      end = e;
      setOpen(e);
    }
    const c = current();
    if (c !== lastCurrent) {
      lastCurrent = c;
      if (open && !hovering) rest(false);
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  toggle.addEventListener('click', () => {
    mobileFrom = window.scrollY;
  });
  MOBILE.addEventListener('change', () => {
    if (MOBILE.matches) setOpen(false);
  });

  window.addEventListener('resize', () => {
    measure();
    if (!open) set(clip, { pct: shutPct });
    draw();
  });

  draw();

  // ---- entrance: fade in once the page shows, opening unless you've already scrolled ----
  let entered = false;
  const enter = () => {
    if (entered) return;
    entered = true;
    measure();
    clip.pct = open ? 0 : shutPct;
    if (REDUCED) {
      set(panel, { o: 1 });
      draw();
      if (!MOBILE.matches && (!scrolledAway || end)) setOpen(true);
      return;
    }
    to(panel, { o: 1 }, {
      duration: 1,
      delay: ENTER_DELAY,
      ease: ease.linear,
      onUpdate: draw,
      onStart: () => {
        root.classList.add('is-ready');
        if (!MOBILE.matches && (!scrolledAway || end)) setOpen(true);
      },
    });
  };
  window.addEventListener('page:reveal', enter, { once: true });
}
