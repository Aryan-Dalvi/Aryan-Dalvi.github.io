import { getCollection, type CollectionEntry } from 'astro:content';

export type Project = CollectionEntry<'projects'>;

/** Published projects. Drafts show in `npm run dev` only. */
async function published() {
  return getCollection('projects', ({ data }) => import.meta.env.DEV || !data.draft);
}

/**
 * Projects in story order: by chapter, then oldest first within a chapter,
 * so the list reads as a path from SCDF to campus to the wider world.
 */
export async function getProjects(): Promise<Project[]> {
  const [projects, chapters] = await Promise.all([published(), getCollection('chapters')]);
  const order = new Map(chapters.map((c) => [c.id, c.data.order]));
  return projects.sort(
    (a, b) =>
      (order.get(a.data.chapter.id) ?? 0) - (order.get(b.data.chapter.id) ?? 0) ||
      a.data.date.valueOf() - b.data.date.valueOf(),
  );
}

/** Chapters in story order, each with its projects. */
export async function getStory() {
  const [chapters, projects] = await Promise.all([getCollection('chapters'), getProjects()]);
  return chapters
    .sort((a, b) => a.data.order - b.data.order)
    .map((chapter) => ({
      chapter,
      projects: projects.filter((p) => p.data.chapter.id === chapter.id),
    }));
}

export const year = (d: Date) => d.getUTCFullYear();
export const pad = (n: number) => String(n).padStart(2, '0');
