// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// On GitHub Pages the deploy workflow sets these from actions/configure-pages:
//   SITE_URL  = https://aryan-dalvi.github.io
//   BASE_PATH = /LePortfolio  (or "/" if the repo is renamed to Aryan-Dalvi.github.io)
export default defineConfig({
  site: process.env.SITE_URL ?? 'http://localhost:4321',
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'ignore',
  integrations: [sitemap()],
  compressHTML: true,
});
