import { create } from 'fontkit';
import { readFileSync } from 'node:fs';
import { LABEL_SIZE, skillTree, timelineLayout, wrapLabel } from './geometry.mjs';
import { routeEdges } from './routing.mjs';

let font;
const widths = new Map();
export function measureLabel(text) {
  if (!font) {
    const path = import.meta.resolve('@fontsource/inter/files/inter-latin-500-normal.woff2');
    font = create(readFileSync(new URL(path)));
  }
  if (!widths.has(text)) {
    const run = font.layout(text);
    // Allow extra room for unsupported glyphs rendered in the browser's fallback face.
    const fallback = run.glyphs.filter(({ id }) => id === 0).length * LABEL_SIZE * 0.65;
    widths.set(text, Math.ceil(run.advanceWidth / font.unitsPerEm * LABEL_SIZE + fallback + 2));
  }
  return widths.get(text);
}

export function layoutRoadmap(nodes, edges, overrides, now) {
  const labels = new Map(nodes.map((node) => [node.id, wrapLabel(node.shortLabel ?? node.title, measureLabel)]));
  const tree = skillTree(nodes, edges, overrides, labels);
  const timeline = timelineLayout(nodes, edges, labels, tree.points, now);
  return { tree, timeline };
}

export function renderLayout(layout, edges) {
  return {
    bounds: layout.bounds,
    timeline: layout.timeline,
    points: layout.points.map(({ regions, ...point }) => point),
    edges: routeEdges(layout, edges).map(({ points, polyline, crossings, ...edge }) => edge),
  };
}
