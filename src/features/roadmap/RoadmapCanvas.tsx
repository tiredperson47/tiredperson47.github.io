import { Fragment, memo, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, type PointerEvent, type Ref } from 'react';
import { labelFor } from '../../lib/labels.mjs';
import { DURATION_HALF_HEIGHT, QUARTER_WIDTH, TILE_HALF_SIZE, expand, quarterText, union } from './geometry.mjs';
import { chronology, edgeKey, type selectionWave } from './model.mjs';
import { milestoneIcon } from './icons';
import type { Box, Layout, MilestoneCard, Point, TimelineConnections, TimelineDock, View, ViewportActions } from './types';

type Props = {
  view: View;
  layout: Layout;
  nodes: Map<string, MilestoneCard>;
  matches: Set<string>;
  visible: Set<string>;
  selected: string | null;
  connectionsMode: TimelineConnections;
  highlighted: ReturnType<typeof selectionWave>;
  onSelect: (id: string) => void;
  controls: Ref<ViewportActions>;
};

const viewBox = ({ x, y, width, height }: Box) => [x, y, width, height].join(' ');
const bounded = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function fitBounds(points: Point[], ids: Set<string>) {
  const shown = points.filter(({ id }) => ids.has(id));
  return shown.length ? expand(union(shown.map(({ box }) => box)), 28) : null;
}

function DurationBar({ duration, nodeX }: { duration: NonNullable<Point['duration']>; nodeX: number }) {
  const { x, y, end, kind } = duration;
  const height = DURATION_HALF_HEIGHT;
  const top = y - height, bottom = y + height;
  return <g className="roadmap-duration" data-kind={kind} aria-hidden="true">
    {kind === 'ongoing' ? <>
      <path className="roadmap-duration-fill" d={`M ${x} ${top} H ${end - 11} L ${end} ${y} L ${end - 11} ${bottom} H ${x} Z`} />
      <path className="roadmap-duration-outline" d={`M ${x} ${top} H ${end - 11} M ${x} ${bottom} H ${end - 11}`} />
      <path className="roadmap-duration-arrow" d={`M ${end - 11} ${top} L ${end} ${y} L ${end - 11} ${bottom}`} />
    </> : <>
      <rect className="roadmap-duration-bar" x={x} y={top} width={end - x} height={height * 2} rx={height} />
      {kind === 'completed' && <circle className="roadmap-duration-dot" cx={end} cy={y} r="6" />}
      {kind === 'year' && <text x={(x + nodeX - TILE_HALF_SIZE) / 2} y={y} textAnchor="middle" dominantBaseline="central">
        Year only
      </text>}
    </>}
  </g>;
}

const Scene = memo(function Scene({ layout, nodes, matches, visible, selected, connectionsMode, highlighted, onSelect }:
  Omit<Props, 'view' | 'controls'>) {
  const junctions = new Map<string, { dock: TimelineDock; active: boolean }>();
  const edges = layout.edges.flatMap((edge) => {
    if (!visible.has(edge.source) || !visible.has(edge.target) || connectionsMode === 'none') return [];
    const key = edgeKey(edge.source, edge.target, edge.type);
    const pulse = highlighted.edges.get(key);
    const active = pulse !== undefined;
    if (connectionsMode === 'path' && !active) return [];
    for (const dock of edge.docks) {
      const dockKey = `${dock.id}:${dock.x}:${dock.y}`;
      junctions.set(dockKey, { dock, active: active || Boolean(junctions.get(dockKey)?.active) });
    }
    return [{ edge, key, pulse, active }];
  });
  return <>
    <defs>
      <pattern id="roadmap-dots" width="24" height="24" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1" fill="var(--line)" />
      </pattern>
      <marker id="roadmap-arrow" markerWidth="5" markerHeight="6" refX="4" refY="3" orient="auto-start-reverse">
        <path d="M 0 0 L 5 3 L 0 6 Z" fill="context-stroke" />
      </marker>
    </defs>
    {!layout.timeline && <rect x="-1000000" y="-1000000" width="2000000" height="2000000"
      fill="url(#roadmap-dots)" aria-hidden="true" />}
    {layout.timeline && <g aria-hidden="true">
      {Array.from({ length: layout.timeline.count }, (_, i) => {
        const isYear = (layout.timeline!.first + i) % 4 === 0;
        const x = i * QUARTER_WIDTH;
        return <line key={i} x1={x} x2={x} y1="0" y2={layout.bounds.height}
          className={isYear ? 'roadmap-year-line' : 'roadmap-quarter-line'} />;
      })}
      {layout.timeline.undated > 0 && <rect x={layout.timeline.datedWidth} y="0"
        width={layout.bounds.width - layout.timeline.datedWidth} height={layout.bounds.height} className="roadmap-undated" />}
    </g>}
    {layout.timeline && <g aria-hidden="true" pointerEvents="none">
      {layout.points.map(({ id, x, duration }) => visible.has(id) && duration && <g key={id}
        className="roadmap-ribbon" data-status={nodes.get(id)?.status} data-context={!matches.has(id)}>
        <DurationBar duration={duration} nodeX={x} />
      </g>)}
    </g>}
    <g aria-hidden="true" pointerEvents="none">
      {edges.map(({ edge: { source, target, type, d, fallback, crossesUndated, crossesRibbon }, key, pulse, active }) => {
        return <Fragment key={key}>
          {crossesRibbon && <path className="roadmap-edge-underlay" d={d} data-highlight={active} />}
          <path d={d} className="roadmap-edge" data-type={type} data-fallback={fallback}
            data-muted={!matches.has(source) || !matches.has(target)} data-highlight={active}
            data-crosses-undated={crossesUndated}
            markerStart={type === 'related' ? 'url(#roadmap-arrow)' : undefined}
            markerEnd={type === 'related' || type === 'prerequisite' ? 'url(#roadmap-arrow)' : undefined} />
          {pulse && <path key={selected} d={d} pathLength="100" className="roadmap-edge-flow" data-reverse={pulse.reverse}
            style={{ animationDelay: `${pulse.delay}ms`, animationDuration: `${highlighted.duration}ms` }} />}
        </Fragment>;
      })}
    </g>
    {[...junctions].map(([key, { dock, active }]) => <g key={key} className="roadmap-anchor" role="button" tabIndex={0}
      aria-label={nodes.get(dock.id)?.title + ' · ' + dock.label}
      data-highlight={active} data-kind={dock.kind} onClick={() => onSelect(dock.id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(dock.id); }
      }}>
      <title>{nodes.get(dock.id)?.title} · {dock.label}</title>
      <circle className="roadmap-anchor-hit" cx={dock.x} cy={dock.y} r="9" />
      <circle className="roadmap-anchor-dot" cx={dock.x} cy={dock.y} r="3.5" />
    </g>)}
    {layout.points.map((point) => {
      if (!visible.has(point.id)) return null;
      const item = nodes.get(point.id)!;
      const Icon = milestoneIcon(item.type);
      const { x, y, label } = point;
      const arrival = highlighted.nodes.get(item.id);
      return <g key={item.id} className="roadmap-node" data-node={item.id} data-status={item.status}
        data-context={!matches.has(item.id)} data-highlight={arrival !== undefined} aria-pressed={selected === item.id}
        role="button" tabIndex={0} aria-label={item.title}
        aria-description={`${labelFor(item.type)} · ${labelFor(item.status ?? 'unspecified')} · ${chronology(item.timeline)}`}
        onClick={() => onSelect(item.id)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(item.id); }
        }}>
        <g transform={`translate(${x} ${y})`}>
          <rect className="roadmap-node-ring" x="-28" y="-28" width="56" height="56" rx="13" />
          <rect className="roadmap-node-tile" x={-TILE_HALF_SIZE} y={-TILE_HALF_SIZE}
            width={2 * TILE_HALF_SIZE} height={2 * TILE_HALF_SIZE} rx="10" />
          {arrival !== undefined && <rect key={selected} className="roadmap-node-flash" x="-28" y="-28"
            width="56" height="56" rx="13" style={{ animationDelay: `${arrival}ms` }} />}
          <Icon className="roadmap-node-icon" x="-12" y="-12" width="24" height="24" aria-hidden="true" />
          <rect className="roadmap-node-caption" x={-label.width / 2} y="31" width={label.width} height={label.height} rx="5" />
          <text className="roadmap-node-label" textAnchor="middle" aria-hidden="true">
            {label.lines.map((line, i) => <tspan key={i} x="0" y={47 + i * 17}>{line}</tspan>)}
          </text>
        </g>
      </g>;
    })}
  </>;
});

function TimelineHeader({ layout }: { layout: Layout }) {
  const timeline = layout.timeline!;
  const quarters = Array.from({ length: timeline.count }, (_, i) => quarterText(i + timeline.first));
  const years: { year: string; count: number }[] = [];
  for (const quarter of quarters) {
    const year = quarter.slice(0, 4);
    if (years.at(-1)?.year === year) years.at(-1)!.count++;
    else years.push({ year, count: 1 });
  }
  return <div className="roadmap-time-header" aria-hidden="true">
    <div className="roadmap-years">
      {years.map(({ year, count }) => <span key={year} style={{ width: `calc(${count * QUARTER_WIDTH}px * var(--scale))` }}><b>{year}</b></span>)}
      {timeline.undated > 0 && <span className="roadmap-time-undated"
        style={{ width: `calc(${layout.bounds.width - timeline.datedWidth}px * var(--scale))` }}><b>Undated</b></span>}
    </div>
    <div className="roadmap-quarters">
      {quarters.map((quarter) => <span key={quarter} style={{ width: `calc(${QUARTER_WIDTH}px * var(--scale))` }}>{quarter.slice(-2)}</span>)}
    </div>
  </div>;
}

export default function RoadmapCanvas({ controls, view, layout, ...scene }: Props) {
  const { bounds } = layout;
  const headerHeight = view === 'timeline' ? 50 : 0;
  const scroll = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const scale = useRef(1);
  const atDefault = useRef(true);
  const frame = useRef(0);
  const pendingScroll = useRef<{ x: number; y: number } | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);
  const points = useMemo(() => new Map(layout.points.map((point) => [point.id, point])), [layout]);

  function updateViewport() {
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      if (track.current) {
        track.current.style.setProperty('--scale', String(scale.current));
        if (view === 'timeline') track.current.dataset.showQuarters = String(scale.current * QUARTER_WIDTH >= 32);
        if (pendingScroll.current && scroll.current) {
          scroll.current.scrollLeft = pendingScroll.current.x;
          scroll.current.scrollTop = pendingScroll.current.y;
          pendingScroll.current = null;
        }
      }
    });
  }

  function zoom(factor: number) {
    const el = scroll.current;
    if (!el) return;
    atDefault.current = false;
    const next = bounded(scale.current / factor, Math.min(scale.current, 0.2), 2.4);
    const offset = pendingScroll.current ?? { x: el.scrollLeft, y: el.scrollTop };
    pendingScroll.current = {
      x: Math.max(0, (offset.x + el.clientWidth / 2) * next / scale.current - el.clientWidth / 2),
      y: offset.y * next / scale.current,
    };
    scale.current = next;
    updateViewport();
  }

  function focusPoint(point: Point) {
    const el = scroll.current;
    if (!el) return;
    const offset = pendingScroll.current ?? { x: el.scrollLeft, y: el.scrollTop };
    const left = (point.box.x - bounds.x) * scale.current;
    const right = left + point.box.width * scale.current;
    const top = (point.box.y - bounds.y) * scale.current;
    const bottom = top + point.box.height * scale.current;
    const height = Math.max(1, el.clientHeight - headerHeight);
    const fitsX = left >= offset.x && right <= offset.x + el.clientWidth;
    const fitsY = top >= offset.y && bottom <= offset.y + height;
    if (view === 'tree' && fitsX && fitsY) return;
    pendingScroll.current = {
      x: view === 'tree' && fitsX ? offset.x :
        Math.max(0, (point.x - bounds.x) * scale.current - el.clientWidth / 2),
      y: fitsY ? offset.y : Math.max(0, (top + bottom - height) / 2),
    };
    atDefault.current = false;
    updateViewport();
  }

  function initialFrame() {
    const el = scroll.current;
    if (!el) return;
    const { clientWidth, clientHeight } = el;
    const maxScale = view === 'timeline' ? bounded(clientWidth / (4 * QUARTER_WIDTH), 0.65, 1) : 1;
    // Fit every row at the opening zoom and let the graph extend horizontally.
    scale.current = Math.min(maxScale, Math.max(1, clientHeight - headerHeight) / bounds.height);
    pendingScroll.current = { x: 0, y: 0 };
    updateViewport();
  }

  useImperativeHandle(controls, () => ({
    zoom,
    reset() {
      atDefault.current = true;
      initialFrame();
    },
    fit(ids) {
      const el = scroll.current;
      const extents = fitBounds(layout.points, ids);
      if (!el || !extents) return;
      atDefault.current = false;
      scale.current = Math.min(el.clientWidth / extents.width,
        Math.max(1, el.clientHeight - headerHeight) / extents.height, 1.45);
      pendingScroll.current = {
        x: Math.max(0, (extents.x - bounds.x) * scale.current),
        y: Math.max(0, (extents.y - bounds.y) * scale.current),
      };
      updateViewport();
    },
    focus(id) {
      const point = points.get(id);
      if (point) focusPoint(point);
    },
  }));

  useLayoutEffect(() => {
    const el = scroll.current;
    if (!el) return;
    initialFrame();
    const observer = new ResizeObserver(() => {
      if (atDefault.current) initialFrame();
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame.current);
      frame.current = 0;
    };
  }, [view, layout]);

  useEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const wheel = (event: WheelEvent) => {
      const modifier = event.ctrlKey || event.metaKey;
      const units = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? el.clientHeight : 1;
      const dy = event.deltaY * units;
      if (modifier) {
        if (!dy) return;
        event.preventDefault();
        zoom(Math.exp(bounded(dy, -100, 100) * 0.0008));
      } else if (Math.abs(event.deltaX) < 0.5 && dy) {
        const next = bounded(el.scrollLeft + dy, 0, el.scrollWidth - el.clientWidth);
        if (next !== el.scrollLeft) {
          atDefault.current = false;
          event.preventDefault();
          el.scrollLeft = next;
        }
      }
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [view, layout]);

  function begin(event: PointerEvent<SVGSVGElement>) {
    const el = scroll.current;
    const origin = event.target instanceof Element ? event.target : event.currentTarget;
    if (!el || event.button !== 0) return;
    suppressClick.current = false;
    if (event.pointerType === 'touch' || (view === 'timeline' && origin.closest('.roadmap-node, .roadmap-anchor'))) return;
    drag.current = {
      id: event.pointerId, x: event.clientX, y: event.clientY, moved: false,
      left: el.scrollLeft, top: el.scrollTop,
    };
    origin.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    const p = drag.current;
    if (!p || p.id !== event.pointerId) return;
    if (!p.moved && Math.hypot(event.clientX - p.x, event.clientY - p.y) < 4) return;
    p.moved = true;
    suppressClick.current = true;
    atDefault.current = false;
    pendingScroll.current = { x: p.left - (event.clientX - p.x), y: p.top - (event.clientY - p.y) };
    updateViewport();
  }

  const graphic = <svg viewBox={viewBox(bounds)} role="group"
    aria-label={view === 'tree' ? 'Skill Tree graph' : 'Quarterly milestones'}
    onPointerDown={begin} onPointerMove={move} onLostPointerCapture={() => { drag.current = null; }}
    onClickCapture={(event) => {
      if (!suppressClick.current || !event.detail) return;
      suppressClick.current = false;
      event.preventDefault();
      event.stopPropagation();
    }}>
    <Scene layout={layout} {...scene} />
  </svg>;

  return <div ref={scroll} className="roadmap-canvas" data-view={view}
    onScroll={(event) => {
      if (event.currentTarget.scrollTop || event.currentTarget.scrollLeft) atDefault.current = false;
    }}
    tabIndex={0}
    aria-label={view === 'timeline' ? 'Quarterly timeline, scroll horizontally' : 'Skill Tree, scroll horizontally'}>
    <div ref={track} className="roadmap-track" data-show-quarters="true"
      style={{ width: `calc(${bounds.width}px * var(--scale))` }}>
      {view === 'timeline' && <TimelineHeader layout={layout} />}
      <div style={{ height: `calc(${bounds.height}px * var(--scale))` }}>{graphic}</div>
    </div>
  </div>;
}
