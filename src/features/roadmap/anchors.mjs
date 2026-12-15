import { DURATION_HALF_HEIGHT, TILE_HALF_SIZE, bottom } from './geometry.mjs';
import { quarterCenter, quarterText } from './temporal.mjs';

const normalPorts = [
  { side: 'left', direction: [-1, 0] }, { side: 'right', direction: [1, 0] },
  { side: 'top', direction: [0, -1] }, { side: 'bottom', direction: [0, 1] },
];

export function attachmentPorts(point, anchor, timeline) {
  if (anchor && timeline && point.duration) {
    const x = anchor.kind === 'end' ? point.duration.end :
      anchor.kind === 'start' ? point.x + TILE_HALF_SIZE :
        quarterCenter(anchor.quarter, timeline.first);
    const label = anchor.kind === 'quarter' ? quarterText(anchor.quarter) :
      (anchor.kind === 'start' ? 'Start' : 'End') + ' · ' + quarterText(anchor.quarter);
    // In the starting quarter, the canonical quarter center is inside the tile.
    if (x === point.x) {
      const position = { x, y: point.y - TILE_HALF_SIZE };
      return [{ position, direction: [0, -1], marker: { ...position, id: point.id, kind: anchor.kind, label } }];
    }
    const position = { x, y: point.y };
    const directions = [[0, -1], [0, 1]];
    if (anchor.kind === 'start' || anchor.kind === 'end') directions.push([1, 0]);
    return directions.map((direction) => ({ position, direction, marker: { ...position, id: point.id, kind: anchor.kind, label } }));
  }

  return normalPorts.map(({ side, direction }) => {
    if (side === 'bottom') {
      return { position: { x: point.x, y: bottom(point.regions.find(({ kind }) => kind === 'label')) }, direction };
    }
    const [dx, dy] = direction;
    const nearRibbon = point.duration && (side === 'right' || (side === 'left' && point.duration.kind === 'year'));
    return { position: {
      x: point.x + dx * TILE_HALF_SIZE,
      y: point.y + dy * TILE_HALF_SIZE - (nearRibbon ? DURATION_HALF_HEIGHT + 6 : 0),
    }, direction };
  });
}
