import { QUARTER_WIDTH, currentQuarter, quarterCenter, quarterIndex } from './temporal.mjs';
export { QUARTER_WIDTH, quarterIndex, quarterText } from './temporal.mjs';
export const LABEL_LIMIT = 140;
export const LABEL_SIZE = 14;
export const TILE_HALF_SIZE = 24;
export const DURATION_HALF_HEIGHT = 9;
const cellSize = 192;
const clearance = 6;
const timelineWeights = { nearTop: 0.35, progression: 4, prerequisite: 4, related: 0.5, 'planned-progression': 1 };

const rect = (x, y, width, height) => ({ x, y, width, height });
export const right = (box) => box.x + box.width;
export const bottom = (box) => box.y + box.height;
export const expand = (box, pad) => rect(box.x - pad, box.y - pad, box.width + 2 * pad, box.height + 2 * pad);
export const overlaps = (a, b) => a.x < right(b) && right(a) > b.x && a.y < bottom(b) && bottom(a) > b.y;

export function union(boxes) {
  if (!boxes.length) return rect(0, 0, 240, 180);
  let x = Infinity, y = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const box of boxes) {
    x = Math.min(x, box.x);
    y = Math.min(y, box.y);
    maxX = Math.max(maxX, right(box));
    maxY = Math.max(maxY, bottom(box));
  }
  return rect(x, y, maxX - x, maxY - y);
}

export class SpatialIndex {
  cells = new Map();

  *keys(box) {
    for (let x = Math.floor(box.x / cellSize); x <= Math.floor(right(box) / cellSize); x++) {
      for (let y = Math.floor(box.y / cellSize); y <= Math.floor(bottom(box) / cellSize); y++) yield x + ':' + y;
    }
  }

  insert(box) {
    for (const key of this.keys(box)) {
      if (!this.cells.has(key)) this.cells.set(key, []);
      this.cells.get(key).push(box);
    }
  }

  find(box) {
    const found = new Set();
    for (const key of this.keys(box)) {
      for (const candidate of this.cells.get(key) ?? []) {
        if (overlaps(box, candidate)) found.add(candidate);
      }
    }
    return found;
  }
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function wrapLabel(title, measure) {
  const lines = [];
  let line = '';
  function append(word) {
    const combined = line ? line + ' ' + word : word;
    if (measure(combined) <= LABEL_LIMIT) {
      line = combined;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  }
  for (const word of title.trim().split(/\s+/u)) {
    if (measure(word) <= LABEL_LIMIT) {
      append(word);
      continue;
    }
    if (line) lines.push(line);
    line = '';
    for (const { segment } of graphemes.segment(word)) {
      if (line && measure(line + segment) > LABEL_LIMIT) {
        lines.push(line);
        line = '';
      }
      line += segment;
    }
  }
  if (line || !lines.length) lines.push(line);
  return { lines, width: Math.max(48, ...lines.map((value) => measure(value) + 12)), height: lines.length * 17 + 8 };
}

function shape(id, x, y, label, span) {
  const body = rect(x - 28, y - 28, 56, 56);
  const text = rect(x - label.width / 2, y + 31, label.width, label.height);
  const duration = span ? {
    x: span.kind === 'year' ? span.left : x + TILE_HALF_SIZE - 1,
    end: span.right,
    y,
    kind: span.kind,
  } : null;
  const regions = [
    { ...body, kind: 'body', owner: id },
    { ...text, kind: 'label', owner: id },
  ];
  if (duration) {
    regions.push({
      ...rect(duration.x - 1, y - DURATION_HALF_HEIGHT - 1,
        duration.end - duration.x + (duration.kind === 'completed' ? 7 : 3), 2 * DURATION_HALF_HEIGHT + 2),
      kind: 'duration', owner: id,
    });
  }
  return { id, x, y, label, duration, regions, box: union(regions) };
}

function add(placed, occupied, point) {
  placed.set(point.id, point);
  for (const region of point.regions) occupied.insert(expand(region, clearance));
}

function fits(occupied, point) {
  return point.regions.every((region) => !occupied.find(expand(region, clearance)).size);
}

function nearby(node, anchor, label, occupied) {
  const direct = shape(node.id, anchor.x, anchor.y, label);
  if (fits(occupied, direct)) return direct;
  for (let ring = 1; ; ring++) {
    // Try nearby branches before using more distant space.
    const offsets = [[ring, 0], [0, ring], [0, -ring], [-ring, 0]];
    for (let i = 1; i <= ring; i++) {
      offsets.push([ring, i], [ring, -i], [-ring, i], [-ring, -i]);
      if (i < ring) offsets.push([i, ring], [i, -ring], [-i, ring], [-i, -ring]);
    }
    for (const [dx, dy] of offsets) {
      const candidate = shape(node.id, anchor.x + dx * 68, anchor.y + dy * 78, label);
      if (fits(occupied, candidate)) return candidate;
    }
  }
}

export function skillTree(nodes, edges, overrides, labels) {
  const sorted = [...nodes].sort((a, b) => a.id.localeCompare(b.id));
  const placed = new Map();
  const occupied = new SpatialIndex();
  const movedOverrides = [];
  const adjacent = new Map(sorted.map(({ id }) => [id, []]));
  for (const { source, target } of edges) {
    adjacent.get(source)?.push(target);
    adjacent.get(target)?.push(source);
  }
  const incoming = new Set(edges.map(({ target }) => target));
  const manual = sorted.filter(({ id }) => Object.hasOwn(overrides, id)).sort((a, b) =>
    Number(incoming.has(a.id)) - Number(incoming.has(b.id)) ||
    overrides[a.id].y - overrides[b.id].y || overrides[a.id].x - overrides[b.id].x || a.id.localeCompare(b.id));
  for (const node of manual) {
    const anchor = overrides[node.id];
    const point = nearby(node, anchor, labels.get(node.id), occupied);
    if (point.x !== anchor.x || point.y !== anchor.y) movedOverrides.push(node.id);
    add(placed, occupied, point);
  }
  let remaining = sorted.filter(({ id }) => !placed.has(id));
  let disconnected = 0;
  while (remaining.length) {
    const deferred = [];
    for (const node of remaining) {
      const neighbors = adjacent.get(node.id).map((id) => placed.get(id)).filter(Boolean);
      if (!neighbors.length) {
        deferred.push(node);
        continue;
      }
      const average = (key) => neighbors.reduce((sum, point) => sum + point[key], 0) / neighbors.length;
      add(placed, occupied, nearby(node, { x: average('x') + 168, y: average('y') }, labels.get(node.id), occupied));
    }
    if (deferred.length === remaining.length) {
      const seed = deferred.shift();
      const used = union([...placed.values()].map(({ box }) => box));
      const anchor = { x: used.x + (disconnected++ % 4) * 175, y: bottom(used) + 90 };
      add(placed, occupied, nearby(seed, anchor, labels.get(seed.id), occupied));
    }
    remaining = deferred;
  }
  const points = nodes.map(({ id }) => placed.get(id));
  return { points, bounds: expand(union(points.map(({ box }) => box)), 44), movedOverrides };
}

const fractions = (date) => {
  if (!date) return [];
  if ('year' in date) return [date.year * 4, date.year * 4 + 3];
  if ('quarter' in date) return [quarterIndex(date.quarter)];
  return [quarterIndex(date.start), ...(date.end && date.end !== 'ongoing' ? [quarterIndex(date.end)] : [])];
};

export function timelineLayout(nodes, edges, labels, treePoints, now = new Date()) {
  const present = currentQuarter(now);
  const dates = nodes.flatMap(({ timeline }) => fractions(timeline));
  const first = Math.floor(Math.min(2023 * 4, ...dates) / 4) * 4;
  const last = Math.floor(Math.max(first, present, ...dates) / 4) * 4 + 3;
  const count = last - first + 1;
  const datedWidth = count * QUARTER_WIDTH;
  const column = (index) => (index - first) * QUARTER_WIDTH;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const undated = treePoints.filter(({ id }) => !byId.get(id).timeline);
  const undatedBounds = union(undated.map(({ box }) => box));
  const undatedX = new Map(undated.map(({ id, x }) => [id, datedWidth + 44 + x - undatedBounds.x]));
  const intervals = nodes.map(({ id, timeline: date }) => {
    const quarter = fractions(date)[0];
    let x = date ? quarterCenter(quarter, first) : undatedX.get(id);
    let span;
    if (date && 'year' in date) {
      x = quarterCenter(quarter + 1, first);
      span = { left: column(quarter) + 12, right: column(quarter + 4) - 12, kind: 'year' };
    } else if (date?.start && date.end) {
      const endpoint = date.end === 'ongoing' ? Math.max(quarter, present) : quarterIndex(date.end);
      span = { right: column(endpoint + 1) - 10, kind: date.end === 'ongoing' ? 'ongoing' : 'completed' };
    }
    return { id, x, span, quarter: quarter ?? Infinity, label: labels.get(id) };
  });
  const connected = new Map(nodes.map(({ id }) => [id, []]));
  for (const { source, target, type } of edges) {
    const weight = timelineWeights[type] ?? 0;
    connected.get(source)?.push({ id: target, weight });
    connected.get(target)?.push({ id: source, weight });
  }
  intervals.sort((a, b) => a.quarter - b.quarter || a.x - b.x ||
    connected.get(b.id).length - connected.get(a.id).length || a.id.localeCompare(b.id));

  const rows = [], assigned = new Map(), placed = new Map();
  for (const item of intervals) {
    const { id, x, label, span } = item;
    const footprint = shape(id, x, 0, label, span).box;
    const low = footprint.x - clearance, high = right(footprint) + clearance;
    const neighbors = connected.get(id).filter(({ id }) => assigned.has(id));
    let best = rows.length, cost = Infinity;
    for (const [index, row] of rows.entries()) {
      if (row.items.some((other) => low < other.high && high > other.low)) continue;
      const score = index * timelineWeights.nearTop + neighbors.reduce((sum, link) =>
        sum + link.weight * Math.abs(index - assigned.get(link.id)), 0);
      if (score < cost) {
        best = index;
        cost = score;
      }
    }
    if (!rows[best]) rows.push({ items: [], below: 0 });
    const row = rows[best];
    row.items.push({ ...item, low, high });
    row.below = Math.max(row.below, bottom(footprint));
    assigned.set(id, best);
  }
  let y = 58;
  for (const [index, row] of rows.entries()) {
    for (const { id, x, label, span } of row.items) placed.set(id, { ...shape(id, x, y, label, span), row: index });
    y += row.below + 28 + 16;
  }
  const positioned = nodes.map(({ id }) => placed.get(id));
  const totalWidth = datedWidth + (undated.length ? undatedBounds.width + 88 : 0);
  return {
    points: positioned,
    bounds: rect(0, 0, totalWidth, Math.max(180, bottom(union(positioned.map(({ box }) => box))) + 28)),
    timeline: { first, count, datedWidth, undated: undated.length },
  };
}
