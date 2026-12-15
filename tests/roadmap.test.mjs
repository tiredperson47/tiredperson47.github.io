import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import yaml from 'js-yaml';
import { readMilestones, readRegistry } from '../src/data/roadmap/registry.mjs';
import { LABEL_LIMIT, QUARTER_WIDTH, TILE_HALF_SIZE, overlaps, quarterIndex, wrapLabel } from '../src/features/roadmap/geometry.mjs';
import { layoutRoadmap, measureLabel } from '../src/features/roadmap/layouts.mjs';
import { obstacleIndex, pathObstacles, routeEdges } from '../src/features/roadmap/routing.mjs';
import { roundRoute } from '../src/features/roadmap/corner-rounding.mjs';
import { quarterCenter } from '../src/features/roadmap/temporal.mjs';
import { ancestors, edgeKey, filterMilestones, graphIndex, milestoneSelection, selectionWave } from '../src/features/roadmap/model.mjs';
import { cleanMarkdown } from '../src/features/roadmap/markdown.mjs';
import { fixture } from './roadmap-fixtures.mjs';

const now = new Date('2026-12-11T18:00:00Z');

function actual() {
  const sources = ['milestones', 'relationships', 'layout'].map((name) =>
    readFileSync(new URL('../src/content/roadmap/' + name + '.yaml', import.meta.url), 'utf8'));
  return readRegistry(...sources, new Set());
}

test('the registry preserves legacy URLs for retained milestones', () => {
  const { ids } = actual();
  const legacyMilestones = {
    1: 'start',
    2: 'ncae-cybergames',
    4: 'dante-pro-labs',
    5: 'zephyr-pro-labs',
    6: 'itc',
    7: 'cptc',
    8: 'ccdc',
    9: 'crto',
    10: 'crtl',
    11: 'swift',
    12: 'tiktok-usds-internship',
    13: 'yggdrasil-c2',
    15: 'shelf-loading',
    16: 'ai-red-teamer-htb',
    17: 'agent-breaker',
    18: 'ml-phishing-classifier',
  };
  for (const [alias, id] of Object.entries(legacyMilestones)) {
    assert.equal(ids.get(alias)?.id, id, 'legacy milestone ' + alias);
  }
});

test('registry reports invalid dates, files, IDs, endpoints and progression cycles; related cycles work', () => {
  const entry = { id: 'a', title: 'A', status: 'completed' };
  const dump = (data) => yaml.dump(data);
  const registry = (nodes, edges = [], layout = {}) => readRegistry(dump(nodes), dump(edges), dump(layout), new Set());
  assert.throws(() => registry([entry, entry]), /duplicate identifier a/);
  assert.throws(() => registry([{ ...entry, timeline: { quarter: '2024-Q7' } }]), /timeline/);
  assert.throws(() => registry([{ ...entry, timeline: { start: '2024-Q2', end: '2024-Q1' } }]), /end quarter precedes/);
  assert.throws(() => registry([{ ...entry, timeline: { year: 2024, quarter: '2024-Q1' } }]), /timeline/);
  assert.throws(() => registry([{ ...entry, timeline: { start: '2024-Q1', end: 'ongoing' } }]), /Only in-progress/);
  assert.throws(() => registry([{ ...entry, details: 'details/missing.md' }]), /missing details file/);
  assert.throws(() => registry([entry], [{ source: 'a', target: 'b', type: 'related' }]), /unknown endpoint/);
  assert.throws(() => registry([entry], [], { skillTree: { b: { x: 0, y: 0 } } }), /unknown Skill Tree/);
  const nodes = [entry, { ...entry, id: 'b' }, { ...entry, id: 'c' }];
  const cycle = [['a','b'], ['b','c'], ['c','a']].map(([source, target]) => ({ source, target, type: 'related' }));
  assert.equal(registry(nodes, cycle).edges.length, 3);
  assert.throws(() => registry(nodes, cycle.map((edge) => ({ ...edge, type: 'progression' }))), /cycle/);
  assert.throws(() => registry(nodes, [...cycle, { source: 'b', target: 'a', type: 'related' }]), /duplicate/);
});

test('multiple categories and statuses preserve legitimate ancestors and handle association cycles', () => {
  const nodes = [
    { id: 'root', categories: [], status: 'completed' },
    { id: 'middle', categories: ['research'], status: 'inactive' },
    { id: 'other-root', categories: [], status: 'planned' },
    { id: 'match', categories: ['research', 'ai-security'], status: 'in-progress' },
    { id: 'isolated', categories: ['competitions'], status: 'completed' },
  ];
  const edges = [
    { source: 'root', target: 'middle', type: 'progression' },
    { source: 'middle', target: 'match', type: 'prerequisite' },
    { source: 'other-root', target: 'match', type: 'progression' },
    { source: 'isolated', target: 'match', type: 'related' },
    { source: 'match', target: 'isolated', type: 'related' },
  ];
  const { incoming } = graphIndex(nodes, edges);
  const categories = new Set(['research', 'ai-security']), statuses = new Set(['completed', 'in-progress']);
  const result = filterMilestones(nodes, incoming, categories, statuses, true);
  assert.deepEqual([...result.matches], ['match']);
  assert.deepEqual([...result.visible].sort(), ['match', 'middle', 'other-root', 'root']);
  assert.equal(result.contextualCount, 3);
  assert.equal(ancestors(['match'], incoming).edges.size, 3);
  assert.deepEqual([...filterMilestones(nodes, incoming, categories, statuses, false).visible], ['match']);
  assert.equal(filterMilestones(nodes, incoming, categories, new Set(['planned']), true).matches.size, 0);
  assert.equal(filterMilestones(nodes, incoming, new Set(), new Set(), true).matches.size, 5);
});

test('both layouts preserve complete footprints, wrap real font metrics, and maintain timeline semantics', () => {
  const { milestones, relationships, overrides } = fixture(100);
  const layouts = layoutRoadmap(milestones, relationships, overrides, now);
  assert.deepEqual(layouts, layoutRoadmap(milestones, relationships, overrides, now));
  const label = wrapLabel('A particularly long label with Wi and iii and an-extraordinarily-long-identifier', measureLabel);
  assert.ok(label.lines.length > 2 && label.lines.every((value) => measureLabel(value) <= LABEL_LIMIT));
  assert.notEqual(measureLabel('WWWW'), measureLabel('iiii'));
  for (const layout of Object.values(layouts)) {
    for (const [index, first] of layout.points.entries()) {
      for (const second of layout.points.slice(index + 1)) {
        for (const a of first.regions) for (const b of second.regions) {
          assert.ok(!overlaps(a, b), first.id + ' intersects ' + second.id);
        }
      }
    }
  }
  const { points, timeline } = layouts.timeline;
  for (const point of points) {
    const date = milestones.find(({ id }) => id === point.id).timeline;
    if (!date) {
      assert.ok(point.x >= timeline.datedWidth);
      assert.equal(point.duration, null);
    } else if ('year' in date) {
      assert.equal(point.x, (date.year * 4 - timeline.first + 1.5) * QUARTER_WIDTH);
      assert.equal(point.duration.kind, 'year');
      assert.equal(point.duration.y, point.y);
      assert.ok(point.duration.x < point.x && point.duration.end > point.x);
    } else {
      assert.equal(Math.floor(point.x / QUARTER_WIDTH) + timeline.first, quarterIndex(date.quarter ?? date.start));
      assert.equal(point.x % QUARTER_WIDTH, QUARTER_WIDTH / 2);
      if (date.end) {
        assert.equal(point.duration.x, point.x + TILE_HALF_SIZE - 1);
        assert.equal(point.duration.y, point.y);
        assert.ok(point.duration.end > point.duration.x);
        assert.equal(point.duration.kind, date.end === 'ongoing' ? 'ongoing' : 'completed');
      }
    }
  }
  assert.ok(layouts.timeline.timeline.count > 16);
  const conflicted = layoutRoadmap(milestones, relationships, {
    [milestones[0].id]: { x: 0, y: 0 }, [milestones[1].id]: { x: 0, y: 0 },
  }, now);
  assert.equal(conflicted.tree.movedOverrides.length, 1);
});

test('routes round only the corners of orthogonal paths and avoid milestone footprints', () => {
  const { milestones, edges, skillTree } = actual();
  for (const layout of Object.values(layoutRoadmap(milestones, edges, skillTree, now))) {
    const routes = routeEdges(layout, edges);
    const index = obstacleIndex(layout);
    assert.deepEqual(routes, routeEdges(layout, edges));
    assert.equal(routes.length, edges.length);
    assert.equal(routes.filter(({ fallback }) => fallback).length, 0);
    for (const { source, target, points, d, polyline } of routes) {
      assert.doesNotMatch(d, / C /);
      assert.ok(polyline.slice(1).every((p, i) => p.x === polyline[i].x || p.y === polyline[i].y));
      assert.equal(pathObstacles(points, index, source, target).size, 0);
    }
  }
});

test('a vertical connector runs from the upper caption to the lower tile', () => {
  const positions = { upper: { x: 100, y: 0 }, lower: { x: 100, y: 180 } };
  const milestones = Object.keys(positions).map((id) => ({ id, title: id }));
  const relationships = [{ source: 'upper', target: 'lower', type: 'prerequisite' }];
  const { tree } = layoutRoadmap(milestones, relationships, positions, now);
  const [upper, lower] = tree.points;
  const caption = upper.regions.find(({ kind }) => kind === 'label');
  const [route] = routeEdges(tree, relationships);
  assert.equal(route.d, `M ${upper.x} ${caption.y + caption.height} L ${lower.x} ${lower.y - TILE_HALF_SIZE}`);
});

test('a detour rounds around an intervening tile while a straight route stays straight', () => {
  const positions = { left: { x: 100, y: 120 }, right: { x: 340, y: 120 },
    upper: { x: 220, y: 0 }, lower: { x: 220, y: 300 } };
  const milestones = Object.keys(positions).map((id) => ({ id, title: id }));
  const relationships = [
    { source: 'left', target: 'right', type: 'progression' },
    { source: 'upper', target: 'lower', type: 'progression' },
  ];
  milestones.push({ id: 'block', title: 'Block' });
  positions.block = { x: 220, y: 200 };
  const { tree } = layoutRoadmap(milestones, relationships, positions, now);
  const [horizontal, detour] = routeEdges(tree, relationships);
  assert.equal(horizontal.d, 'M 124 120 L 316 120');
  assert.ok(detour.points.length > 2);
  assert.match(detour.d, / Q /);
  assert.equal(detour.fallback, false);
  assert.equal(pathObstacles(detour.points, obstacleIndex(tree), detour.source, detour.target).size, 0);
});

test('Timeline reuses lanes for sequential ranges and staggers only when intervals conflict', () => {
  const rows = (entries) => {
    const milestones = [{ id: 'start', title: 'Start', timeline: { quarter: '2023-Q1' } },
      ...entries.map(([id, start, end]) => ({ id, title: id, timeline: end ? { start, end } : { quarter: start } }))];
    const edges = milestones.slice(1).map(({ id }, i) => ({ source: milestones[i].id, target: id, type: 'progression' }));
    const { timeline } = layoutRoadmap(milestones, edges, {}, now);
    for (const point of timeline.points) {
      for (const other of timeline.points.filter(({ id }) => id !== point.id)) assert.ok(!overlaps(point.box, other.box));
    }
    return timeline.points.map(({ row }) => row);
  };
  assert.deepEqual(rows([['a', '2023-Q2', '2024-Q1'], ['b', '2024-Q3', '2025-Q2'], ['final', '2025-Q4']]), [0, 0, 0, 0]);
  assert.deepEqual(rows([['a', '2023-Q2', '2024-Q4'], ['b', '2024-Q2', '2025-Q3'], ['final', '2025-Q4']]), [0, 0, 1, 1]);
  assert.deepEqual(rows([['a', '2023-Q2', '2024-Q2'], ['b', '2024-Q1', '2025-Q1'], ['c', '2024-Q4', '2025-Q4'], ['final', '2026-Q2']]), [0, 0, 1, 0, 0]);
  assert.deepEqual(rows([['a', '2023-Q2', '2025-Q1'], ['b', '2023-Q3', '2025-Q2'], ['c', '2024-Q1', '2025-Q3']]), [0, 0, 1, 2]);
  assert.deepEqual(rows([['a', '2024-Q1'], ['b', '2024-Q1'], ['c', '2024-Q1']]), [0, 0, 1, 2]);
});

test('authored anchors resolve both ends without changing node or relationship identity', () => {
  const entry = (id, timeline) => ({ id, title: id, timeline, status: 'completed' });
  const milestones = [
    entry('experience', { start: '2024-Q1', end: '2025-Q4', anchors: [
      { to: 'next', at: 'target-quarter' }, { to: 'project', at: 'end' }, { from: 'start', at: 'start' },
      { to: 'note', at: '2025-Q3' }, { to: 'unknown', at: 'target-quarter' },
    ] }),
    entry('next', { start: '2025-Q2', end: '2026-Q1', anchors: [{ from: 'experience', at: '2025-Q2' }] }),
    entry('start', { quarter: '2023-Q4' }),
    entry('project', { quarter: '2026-Q2' }),
    entry('note', { quarter: '2025-Q3' }),
    entry('unknown', { year: 2025 }),
  ];
  const edges = [
    ...['next', 'project', 'note', 'unknown'].map((target) => ({ source: 'experience', target, type: 'progression' })),
    { source: 'start', target: 'experience', type: 'progression' },
  ];
  const read = (items) => readRegistry(yaml.dump(items), yaml.dump(edges), '{}', new Set(), now);
  const parsed = read(milestones);
  assert.equal(parsed.anchorWarnings.length, 1);
  assert.match(parsed.anchorWarnings[0], /no known quarter/);
  const layouts = layoutRoadmap(parsed.milestones, parsed.edges, {}, now);
  const routes = routeEdges(layouts.timeline, parsed.edges);
  const [both, completion, explicit, unresolved, beginning] = routes;
  assert.equal(layouts.timeline.points.length, milestones.length);
  assert.equal(both.source, 'experience');
  assert.equal(both.target, 'next');
  assert.equal(both.docks.length, 2);
  assert.ok(both.docks.every(({ x }) => x === quarterCenter(quarterIndex('2025-Q2'), layouts.timeline.timeline.first)));
  assert.equal(completion.docks[0].kind, 'end');
  assert.equal(completion.docks[0].x, layouts.timeline.points.find(({ id }) => id === 'experience').duration.end);
  assert.equal(explicit.docks[0].x, quarterCenter(quarterIndex('2025-Q3'), layouts.timeline.timeline.first));
  assert.equal(unresolved.docks.length, 0);
  assert.equal(beginning.docks[0].kind, 'start');
  assert.ok(routeEdges(layouts.tree, parsed.edges).every(({ docks }) => !docks.length));
  const invalid = (timeline) => read([entry('experience', timeline), ...milestones.slice(1)]);
  assert.throws(() => invalid({ start: '2024-Q1', end: '2025-Q4', anchors: [{ to: 'note', at: '2026-Q3' }] }), /outside/);
  assert.throws(() => invalid({ year: 2025, anchors: [{ to: 'note', at: 'start' }] }), /Choose an experience/);
  assert.throws(() => read([{ ...entry('experience', { start: '2025-Q1', end: 'ongoing', anchors: [
    { to: 'project', at: 'end' },
  ] }), status: 'in-progress' }, ...milestones.slice(1)]), /no known completion/);
});

test('unrelated ribbons can be crossed without anchors or collision flags', () => {
  const ids = ['certification', 'experience-a', 'experience-b', 'research'];
  const milestones = ids.map((id) => ({ id, title: id }));
  const relationships = [{ source: 'certification', target: 'research', type: 'progression' }];
  const overrides = { certification: { x: 240, y: 40 }, research: { x: 240, y: 470 },
    'experience-a': { x: 40, y: 170 }, 'experience-b': { x: 90, y: 300 } };
  const { tree } = layoutRoadmap(milestones, relationships, overrides, now);
  const layout = { ...tree, timeline: { datedWidth: 600 }, points: tree.points.map((p) =>
    p.id.startsWith('experience') ? { ...p, regions: [...p.regions, { x: p.x + 24, y: p.y - 9,
      width: 300, height: 18, owner: p.id, kind: 'duration' }] } : p) };
  const [route] = routeEdges(layout, relationships);
  assert.equal(route.polyline.length, 2);
  assert.equal(route.crossesRibbon, true);
  assert.deepEqual(route.docks, []);
  assert.equal(pathObstacles(route.points, obstacleIndex(layout), route.source, route.target).size, 0);
});

test('rounding reduces a short corner radius when it would cut through an obstacle', () => {
  const points = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }];
  const unrestricted = roundRoute(points, () => true);
  const narrow = roundRoute(points, (samples) =>
    samples.every(({ x, y }) => !(x > 14 && x < 19 && y > 1 && y < 10)));
  assert.match(unrestricted.d, /L 10 0 Q 20 0 20 10/);
  assert.match(narrow.d, / Q /);
  assert.notEqual(narrow.d, unrestricted.d);
  assert.equal(roundRoute([points[0], points[0], { x: 1, y: 0 }], () => true).d, 'M 0 0 L 1 0');
});

test('the selection pulse travels forward along visible branches and arrives at the selected node last', () => {
  const nodes = ['root', 'middle', 'target', 'unrelated'].map((id) => ({ id }));
  const edges = [
    { source: 'root', target: 'middle', type: 'progression' },
    { source: 'middle', target: 'target', type: 'prerequisite' },
    { source: 'root', target: 'target', type: 'progression' },
    { source: 'target', target: 'unrelated', type: 'planned-progression' },
  ];
  const graph = graphIndex(nodes, edges);
  const wave = selectionWave('target', graph, new Set(nodes.map(({ id }) => id)));
  assert.equal(wave.nodes.get('root'), 0);
  for (const { source, target, type } of edges.slice(0, 3)) {
    const { delay, reverse } = wave.edges.get(edgeKey(source, target, type));
    assert.equal(reverse, false);
    assert.ok(delay >= wave.nodes.get(source));
    assert.equal(delay + wave.duration, wave.nodes.get(target));
  }
  assert.equal(wave.nodes.has('unrelated'), false);
  assert.equal(selectionWave('target', graph, new Set(['middle', 'target'])).nodes.has('root'), false);
});

test('related links carry the pulse through visible predecessors in both directions', () => {
  const visible = new Set(['root', 'branch', 'first', 'second', 'next', 'future']);
  const progression = (source, target) => ({ source, target, type: 'progression' });
  const graph = graphIndex([...visible].map((id) => ({ id })), [
    progression('root', 'branch'), progression('branch', 'first'), progression('root', 'second'),
    { source: 'first', target: 'second', type: 'related' },
    progression('second', 'next'), progression('next', 'future'),
  ]);
  const key = edgeKey('first', 'second', 'related');
  const forward = selectionWave('next', graph, visible);
  assert.deepEqual([...forward.edges.keys()].sort(), [
    'branch:first:progression', key, 'root:branch:progression', 'root:second:progression', 'second:next:progression',
  ]);
  assert.deepEqual(forward.edges.get(key), { delay: forward.nodes.get('second') - forward.duration, reverse: false });
  assert.ok(forward.nodes.get('second') < forward.nodes.get('next'));
  assert.equal(forward.nodes.has('future'), false);

  const reverse = selectionWave('first', graph, visible);
  assert.deepEqual(reverse.edges.get(key), { delay: reverse.nodes.get('first') - reverse.duration, reverse: true });
  assert.ok(reverse.edges.has('root:second:progression'));
  assert.equal(reverse.nodes.has('next'), false);

  const filtered = selectionWave('next', graph, new Set(['root', 'branch', 'second', 'next']));
  assert.equal(filtered.edges.has(key), false);
  assert.equal(filtered.nodes.has('branch'), false);
});

test('a related bridge avoids returning to the selection along an outgoing progression', () => {
  const visible = new Set(['selected', 'related', 'later']);
  const graph = graphIndex([...visible].map((id) => ({ id })), [
    { source: 'selected', target: 'related', type: 'related' },
    { source: 'selected', target: 'later', type: 'progression' },
    { source: 'later', target: 'related', type: 'progression' },
  ]);
  const wave = selectionWave('selected', graph, visible);
  assert.deepEqual([...wave.edges.keys()].sort(), ['later:related:progression', 'selected:related:related']);
  assert.equal(wave.nodes.get('later'), 0);
  assert.ok(wave.nodes.get('related') < wave.nodes.get('selected'));
});

test('planned progression lights the full path into the selection', () => {
  const visible = new Set(['start', 'experience', 'planned', 'goal', 'later']);
  const path = [
    { source: 'start', target: 'experience', type: 'progression' },
    { source: 'experience', target: 'planned', type: 'planned-progression' },
    { source: 'planned', target: 'goal', type: 'planned-progression' },
    { source: 'start', target: 'goal', type: 'prerequisite' },
  ];
  const graph = graphIndex([...visible].map((id) => ({ id })), [
    ...path,
    { source: 'goal', target: 'later', type: 'planned-progression' },
    { source: 'goal', target: 'start', type: 'planned-progression' },
  ]);
  const wave = selectionWave('goal', graph, visible);
  assert.deepEqual([...wave.edges.keys()].sort(), path.map(({ source, target, type }) => edgeKey(source, target, type)).sort());
  assert.deepEqual([...wave.nodes.keys()].sort(), ['experience', 'goal', 'planned', 'start']);
  for (const { source, target, type } of path) {
    const { delay, reverse } = wave.edges.get(edgeKey(source, target, type));
    assert.equal(reverse, false);
    assert.ok(delay >= wave.nodes.get(source));
    assert.equal(delay + wave.duration, wave.nodes.get(target));
  }
  assert.deepEqual([...selectionWave('goal', graph, new Set(['start', 'experience', 'goal'])).nodes.keys()], ['goal', 'start']);
});

test('a branched path highlights each predecessor route up to the selection', () => {
  const visible = new Set(['start', 'junction', 'branch', 'goal']);
  const graph = graphIndex([...visible].map((id) => ({ id })), [
    { source: 'start', target: 'junction', type: 'progression' },
    { source: 'junction', target: 'branch', type: 'progression' },
    { source: 'junction', target: 'goal', type: 'progression' },
    { source: 'branch', target: 'goal', type: 'progression' },
  ]);
  const junction = selectionWave('junction', graph, visible);
  assert.deepEqual([...junction.edges.keys()], ['start:junction:progression']);
  assert.deepEqual([...junction.nodes.keys()].sort(), ['junction', 'start']);
  const goal = selectionWave('goal', graph, visible);
  assert.deepEqual([...goal.nodes.keys()].sort(), ['branch', 'goal', 'junction', 'start']);
  assert.deepEqual([...goal.edges.keys()].sort(), [
    'branch:goal:progression', 'junction:branch:progression',
    'junction:goal:progression', 'start:junction:progression',
  ]);
});

test('share URLs resolve stable IDs, old numeric aliases, layout and invalid requests', () => {
  const { milestones } = actual();
  assert.deepEqual(milestoneSelection('?node=15&view=timeline', milestones),
    { selected: 'shelf-loading', invalid: false, view: 'timeline' });
  assert.equal(milestoneSelection('?node=unknown', milestones).invalid, true);
  assert.equal(milestoneSelection('?view=unknown', milestones).view, 'tree');
});

test('roadmap Markdown keeps inert code and images while discarding active markup', async () => {
  const html = await cleanMarkdown(
    '<h2 id="intro">Intro</h2><pre><code>&lt;script&gt;</code></pre><img src="./photo.png" alt="Diagram" onerror="oops"><script>alert(1)</script><a href="javascript:alert(1)">link</a>',
    async () => ({ src: '/_astro/photo.webp', width: 40, height: 30 }), 'example');
  assert.match(html, /<h4 id="milestone-example-intro">Intro/);
  assert.match(html, /<pre><code>&lt;script&gt;/);
  assert.match(html, /src="\/_astro\/photo.webp"/);
  assert.doesNotMatch(html, /onerror|javascript:|<script/);
});

test('new:milestone appends without altering authors’ comments, supports details, and rejects duplicates', async () => {
  const cwd = await mkdtemp(resolve(tmpdir(), 'tiredperson-roadmap-cli-'));
  try {
    const folder = resolve(cwd, 'src/content/roadmap');
    await mkdir(folder, { recursive: true });
    const file = resolve(folder, 'milestones.yaml');
    const saved = '# Keep this comment.\n- id: existing\n  title: Existing\n  status: completed\n';
    const { writeFile } = await import('node:fs/promises');
    await writeFile(file, saved);
    const script = fileURLToPath(new URL('../scripts/new-milestone.mjs', import.meta.url));
    const run = (...args) => spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' });
    const created = run('Synthetic Research', '--details', '--type', 'research');
    assert.equal(created.status, 0, created.stderr);
    const raw = await readFile(file, 'utf8');
    assert.ok(raw.startsWith(saved));
    const result = readMilestones(raw).ids.get('synthetic-research');
    assert.equal(result.draft, true);
    assert.equal(result.status, undefined);
    assert.equal(result.timeline, undefined);
    assert.ok(result.details);
    assert.match(await readFile(resolve(folder, result.details), 'utf8'), /## Background/);
    assert.notEqual(run('Synthetic Research').status, 0);
    assert.equal(await readFile(file, 'utf8'), raw);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
});
