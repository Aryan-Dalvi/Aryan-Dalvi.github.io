import { getCollection } from 'astro:content';

/** Published projects, newest first. Drafts show in `npm run dev` only. */
export async function getProjects() {
  const all = await getCollection('projects', ({ data }) => import.meta.env.DEV || !data.draft);
  return all.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

/** Chapters in story order, each with its projects (oldest first, so the chapter reads forward). */
export async function getStory() {
  const [chapters, projects, interests] = await Promise.all([
    getCollection('chapters'),
    getProjects(),
    getCollection('interests'),
  ]);
  return chapters
    .sort((a, b) => a.data.order - b.data.order)
    .map((chapter) => ({
      chapter,
      projects: projects
        .filter((p) => p.data.chapter.id === chapter.id)
        .sort((a, b) => a.data.date.valueOf() - b.data.date.valueOf()),
      interests: interests.filter((i) => i.data.chapter?.id === chapter.id),
    }));
}
