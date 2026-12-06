// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// On GitHub Pages the deploy workflow sets these from actions/configure-pages:
//   SITE_URL  = https://aryan-dalvi.github.io
//   BASE_PATH = "/" (this is a user site, served from the domain root)
export default defineConfig({
  site: process.env.SITE_URL ?? 'http://localhost:4321',
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'ignore',
  integrations: [sitemap()],
  compressHTML: true,
  // Every internal link is fetched as soon as the pointer rests on it (or it scrolls into view
  // where marked), so clicks feel instant. Page swaps are handled by <ClientRouter />.
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
});
