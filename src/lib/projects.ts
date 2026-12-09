import { getCollection, type CollectionEntry } from 'astro:content';

type Project = CollectionEntry<'projects'>;

/** By `order` (1 first), then any project without an `order`, newest first. */
const byOrder = (list: Project[]) =>
  list.sort(
    (a, b) =>
      (a.data.order ?? Infinity) - (b.data.order ?? Infinity) ||
      b.data.date.getTime() - a.data.date.getTime(),
  );

/**
 * The finished projects, each with a chapter on the home page and a page of its own, in the order of
 * the home page list. The "Next project" at the foot of each project page follows the same order.
 * Drafts and coming-soon projects are left out.
 */
export async function shownProjects(): Promise<Project[]> {
  return byOrder(await getCollection('projects', ({ data }) => !data.draft && !data.comingSoon));
}

/** The projects listed under "In the works": coming soon, not drafts. */
export async function comingSoonProjects(): Promise<Project[]> {
  return byOrder(await getCollection('projects', ({ data }) => !data.draft && data.comingSoon));
}
