import { bottom, expand, right, SpatialIndex, union } from './geometry.mjs';
import { attachmentPorts } from './anchors.mjs';
import { roundRoute, routeLength as length } from './corner-rounding.mjs';

const routingWeights = {
  tree: { crossing: 40, vertical: 0.03, backward: 0.12 },
  timeline: { crossing: 23, vertical: 0.65, backward: 0.48 },
};
const offset = (point, [x, y], distance) => ({ x: point.x + x * distance, y: point.y + y * distance });
const same = (a, b) => a.x === b.x && a.y === b.y;

const envelope = (a, b) => ({
  x: Math.min(a.x, b.x) - 0.1, y: Math.min(a.y, b.y) - 0.1,
  width: Math.abs(a.x - b.x) + 0.2, height: Math.abs(a.y - b.y) + 0.2,
});

function crosses(a, b, box) {
  let near = 0;
  let far = 1;
  for (const [start, delta, low, high] of [
    [a.x, b.x - a.x, box.x, right(box)], [a.y, b.y - a.y, box.y, bottom(box)],
  ]) {
    if (delta === 0) {
      if (start <= low || start >= high) return false;
      continue;
    }
    const first = (low - start) / delta;
    const last = (high - start) / delta;
    near = Math.max(near, Math.min(first, last));
    far = Math.min(far, Math.max(first, last));
    if (near >= far) return false;
  }
  return true;
}

export function pathObstacles(points, index, source, target) {
  const hits = new Set();
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    for (const obstacle of index.find(envelope(a, b))) {
      // Connector endpoints touch the painted tile or caption, inside the usual clearance.
      const endpoint = obstacle.owner === source || obstacle.owner === target;
      const box = endpoint ? expand(obstacle, obstacle.kind === 'body' ? -8 : -4) : obstacle;
      if (crosses(a, b, box)) hits.add(obstacle.owner + ':' + obstacle.kind);
    }
  }
  return hits;
}

function orthogonalPath(vertices, penalty) {
  const distinct = vertices.filter((point, i) => i === 0 || !same(point, vertices[i - 1]));
  const points = distinct.filter((b, i) => {
    const a = distinct[i - 1], c = distinct[i + 1];
    if (!a || !c) return true;
    const dx = b.x - a.x, dy = b.y - a.y;
    return dx * (c.y - b.y) !== dy * (c.x - b.x) || dx * (c.x - b.x) + dy * (c.y - b.y) < 0;
  });
  if (points.length < 2) return;
  for (let i = 1; i < points.length - 1; i++) {
    // Any remaining collinear turn reverses direction.
    if (!sideOf(points[i - 1], points[i], points[i + 1])) return;
  }
  return { points, cost: penalty + 8 * (points.length - 2) };
}

export function obstacleIndex(layout) {
  const index = new SpatialIndex();
  for (const point of layout.points) {
    for (const region of point.regions) {
      if (region.kind !== 'duration') index.insert({ ...expand(region, 4), kind: region.kind, owner: region.owner });
    }
  }
  return index;
}

const along = (a, b, [x, y]) => (b.x - a.x) * x + (b.y - a.y) * y;
const distance = (points) => points.slice(1).reduce((sum, point, i) => sum + length(points[i], point), 0);
const sideOf = (a, b, c) => Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
const inSegment = (p, a, b) => !sideOf(a, b, p) &&
  p.x >= Math.min(a.x, b.x) && p.x <= Math.max(a.x, b.x) && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y);

function dockingLegs(points) {
  const leg = (start, step) => {
    const dock = points[start];
    let tip = points[start + step];
    for (let i = start + 2 * step; i >= 0 && i < points.length; i += step) {
      if (sideOf(dock, tip, points[i])) break;
      tip = points[i];
    }
    return { dock, tip };
  };
  return [leg(0, 1), leg(points.length - 1, -1)];
}

function joinsAtDock(a, b, c, d, ends, docks) {
  for (const { dock, tip } of ends) {
    const shared = docks.find((end) => same(end.dock, dock));
    if (!shared) continue;
    if ([a, b, c, d].every((point) => length(point, dock) <= 24)) return true;
    if ([a, b].some((point) => same(point, dock)) && [c, d].some((point) => same(point, dock)) &&
        (sideOf(a, b, c) || sideOf(a, b, d))) return true;
    // A common straight stem can split away from the dock without forming a crossing.
    const overlap = inSegment(tip, dock, shared.tip) ? tip : inSegment(shared.tip, dock, tip) ? shared.tip : dock;
    if (!same(dock, overlap) && [a, b].some((p) => inSegment(p, dock, overlap)) &&
        [c, d].some((p) => inSegment(p, dock, overlap))) return true;
  }
  return false;
}

function crossingCount(points, occupied) {
  const hits = new Set();
  const ends = dockingLegs(points);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    for (const { from: c, to: d, owner, docks } of occupied.find(envelope(a, b))) {
      const sides = [sideOf(a, b, c), sideOf(a, b, d), sideOf(c, d, a), sideOf(c, d, b)];
      if (sides[0] * sides[1] > 0 || sides[2] * sides[3] > 0) continue;
      if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.max(c.x, d.x) < Math.min(a.x, b.x) ||
          Math.max(a.y, b.y) < Math.min(c.y, d.y) || Math.max(c.y, d.y) < Math.min(a.y, b.y)) continue;
      if (joinsAtDock(a, b, c, d, ends, docks)) continue;
      hits.add(owner);
    }
  }
  return hits.size;
}

function reserveRoute(points, occupied, owner) {
  const docks = dockingLegs(points);
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1], to = points[i];
    occupied.insert({ ...envelope(from, to), from, to, docks, owner });
  }
}

function dockPairs(a, b, edge, timeline) {
  const starts = attachmentPorts(a, edge.timelineAnchors?.source, timeline);
  const ends = attachmentPorts(b, edge.timelineAnchors?.target, timeline);
  return starts.flatMap((exit) => ends.map((entry) => {
    const { position: start, direction: from } = exit;
    const { position: end, direction: to } = entry;
    const outward = along(start, end, from), inward = along(end, start, to);
    return { start, end, from, to, outward, inward, docks: [exit.marker, entry.marker].filter(Boolean),
      penalty: 28 * (Number(outward < 0) + Number(inward < 0)) };
  }));
}

function* simplePaths(pair) {
  const { start, end, from, to, outward, inward, docks } = pair;
  if (outward <= 0 || inward <= 0) return;
  if (from[0] ? start.y === end.y : start.x === end.x) yield { points: [start, end], cost: 0, docks };
  if (Math.abs(from[0]) !== Math.abs(to[0])) {
    const turn = from[0] ? { x: end.x, y: start.y } : { x: start.x, y: end.y };
    yield { points: [start, turn, end], cost: 8, docks };
  } else if (from[0]) {
    const x = (start.x + end.x) / 2;
    const path = orthogonalPath([start, { x, y: start.y }, { x, y: end.y }, end], 0);
    if (path) yield { ...path, docks };
  } else {
    const y = (start.y + end.y) / 2;
    const path = orthogonalPath([start, { x: start.x, y }, { x: end.x, y }, end], 0);
    if (path) yield { ...path, docks };
  }
}

function* detours(pairs, a, b, region, obstacles, crossesUndated) {
  const local = union([a.box, b.box, ...obstacles.find(expand(union([a.box, b.box]), 36))]);
  for (const pair of pairs) {
    const { start, end, from, to, penalty, docks } = pair;
    const lead = offset(start, from, 14), tail = offset(end, to, 14);
    const rails = (start, end, min, max, outerMin, outerMax) => new Set([
      (start + end) / 2, start, end, Math.min(start, end) - 30, Math.max(start, end) + 30,
      min - 12, max + 12, outerMin - 20, outerMax + 20,
    ]);
    const xs = rails(lead.x, tail.x, local.x, right(local), region.x, right(region));
    const ys = rails(lead.y, tail.y, local.y, bottom(local), region.y, bottom(region));
    if (crossesUndated) {
      // Long calendar connections have more space to detour between existing rows.
      const step = Math.max(8, (region.height + 52) / 88);
      for (let y = region.y - 24; y < bottom(region) + 28; y += step) ys.add(y);
    }
    for (const x of xs) {
      const path = orthogonalPath([start, lead, { x, y: lead.y }, { x, y: tail.y }, tail, end], penalty);
      if (path) yield { ...path, docks };
    }
    for (const y of ys) {
      const path = orthogonalPath([start, lead, { x: lead.x, y }, { x: tail.x, y }, tail, end], penalty);
      if (path) yield { ...path, docks };
    }
  }
}

export function routeEdges(layout, relationships) {
  const positions = new Map(layout.points.map((point) => [point.id, point]));
  const obstacles = obstacleIndex(layout);
  const occupied = new SpatialIndex();
  const region = union(layout.points.map(({ box }) => box));
  const weights = layout.timeline ? routingWeights.timeline : routingWeights.tree;
  const ribbons = new SpatialIndex();
  if (layout.timeline) {
    for (const point of layout.points) for (const box of point.regions) {
      if (box.kind === 'duration') ribbons.insert(box);
    }
  }
  const boundary = layout.timeline?.datedWidth ?? Infinity;
  const tasks = relationships.flatMap((edge, i) => {
    const a = positions.get(edge.source), b = positions.get(edge.target);
    if (!a || !b) return [];
    const pairs = dockPairs(a, b, edge, layout.timeline);
    const simple = pairs.flatMap((pair) => [...simplePaths(pair)]);
    const straight = simple.filter(({ points }) => points.length === 2).sort((a, b) => distance(a.points) - distance(b.points));
    const crossesUndated = (a.x >= boundary) !== (b.x >= boundary);
    return [{ a, b, i, edge, pairs, simple, straight, crossesUndated }];
  });
  const results = new Map();
  const inBounds = ({ x, y }) => x >= layout.bounds.x && x <= right(layout.bounds) &&
    y >= layout.bounds.y && y <= bottom(layout.bounds);
  const clear = (path, edge) => path.points.every(inBounds) &&
    !pathObstacles(path.points, obstacles, edge.source, edge.target).size;
  function record({ i, edge, crossesUndated }, path, crossings, fallback = false) {
    const polyline = path.points;
    const { d, points } = roundRoute(polyline, (points) => clear({ points }, edge));
    reserveRoute(polyline, occupied, i);
    const crossesRibbon = points.slice(1).some((end, i) => [...ribbons.find(envelope(points[i], end))]
      .some((box) => box.owner !== edge.source && box.owner !== edge.target && crosses(points[i], end, box)));
    const { timelineAnchors, ...identity } = edge;
    results.set(i, { ...identity, d, points, polyline, crossings, fallback, crossesUndated, crossesRibbon, docks: path.docks });
  }

  // Reserve short straight connections before routing diagonals around them.
  for (const task of [...tasks].sort((a, b) => length(a.a, a.b) - length(b.a, b.b))) {
    const path = task.straight.find((candidate) => clear(candidate, task.edge) && !crossingCount(candidate.points, occupied));
    if (path) record(task, path, 0);
  }
  const routingOrder = [...tasks].sort((a, b) => Number(a.crossesUndated) - Number(b.crossesUndated) ||
    Math.min(a.a.y, a.b.y) - Math.min(b.a.y, b.b.y));
  for (const task of routingOrder) {
    if (results.has(task.i)) continue;
    const { a, b, edge, pairs } = task;
    let best;
    let fallback;
    function consider(path) {
      const direction = Math.sign(path.points.at(-1).x - path.points[0].x);
      const score = distance(path.points) + path.cost + path.points.slice(1).reduce((sum, point, index) =>
        sum + weights.vertical * Math.abs(point.y - path.points[index].y) +
          weights.backward * Math.max(0, (path.points[index].x - point.x) * direction), 0);
      if (!fallback || score < fallback.score) fallback = { path, score };
      if (best && score >= best.score) return;
      if (!clear(path, edge)) return;
      const crossings = crossingCount(path.points, occupied);
      const total = score + crossings * weights.crossing;
      if (!best || total < best.score) {
        best = { path, score: total, crossings };
      }
    }

    for (const path of task.simple) consider(path);
    if (!best || best.crossings || best.score > 1.6 * length(a, b) + 36) {
      for (const path of detours(pairs, a, b, region, obstacles, task.crossesUndated)) consider(path);
    }
    if (best) record(task, best.path, best.crossings);
    else record(task, fallback.path, crossingCount(fallback.path.points, occupied), true);
  }
  return tasks.map(({ i }) => results.get(i));
}
