import { getCollection, type CollectionEntry } from 'astro:content';

/**
 * The projects shown on the site, in the order of the home page list: by `order` (1 first), then any
 * project without an `order`, newest first. Drafts are left out. The "Next project" at the foot of
 * each project page follows the same order.
 */
export async function shownProjects(): Promise<CollectionEntry<'projects'>[]> {
  const all = await getCollection('projects', ({ data }) => !data.draft);
  return all.sort(
    (a, b) =>
      (a.data.order ?? Infinity) - (b.data.order ?? Infinity) ||
      b.data.date.getTime() - a.data.date.getTime(),
  );
}
