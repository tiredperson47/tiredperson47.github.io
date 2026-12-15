import type { APIRoute } from 'astro';
import { publicMilestones, type Milestone } from '../../../data/roadmap';
import { roadmapMarkdown } from '../../../lib/roadmap-content';

export function getStaticPaths() {
  return publicMilestones().filter(({ details }) => details)
    .map((milestone) => ({ params: { id: milestone.id }, props: { milestone } }));
}

export const GET: APIRoute<{ milestone: Milestone }> = async ({ props }) =>
  Response.json({ html: await roadmapMarkdown(props.milestone, true) });
