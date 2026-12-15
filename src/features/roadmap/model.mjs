const isAncestry = (edge) => edge.type === 'progression' || edge.type === 'prerequisite';
export const edgeKey = (source, target, type) => source + ':' + target + ':' + type;

export function graphIndex(nodes, edges) {
  const incoming = new Map(nodes.map(({ id }) => [id, []]));
  const adjacent = new Map(nodes.map(({ id }) => [id, []]));
  for (const edge of edges) {
    adjacent.get(edge.source)?.push(edge);
    adjacent.get(edge.target)?.push(edge);
    if (isAncestry(edge)) incoming.get(edge.target)?.push(edge);
  }
  return { incoming, adjacent };
}

export function ancestors(ids, incoming, visible = null) {
  const nodes = new Set(ids);
  const edges = new Set();
  const pending = [...nodes];
  while (pending.length) {
    for (const edge of incoming.get(pending.pop()) ?? []) {
      if (visible && !visible.has(edge.source)) continue;
      edges.add(edge);
      if (!nodes.has(edge.source)) {
        nodes.add(edge.source);
        pending.push(edge.source);
      }
    }
  }
  return { nodes, edges };
}

function selectionPath(selected, { incoming, adjacent }, visible) {
  const path = new Map();
  const remaining = new Set(visible);
  let seeds = new Set([selected]);
  while (seeds.size) {
    const layer = ancestors(seeds, incoming, remaining);
    seeds = new Set();
    for (const id of layer.nodes) {
      remaining.delete(id);
      path.set(id, []);
    }
    for (const edge of layer.edges) path.get(edge.target).push(edge);
    // Trace planned steps and associations after finding this layer's established predecessors.
    for (const target of layer.nodes) {
      for (const edge of adjacent.get(target) ?? []) {
        const related = edge.type === 'related';
        const plannedPredecessor = edge.type === 'planned-progression' && edge.target === target;
        if (!related && !plannedPredecessor) continue;
        const reverse = related && edge.source === target;
        const source = reverse ? edge.target : edge.source;
        if (!remaining.has(source)) continue;
        seeds.add(source);
        path.get(target).push(reverse ? { ...edge, source, target, reverse } : edge);
      }
    }
  }
  // A predecessor can feed two branches. Retain that connection when it keeps the path acyclic.
  for (const [target, predecessors] of path) {
    for (const edge of adjacent.get(target) ?? []) {
      if (edge.target !== target || edge.type === 'related') continue;
      if (path.has(edge.source) && !predecessors.includes(edge) && !ancestors([edge.source], path).nodes.has(target)) {
        predecessors.push(edge);
      }
    }
  }
  return path;
}

export function selectionWave(selected, graph, visible) {
  const nodes = new Map(), edges = new Map();
  if (!selected || !visible.has(selected)) return { nodes, edges, duration: 0 };
  const path = selectionPath(selected, graph, visible);
  const pending = new Map([...path.keys()].map((id) => [id, 0]));
  for (const predecessors of path.values()) {
    for (const { source } of predecessors) pending.set(source, pending.get(source) + 1);
  }

  // Follow the visible path backward so each downstream tile wakes after its predecessors.
  const levels = new Map([[selected, 0]]);
  const queue = [selected];
  for (const id of queue) {
    for (const { source } of path.get(id)) {
      levels.set(source, Math.max(levels.get(source) ?? 0, levels.get(id) + 1));
      const remaining = pending.get(source) - 1;
      pending.set(source, remaining);
      if (!remaining) queue.push(source);
    }
  }
  const depth = Math.max(...levels.values());
  const duration = Math.min(205, 750 / Math.max(1, depth));
  for (const [id, level] of levels) nodes.set(id, (depth - level) * duration);
  for (const [target, predecessors] of path) {
    for (const { source, type, reverse = false } of predecessors) {
      const key = reverse ? edgeKey(target, source, type) : edgeKey(source, target, type);
      edges.set(key, { delay: Math.max(0, nodes.get(target) - duration), reverse });
    }
  }
  // Related links within an existing path can carry the pulse between different arrival times.
  for (const [id, arrival] of nodes) {
    for (const { source, target, type } of graph.adjacent.get(id) ?? []) {
      if (type !== 'related' || source !== id) continue;
      const targetArrival = nodes.get(target);
      const key = edgeKey(source, target, type);
      if (targetArrival === undefined || arrival === targetArrival || edges.has(key)) continue;
      edges.set(key, { delay: Math.max(arrival, targetArrival) - duration, reverse: arrival > targetArrival });
    }
  }
  return { nodes, edges, duration };
}

export function filterMilestones(nodes, incoming, categories, statuses, showContext) {
  const matches = new Set(nodes.filter((node) =>
    (!categories.size || node.categories.some((category) => categories.has(category))) &&
    (!statuses.size || statuses.has(node.status))).map(({ id }) => id));
  const visible = showContext ? ancestors(matches, incoming).nodes : matches;
  return { matches, visible, contextualCount: visible.size - matches.size };
}

export function chronology(timeline) {
  if (!timeline) return 'Date unknown';
  const qualifier = timeline.approximate ? 'Approx. ' : '';
  if ('year' in timeline) return qualifier + timeline.year + ' · year only';
  if ('quarter' in timeline) return qualifier + timeline.quarter;
  if (timeline.end === 'ongoing') return qualifier + timeline.start + ' · ongoing';
  return qualifier + (timeline.end ? timeline.start + '–' + timeline.end : timeline.start + ' · end unknown');
}

/** @returns {{ selected: string | undefined, invalid: boolean, view: 'tree' | 'timeline' }} */
export function milestoneSelection(search, nodes) {
  const params = new URLSearchParams(search);
  const requested = params.get('node');
  const node = requested && nodes.find((item) => item.id === requested || item.legacyId === requested);
  return { selected: node ? node.id : undefined, invalid: Boolean(requested && !node),
    view: params.get('view') === 'timeline' ? 'timeline' : 'tree' };
}
