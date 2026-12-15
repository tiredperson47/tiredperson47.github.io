import rawMilestones from '../../content/roadmap/milestones.yaml?raw';
import rawRelationships from '../../content/roadmap/relationships.yaml?raw';
import rawLayout from '../../content/roadmap/layout.yaml?raw';
import { readRegistry } from './registry.mjs';

export const detailSources = import.meta.glob<string>('../../content/roadmap/details/**/*.md', {
  eager: true, import: 'default', query: '?raw',
});

const base = '../../content/roadmap/';
export const registry = readRegistry(
  rawMilestones, rawRelationships, rawLayout,
  new Set(Object.keys(detailSources).map((path) => path.slice(base.length))),
);

export type Milestone = (typeof registry.milestones)[number];
export type Relationship = (typeof registry.edges)[number];

export const findMilestone = (id: string): Milestone | undefined => registry.ids.get(id);
export const publicMilestones = () => registry.milestones.filter((item) => import.meta.env.DEV || !item.draft);
export const milestoneUrl = (id: string) => `/roadmap/?node=${encodeURIComponent(id)}`;
