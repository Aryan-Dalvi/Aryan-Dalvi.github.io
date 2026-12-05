import { defineCollection, reference } from 'astro:content';
import { glob, file } from 'astro/loaders';
import { z } from 'astro/zod';

/**
 * The site is organised as a story, not a list.
 * A *chapter* is one theme or period of your life ("Fixing my own dorm life", ...).
 * Every project and interest points at the chapter it belongs to, and the home page
 * walks the chapters in `order`, so the projects read as a flow.
 */
const chapters = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/chapters' }),
  schema: z.object({
    title: z.string(),
    order: z.number(),
    period: z.string().optional(), // e.g. "2025 – 2026"
    summary: z.string(),
  }),
});

const projects = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/projects' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      tagline: z.string(),
      chapter: reference('chapters'),
      date: z.coerce.date(),
      // The storyline fields: why it started and what it changed out in the world.
      spark: z.string().describe('The real-world moment or problem that started it'),
      impact: z.string().optional().describe('What changed for people because of it'),
      role: z.string().optional(),
      team: z.array(z.string()).default([]),
      stack: z.array(z.string()).default([]),
      tags: z.array(z.string()).default([]),
      links: z
        .array(z.object({ label: z.string(), href: z.url() }))
        .default([]),
      cover: image().optional(),
      featured: z.boolean().default(false),
      draft: z.boolean().default(false),
    }),
});

const interests = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/interests' }),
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
    album: z.string().optional(),
    date: z.coerce.date().optional(),
  }),
});

export const collections = { chapters, projects, interests, photos };
