export const CORNER_RADIUS = 18;
export const pointText = ({ x, y }) => Math.round(x * 10) / 10 + ' ' + Math.round(y * 10) / 10;
export const routeLength = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

const between = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const same = (a, b) => a.x === b.x && a.y === b.y;

export function roundRoute(points, isClear, limit = CORNER_RADIUS) {
  if (points.length < 2) return { d: points.length ? 'M ' + pointText(points[0]) : '', points };
  const samples = [points[0]];
  let d = 'M ' + pointText(points[0]);
  function line(point) {
    if (same(samples.at(-1), point)) return;
    d += ' L ' + pointText(point);
    samples.push(point);
  }
  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1], corner = points[i], next = points[i + 1];
    const before = routeLength(corner, prev), after = routeLength(corner, next);
    let radius = Math.min(limit, before / 2, after / 2);
    let rounded;
    while (radius >= 1) {
      const start = between(corner, prev, radius / before);
      const end = between(corner, next, radius / after);
      const arc = [start];
      for (let step = 1; step <= 8; step++) {
        const t = step / 8;
        arc.push(between(between(start, corner, t), between(corner, end, t), t));
      }
      if (isClear(arc)) {
        line(start);
        d += ' Q ' + pointText(corner) + ' ' + pointText(end);
        samples.push(...arc.slice(1));
        rounded = true;
        break;
      }
      radius /= 2;
    }
    if (!rounded) line(corner);
  }
  line(points.at(-1));
  if (!isClear(samples)) return { d: 'M ' + points.map(pointText).join(' L '), points };
  return { d, points: samples };
}
