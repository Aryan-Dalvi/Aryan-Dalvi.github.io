import { defineCollection, reference } from 'astro:content';
import { glob, file } from 'astro/loaders';
import { z } from 'astro/zod';

/**
 * The site is organised as a story, not a list.
 * A *chapter* is one period of your life ("On the frontline at SCDF", ...).
 * Every project points at the chapter it belongs to. The home page lists projects in
 * story order (chapter order, then date), so they read as a path rather than a pile.
 */
const chapters = defineCollection({
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/chapters' }),
  schema: z.object({
    title: z.string(),
    order: z.number(),
    period: z.string().optional(), // e.g. "2025 – 2026"
    summary: z.string(),
  }),
});

const projects = defineCollection({
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/projects' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      tagline: z.string(),
      chapter: reference('chapters'),
      date: z.coerce.date(),
      /** Place in the Projects list on the home page: 1 comes first. Projects without one follow, newest first. */
      order: z.number().optional(),
      /** Where it happened, shown beside the title: "SCDF", "NUS AISoc", "Visa LifeHack 2026". */
      org: z.string().optional(),
      /** One headline number, e.g. "4 h → 10 min a week". */
      metric: z.string().optional(),
      // The storyline fields: why it started and what it changed out in the world.
      spark: z.string().optional().describe('The real-world moment or problem that started it'),
      impact: z.string().optional().describe('What changed for people because of it'),
      role: z.string().optional(),
      team: z.array(z.string()).default([]),
      stack: z.array(z.string()).default([]),
      links: z.array(z.object({ label: z.string(), href: z.url() })).default([]),
      /** The app's App Store page. Shows a "Download on the App Store" badge in the hover brief and under the title on its page. */
      appStore: z.url().optional(),
      /** 16:10 image. Generated covers live in src/assets/covers/ (see scripts/covers.mjs). */
      cover: image().optional(),
      /** A demo or pitch clip that plays inside the card on hover: a path under public/, e.g. "/projects/gtfo.mp4". */
      video: z.string().optional(),
      /** A sharper 16:9 cut of the clip for the details page hero (16:9, up to ~1360 px wide), e.g. "/projects/gtfo-hero.mp4". Falls back to `video`. */
      heroVideo: z.string().optional(),
      // 'contain' shows the whole frame on black (for clips whose edges matter, like manim renders)
      mediaFit: z.enum(['cover', 'contain']).optional(),
      // true for a light cover (like the YearnOut icon on white): no dark scrim, the name sits in ink
      lightCover: z.boolean().optional(),
      /**
       * true lists the project under "In the works" after the projects (name, tagline and a
       * "coming soon" tag only): no chapter, no page, nothing to click. Delete the line once it's done.
       */
      comingSoon: z.boolean().default(false),
      /** true hides the project everywhere (no chapter, no page, not in "In the works") but keeps its file and media. */
      draft: z.boolean().default(false),
    }),
});

/** Personal interests. Files starting with "_" are ignored, so _example.md stays a template. */
const interests = defineCollection({
  loader: glob({ pattern: '**/[^_]*.md', base: './src/content/interests' }),
  schema: z.object({
    title: z.string(),
    blurb: z.string(),
    chapter: reference('chapters').optional(),
    order: z.number().default(100),
  }),
});

/** Photo captions. The images themselves live in src/assets/photos/<album>/. */
const photos = defineCollection({
  loader: file('./src/data/photos.json'),
  schema: z.object({
    id: z.string(), // file path relative to src/assets/photos, e.g. "hiking/rinjani.jpg"
    caption: z.string().optional(),
    /** What the photo shows, for screen readers. Falls back to the caption. */
    alt: z.string().optional(),
    album: z.string().optional(),
    date: z.coerce.date().optional(),
  }),
});

export const collections = { chapters, projects, interests, photos };
