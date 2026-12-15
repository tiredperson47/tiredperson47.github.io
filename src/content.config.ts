import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use a lowercase, hyphen-separated identifier.');
const date = z.union([
  z.iso.date(),
  z.date()
    .refine((value) => value.toISOString().endsWith('T00:00:00.000Z'), 'Use a calendar date (YYYY-MM-DD).')
    .transform((value) => value.toISOString().slice(0, 10))
    .pipe(z.iso.date()),
]);
const identifiers = z.array(slug).refine((values) => new Set(values).size === values.length, 'Remove duplicate identifiers.');
const base = z.object({
  title: z.string().trim().min(1),
  slug: slug.optional(),
  description: z.string().trim().optional(),
  draft: z.boolean().default(false),
  featured: z.boolean().default(false),
  seoTitle: z.string().trim().min(1).optional(),
  seoDescription: z.string().trim().min(1).optional(),
});
const folderId = ({ entry }: { entry: string }) => entry.split('/')[0];

const research = defineCollection({
  loader: glob({ base: './src/content/research', pattern: '*/index.md', generateId: folderId }),
  schema: ({ image }) => base.extend({
    publishedAt: date.optional(),
    updatedAt: date.optional(),
    category: z.enum(['security-research', 'lab-writeup', 'competition', 'writeup', 'engineering', 'notes']),
    tags: identifiers,
    difficulty: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
    author: z.string().trim().min(1).default('Ryan Wong'),
    coverImage: image().optional(),
    socialImage: image().optional(),
    relatedPosts: identifiers.default([]),
    roadmapNodes: z.array(z.string()).default([]),
    prerequisites: z.array(z.string()).default([]),
    legacyId: z.number().int().nonnegative().optional(),
    legacyFilename: z.string().regex(/^[\w-]+\.md$/).optional(),
  }).superRefine((entry, context) => {
    if (!entry.draft) {
      for (const field of ['description', 'publishedAt'] as const) {
        if (!entry[field]) context.addIssue({ code: 'custom', path: [field], message: 'Required for a published article.' });
      }
    }
    if (entry.updatedAt && entry.publishedAt && entry.updatedAt < entry.publishedAt) {
      context.addIssue({ code: 'custom', path: ['updatedAt'], message: 'Must be on or after the publication date.' });
    }
    if (entry.legacyFilename && entry.legacyId === undefined) {
      context.addIssue({ code: 'custom', path: ['legacyId'], message: 'Required when preserving a legacy filename.' });
    }
  }),
});
export const collections = { research };
