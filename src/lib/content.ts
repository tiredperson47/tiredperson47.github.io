import { getCollection, type CollectionEntry } from 'astro:content';
import { blogsPath } from '../config/site.mjs';
import { findMilestone, publicMilestones, registry } from '../data/roadmap';
import type { Evidence } from '../features/roadmap/types';

type Article = CollectionEntry<'research'>;

function entrySlug(entry: Article) {
  const folder = entry.filePath?.split('/').at(-2) ?? entry.id;
  const slug = entry.data.slug ?? folder;
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
    throw new Error(`${entry.filePath}: use a lowercase, hyphen-separated slug.`);
  }
  return slug;
}

export const blogUrl = (slug: string) => `${blogsPath}${slug}/`;
export const tagUrl = (tag: string) => `${blogsPath}?tag=${encodeURIComponent(tag)}`;

function prepare(entries: Article[]) {
  const slugs = new Set<string>();
  return entries.map((entry) => {
    const slug = entrySlug(entry);
    if (slugs.has(slug)) throw new Error(`${entry.filePath}: duplicate slug "${slug}".`);
    slugs.add(slug);
    return { ...entry, slug };
  });
}

async function loadContent() {
  const allArticles = prepare(await getCollection('research'));
  const articlesBySlug = new Map(allArticles.map((entry) => [entry.slug, entry]));
  const oldIds = new Set<number>();

  for (const article of allArticles) {
    const { relatedPosts, roadmapNodes, legacyId, draft } = article.data;
    for (const slug of relatedPosts) {
      const related = articlesBySlug.get(slug);
      if (!related || slug === article.slug || (!draft && related.data.draft)) {
        throw new Error(`${article.filePath}: invalid relatedPosts entry "${slug}".`);
      }
    }
    for (const id of roadmapNodes) {
      const milestone = findMilestone(id);
      if (!milestone || (!draft && milestone.draft)) {
        throw new Error(`${article.filePath}: unavailable roadmapNodes entry "${id}".`);
      }
    }
    if (legacyId !== undefined) {
      if (oldIds.has(legacyId)) throw new Error(`${article.filePath}: duplicate legacyId ${legacyId}.`);
      oldIds.add(legacyId);
    }
  }
  for (const node of registry.milestones) {
    for (const slug of node.relatedPosts) {
      const article = articlesBySlug.get(slug);
      if (!article || (!node.draft && article.data.draft)) {
        throw new Error(`milestones.yaml [${node.id}]: relatedPosts references unavailable content "${slug}".`);
      }
    }
  }

  return allArticles.sort((a, b) =>
    (b.data.publishedAt ?? '').localeCompare(a.data.publishedAt ?? '') || a.slug.localeCompare(b.slug));
}

let cached: ReturnType<typeof loadContent> | undefined;
const content = () => import.meta.env.DEV ? loadContent() : (cached ??= loadContent());

export const getArticles = async () => (await content()).filter(({ data }) => import.meta.env.DEV || !data.draft);
export const readingMinutes = (body = '') => Math.max(1, Math.ceil(body.trim().split(/\s+/u).length / 225));
export const formatDate = (date: string) =>
  new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date));

export function articleSummary(article: Awaited<ReturnType<typeof getArticles>>[number]) {
  const { data, slug } = article;
  return {
    slug,
    title: data.title,
    description: data.description ?? '',
    category: data.category,
    tags: data.tags,
    publishedAt: data.publishedAt,
    legacyId: data.legacyId,
    href: blogUrl(slug),
  };
}

export function relatedArticles(article: Awaited<ReturnType<typeof getArticles>>[number],
  all: Awaited<ReturnType<typeof getArticles>>) {
  const explicit = article.data.relatedPosts.flatMap((slug) => all.find((item) => item.slug === slug) ?? []);
  if (explicit.length) return explicit;
  const score = (item: typeof article) => item.data.tags.filter((tag) => article.data.tags.includes(tag)).length;
  return all.filter((item) => item.slug !== article.slug && score(item) > 0)
    .sort((a, b) => score(b) - score(a))
    .slice(0, 3);
}

export function linkedMilestones(slug: string, ids: string[]) {
  const referenced = new Set(ids.flatMap((id) => findMilestone(id)?.id ?? []));
  return publicMilestones().filter((item) =>
    referenced.has(item.id) || item.relatedPosts.includes(slug));
}

export async function milestoneEvidence() {
  const articles = await getArticles();
  const links = new Map<string, Evidence[]>();
  for (const article of articles) {
    for (const node of linkedMilestones(article.slug, article.data.roadmapNodes)) {
      if (!links.has(node.id)) links.set(node.id, []);
      links.get(node.id)!.push({
        href: blogUrl(article.slug), title: article.data.title, description: article.data.description ?? '',
      });
    }
  }
  return links;
}
