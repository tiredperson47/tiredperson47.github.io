import rss from '@astrojs/rss';
import type { APIRoute } from 'astro';
import { getArticles, blogUrl } from '../lib/content';

export const GET: APIRoute = async ({ site }) => rss({
  title: 'TiredPerson',
  description: 'Technical investigations, lab write-ups, and competition reports by Ryan Wong.',
  site: site!,
  items: (await getArticles()).filter(({ data }) => !data.draft && data.publishedAt).map(({ data, slug }) => ({
    title: data.title,
    description: data.description,
    pubDate: new Date(data.publishedAt!),
    link: blogUrl(slug),
    categories: data.tags,
  })),
});
