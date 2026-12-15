import { z } from 'astro/zod';
import yaml from 'js-yaml';
import { currentQuarter, quarterPattern, resolveTemporalAnchor } from '../../features/roadmap/temporal.mjs';

export const types = ['milestone', 'competition', 'certification', 'organization', 'employment',
  'project', 'research', 'training', 'education', 'lab'];
export const statuses = ['completed', 'in-progress', 'planned', 'inactive'];
export const relationshipTypes = ['progression', 'prerequisite', 'related', 'planned-progression'];
export const routeId = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const identifier = z.string().regex(routeId, 'Expected a lowercase, hyphen-separated identifier.');
const quarter = z.string().regex(quarterPattern, 'Expected YYYY-Q1 through YYYY-Q4.');
const list = z.array(identifier).refine((items) => new Set(items).size === items.length, 'Duplicate identifiers.').default([]);
const note = z.string().trim().min(1).optional();
const anchor = z.strictObject({
  from: identifier.optional(),
  to: identifier.optional(),
  type: z.enum(relationshipTypes).optional(),
  at: z.union([z.enum(['node', 'start', 'end', 'source-quarter', 'target-quarter']), quarter]),
}).refine(({ from, to }) => Boolean(from) !== Boolean(to), 'Set exactly one of from or to.');
const timing = { approximate: z.boolean().optional(), note, anchors: z.array(anchor).optional() };
const timeline = z.union([
  z.strictObject({ quarter, ...timing }),
  z.strictObject({ year: z.number().int().min(1000).max(9999), ...timing }),
  z.strictObject({ start: quarter, end: z.union([quarter, z.literal('ongoing'), z.null()]).optional(), ...timing }),
]).nullable().optional();
const resourceUrl = z.string().refine((value) => {
  try { return ['https:', 'http:'].includes(new URL(value).protocol); }
  catch { return false; }
}, 'Expected an HTTP or HTTPS URL.');

const milestone = z.strictObject({
  id: identifier,
  legacyId: identifier.optional(),
  title: z.string().trim().min(1),
  shortLabel: z.string().trim().min(1).optional(),
  type: z.enum(types).default('milestone'),
  status: z.enum(statuses).optional(),
  categories: list,
  timeline,
  skills: z.array(z.string().trim().min(1)).default([]),
  description: z.string().default(''),
  details: z.string().regex(/^details\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.md$/i,
    'Expected a relative Markdown file in details/.').optional(),
  relatedPosts: list,
  links: z.array(z.strictObject({ label: z.string().trim().min(1), href: resourceUrl })).default([]),
  draft: z.boolean().default(false),
}).superRefine((item, ctx) => {
  if (!item.status && !item.draft) {
    ctx.addIssue({ code: 'custom', path: ['status'], message: 'Set the status before publishing.' });
  }
  const date = item.timeline;
  if (date && 'start' in date) {
    if (date.end === 'ongoing' && item.status && item.status !== 'in-progress') {
      ctx.addIssue({ code: 'custom', path: ['timeline', 'end'], message: 'Only in-progress experiences can end with ongoing.' });
    } else if (date.end && date.end !== 'ongoing' && date.end < date.start) {
      ctx.addIssue({ code: 'custom', path: ['timeline', 'end'], message: 'The end quarter precedes the start quarter.' });
    }
  }
});

const edge = z.strictObject({ source: identifier, target: identifier, type: z.enum(relationshipTypes) });
const coordinates = z.strictObject({ x: z.number(), y: z.number() });
const layout = z.strictObject({ skillTree: z.record(identifier, coordinates).default({}) });
export const isAncestry = (type) => type === 'progression' || type === 'prerequisite';

/**
 * @template T
 * @param {string} filename
 * @param {string} raw
 * @param {z.ZodType<T>} schema
 * @returns {T}
 */
function parseFile(filename, raw, schema) {
  let value;
  try {
    value = yaml.load(raw, { filename, schema: yaml.JSON_SCHEMA });
  } catch (error) {
    throw new Error(filename + ': ' + error.message);
  }
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new Error(filename + ':\n' + result.error.issues.map((issue) => {
    const entry = Array.isArray(value) && typeof issue.path[0] === 'number' ? value[issue.path[0]] : undefined;
    const name = entry?.id ?? entry?.source;
    return '  ' + (name ? '[' + name + '] ' : '') + issue.path.join('.') + ': ' + issue.message;
  }).join('\n'));
}

export function readMilestones(raw) {
  const milestones = parseFile('milestones.yaml', raw, z.array(milestone));
  const ids = new Map();
  for (const item of milestones) {
    for (const id of [item.id, item.legacyId].filter(Boolean)) {
      if (ids.has(id)) throw new Error('milestones.yaml [' + item.id + ']: duplicate identifier ' + id);
      ids.set(id, item);
    }
  }
  return { milestones, ids };
}

export function readRegistry(rawMilestones, rawEdges, rawLayout, availableDetails, now = new Date()) {
  const { milestones, ids } = readMilestones(rawMilestones);
  const known = new Set(milestones.map(({ id }) => id));
  const edges = parseFile('relationships.yaml', rawEdges, z.array(edge));
  const { skillTree } = parseFile('layout.yaml', rawLayout, layout);

  for (const item of milestones) {
    if (item.details && !availableDetails.has(item.details)) {
      throw new Error('milestones.yaml [' + item.id + ']: missing details file ' + item.details);
    }
  }
  for (const id of Object.keys(skillTree)) {
    if (!known.has(id)) throw new Error('layout.yaml: unknown Skill Tree override ' + id);
  }
  const seen = new Set();
  const byEndpoints = new Map();
  const upcoming = new Map(milestones.map(({ id }) => [id, []]));
  const indegree = new Map(milestones.map(({ id }) => [id, 0]));
  for (const relationship of edges) {
    const { source, target, type } = relationship;
    const context = 'relationships.yaml [' + source + ' → ' + target + ']: ';
    if (!known.has(source) || !known.has(target)) throw new Error(context + 'unknown endpoint');
    if (source === target) throw new Error(context + 'self relationship');
    const key = type + ':' + (type === 'related' ? [source, target].sort().join(':') : source + ':' + target);
    if (seen.has(key)) throw new Error(context + 'duplicate ' + type + ' relationship');
    seen.add(key);
    const directedKey = source + ':' + target;
    if (!byEndpoints.has(directedKey)) byEndpoints.set(directedKey, []);
    byEndpoints.get(directedKey).push(relationship);
    if (isAncestry(type)) {
      upcoming.get(source).push(target);
      indegree.set(target, indegree.get(target) + 1);
    }
  }
  const queue = [...indegree].filter(([, count]) => count === 0).map(([id]) => id);
  for (let i = 0; i < queue.length; i++) {
    for (const next of upcoming.get(queue[i])) {
      const remaining = indegree.get(next) - 1;
      indegree.set(next, remaining);
      if (!remaining) queue.push(next);
    }
  }
  if (queue.length !== milestones.length) {
    const affected = [...indegree].filter(([, count]) => count > 0).map(([id]) => id);
    throw new Error('relationships.yaml: directed progression/prerequisite cycle reaches ' + affected.join(', '));
  }

  const anchorWarnings = [];
  const anchors = new Map();
  const configured = new Set();
  const present = currentQuarter(now);
  for (const item of milestones) {
    for (const { from, to, type, at } of item.timeline?.anchors ?? []) {
      const source = from ?? item.id, target = to ?? item.id;
      const endpoint = to ? 'source' : 'target';
      const context = 'milestones.yaml [' + item.id + '].timeline.anchors (' + source + ' → ' + target + '): ';
      const matches = (byEndpoints.get(source + ':' + target) ?? []).filter((relationship) =>
        !type || relationship.type === type);
      if (matches.length !== 1) {
        const issue = matches.length ? 'Specify type to select one relationship.' : 'Reference a relationship from relationships.yaml.';
        throw new Error(context + issue);
      }
      const relationship = matches[0];
      const key = source + ':' + target + ':' + relationship.type + ':' + endpoint;
      if (configured.has(key)) throw new Error(context + 'Duplicate anchor for this endpoint.');
      configured.add(key);
      if (at === (to ? 'source-quarter' : 'target-quarter')) {
        throw new Error(context + 'Use ' + (to ? 'target-quarter' : 'source-quarter') + ' to take the opposite milestone’s quarter.');
      }
      const result = resolveTemporalAnchor(at, item.timeline, ids.get(to ?? from).timeline, present);
      if (result.error) throw new Error(context + result.error);
      if (result.warning) anchorWarnings.push(context + result.warning);
      if (result.anchor) anchors.set(relationship, { ...anchors.get(relationship), [endpoint]: result.anchor });
    }
  }
  const resolvedEdges = edges.map((relationship) => ({ ...relationship, timelineAnchors: anchors.get(relationship) }));
  return { milestones, ids, edges: resolvedEdges, skillTree, anchorWarnings };
}
