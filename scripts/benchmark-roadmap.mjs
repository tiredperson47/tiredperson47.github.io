import { globSync, readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { gzipSync } from 'node:zlib';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readRegistry } from '../src/data/roadmap/registry.mjs';
import { layoutRoadmap, renderLayout } from '../src/features/roadmap/layouts.mjs';
import { obstacleIndex, pathObstacles, routeEdges } from '../src/features/roadmap/routing.mjs';
import { attachmentPorts } from '../src/features/roadmap/anchors.mjs';
import { quarterIndex } from '../src/features/roadmap/temporal.mjs';
import { overlaps } from '../src/features/roadmap/geometry.mjs';
import { filterMilestones, graphIndex, selectionWave } from '../src/features/roadmap/model.mjs';
import { fixture } from '../tests/roadmap-fixtures.mjs';

const contentDirectory = fileURLToPath(new URL('../src/content/roadmap/', import.meta.url));
const sources = ['milestones', 'relationships', 'layout'].map((name) =>
  readFileSync(join(contentDirectory, name + '.yaml'), 'utf8'));
const details = new Set(globSync('details/**/*.md', { cwd: contentDirectory }).map((path) => path.split(sep).join('/')));
const { milestones, edges, skillTree } = readRegistry(...sources, details);
const actual = { milestones, relationships: edges, overrides: skillTree };
const elapsed = (run) => {
  const start = performance.now();
  const result = run();
  return [performance.now() - start, result];
};
const summarize = (samples) => {
  const sorted = [...samples].sort((a, b) => a - b).map((n) => Number(n.toFixed(3)));
  return { first: Number(samples[0].toFixed(3)), median: sorted[Math.floor(sorted.length / 2)],
    p95: sorted[Math.ceil(sorted.length * .95) - 1] };
};

console.log('Milliseconds. Five fresh layouts/routes per dataset; production caches emitted geometry.');
for (const data of [actual, ...[50, 100, 250, 500].map(fixture)]) {
  const { milestones, relationships, overrides } = data;
  const samples = { layout: [], treeEdges: [], timelineEdges: [], filter: [], select: [], switchLookup: [] };
  let layouts;
  const fallback = {}, metrics = {};
  const sampleDate = new Date('2026-12-11T18:00:00Z');
  for (let repeat = 0; repeat < 5; repeat++) {
    const [layoutTime, result] = elapsed(() => layoutRoadmap(milestones, relationships, overrides, sampleDate));
    layouts = result;
    samples.layout.push(layoutTime);
    for (const name of ['tree', 'timeline']) {
      const [time, routes] = elapsed(() => routeEdges(layouts[name], relationships));
      samples[name + 'Edges'].push(time);
      fallback[name] = routes.filter((edge) => edge.fallback).length;
      if (repeat === 4) {
        const obstacles = obstacleIndex(layouts[name]);
        metrics[name] = { height: layouts[name].bounds.height,
          rows: name === 'timeline' ? new Set(layouts[name].points.map(({ row }) => row)).size : undefined,
          bends: routes.reduce((sum, { polyline }) => sum + polyline.length - 2, 0),
          crossings: routes.reduce((sum, route) => sum + route.crossings, 0),
          length: Math.round(routes.reduce((sum, { polyline }) => sum + polyline.slice(1).reduce((a, p, i) =>
            a + Math.abs(p.x - polyline[i].x) + Math.abs(p.y - polyline[i].y), 0), 0)),
          vertical: Math.round(routes.reduce((sum, { polyline }) => sum +
            polyline.slice(1).reduce((a, p, i) => a + Math.abs(p.y - polyline[i].y), 0), 0)),
          nodeOrLabelIntersections: routes.filter((route) =>
            pathObstacles(route.points, obstacles, route.source, route.target).size).length,
        };
      }
    }
  }
  const index = graphIndex(milestones, relationships);
  const cached = { tree: renderLayout(layouts.tree, relationships), timeline: renderLayout(layouts.timeline, relationships) };
  const categories = new Set(['research', 'ai-security']);
  const statuses = new Set(['completed', 'in-progress']);
  const allIds = new Set(milestones.map(({ id }) => id));
  for (let i = 0; i < 80; i++) {
    samples.filter.push(elapsed(() => filterMilestones(milestones, index.incoming, categories, statuses, true))[0]);
    samples.select.push(elapsed(() => selectionWave(milestones[i % milestones.length].id, index, allIds))[0]);
    samples.switchLookup.push(elapsed(() => cached[i % 2 ? 'tree' : 'timeline'].points.length)[0]);
  }
  const collisions = Object.fromEntries(Object.entries(layouts).map(([name, layout]) => [name,
    layout.points.reduce((total, a, i) => total + layout.points.slice(i + 1).filter((b) =>
      a.regions.some((one) => b.regions.some((two) => overlaps(one, two)))).length, 0)]));
  const output = {
    nodes: milestones.length, relationships: relationships.length,
    ...Object.fromEntries(Object.entries(samples).map(([key, values]) => [key, summarize(values)])),
    collisions, fallback, metrics, gzipGeometryBytes: gzipSync(JSON.stringify(cached)).length,
  };
  console.log(JSON.stringify(output));

  const dates = new Map(milestones.map(({ id, timeline }) => [id, timeline]));
  const anchored = relationships.map((edge) => {
    const date = dates.get(edge.source);
    return !edge.timelineAnchors && date?.start && date.end
      ? { ...edge, timelineAnchors: { source: { kind: 'start', quarter: quarterIndex(date.start) } } } : edge;
  });
  const temporal = anchored.filter(({ timelineAnchors }) => timelineAnchors?.source);
  const positions = new Map(layouts.timeline.points.map((point) => [point.id, point]));
  if (temporal.length) {
    const samples = Array.from({ length: 5 }, () => elapsed(() => temporal.forEach(({ source, timelineAnchors }) =>
      attachmentPorts(positions.get(source), timelineAnchors.source, layouts.timeline.timeline)))[0]);
    const routed = Array.from({ length: 5 }, () => elapsed(() => routeEdges(layouts.timeline, anchored))[0]);
    console.log(JSON.stringify({ anchoredNodes: milestones.length, anchors: temporal.length,
      anchorGeometry: summarize(samples), anchoredRouting: summarize(routed) }));
  }
}

for (const directory of process.argv.slice(2)) {
  const measure = (name) => {
    const source = readFileSync(join(directory, name));
    return [source.length, gzipSync(source).length];
  };
  const html = readFileSync(join(directory, 'roadmap/index.html'), 'utf8');
  const component = html.match(/component-url="(\/_astro\/(?:GraphView|RoadmapWorkspace)\.[^"]+)"/)?.[1];
  console.log(JSON.stringify({ directory, homepageHTML: measure('index.html'),
    roadmapHTML: measure('roadmap/index.html'), roadmapModule: component && measure(component) }));
}
