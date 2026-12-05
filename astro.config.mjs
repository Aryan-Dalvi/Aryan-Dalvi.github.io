// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// SITE_URL is set at deploy time (e.g. https://aryandalvi.com or https://leportfolio.<account>.workers.dev).
export default defineConfig({
  site: process.env.SITE_URL ?? 'http://localhost:4321',
  integrations: [sitemap()],
  compressHTML: true,
});
