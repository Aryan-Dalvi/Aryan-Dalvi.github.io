/**
 * Light / dark. Dark is the default. Layout.astro's inline script puts the saved choice on <html
 * data-theme> before the first paint; this wires up the switch (components/ThemeSwitch.astro).
 * A flip fades the colour tokens over half a second (CSS transitions on the registered tokens, see
 * the top of global.css), so videos keep playing and scrolling stays live throughout.
 */
export type Theme = 'dark' | 'light';

const KEY = 'theme';
const COLORS: Record<Theme, string> = { dark: '#17191a', light: '#fbfbf9' };
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');

export const currentTheme = (): Theme =>
  document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';

function apply(theme: Theme, fade: boolean): void {
  const html = document.documentElement;
  if (fade && !REDUCED.matches) {
    html.classList.add('theme-fading');
    window.clearTimeout(Number(html.dataset.fadeTimer));
    html.dataset.fadeTimer = String(window.setTimeout(() => html.classList.remove('theme-fading'), 650));
  }
  html.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLORS[theme]);
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content', theme);
  for (const b of document.querySelectorAll('[data-theme-switch]')) {
    b.setAttribute('aria-checked', String(theme === 'dark'));
  }
  window.dispatchEvent(new CustomEvent('theme:change', { detail: theme }));
}

export function initThemeSwitch(): void {
  apply(currentTheme(), false);
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-theme-switch]')) {
    b.addEventListener('click', () => {
      const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(KEY, next);
      } catch {
        /* private mode: the choice lasts for this page only */
      }
      apply(next, true);
    });
  }
}
