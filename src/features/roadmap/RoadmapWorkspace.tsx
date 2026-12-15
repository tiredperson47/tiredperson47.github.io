import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Expand, Minimize, Minus, Plus, RotateCcw } from 'lucide-react';
import { labelFor } from '../../lib/labels.mjs';
import type { Relationship } from '../../data/roadmap';
import { filterMilestones, graphIndex, milestoneSelection, selectionWave } from './model.mjs';
import RoadmapCanvas from './RoadmapCanvas';
import MilestoneInspector from './MilestoneInspector';
import type { Layout, MilestoneCard, TimelineConnections, View, ViewportActions } from './types';
import './roadmap.css';

const statuses = ['completed', 'in-progress', 'planned', 'inactive'];
type Props = { milestones: MilestoneCard[]; relationships: Relationship[]; layouts: Record<View, Layout> };

function writeLocation(selected: string | null, view: View, historyMode: 'push' | 'replace' = 'push') {
  const url = new URL(location.href);
  if (selected) url.searchParams.set('node', selected);
  else url.searchParams.delete('node');
  if (view === 'timeline') url.searchParams.set('view', view);
  else url.searchParams.delete('view');
  const state = { ...history.state, roadmapInspectorClosed: selected === null };
  if (url.href !== location.href || (selected === null && history.state?.roadmapInspectorClosed !== true)) {
    if (historyMode === 'push') history.pushState(state, '', url);
    else history.replaceState(state, '', url);
  }
  return url.href;
}

function Filter({ title, options, selected, toggle }: {
  title: string; options: string[]; selected: Set<string>; toggle: (value: string) => void;
}) {
  return <details className="roadmap-filter">
    <summary>{title}{selected.size ? ` (${selected.size})` : ''}</summary>
    <fieldset>
      <legend className="visually-hidden">{title}</legend>
      {options.map((option) => <label key={option}>
        <input type="checkbox" checked={selected.has(option)} onChange={() => toggle(option)} />
        {labelFor(option)}
      </label>)}
    </fieldset>
  </details>;
}

const toggled = (current: Set<string>, value: string) => {
  const next = new Set(current);
  if (next.has(value)) next.delete(value);
  else next.add(value);
  return next;
};

export default function RoadmapWorkspace({ milestones, relationships, layouts }: Props) {
  const defaultSelection = milestones.find(({ id }) => id === 'start')?.id ?? null;
  const [view, setView] = useState<View>('tree');
  const [selected, setSelected] = useState<string | null>(defaultSelection);
  const [timelineConnections, setTimelineConnections] = useState<TimelineConnections>('all');
  const [categories, setCategories] = useState(new Set<string>());
  const [statusFilter, setStatusFilter] = useState(new Set<string>());
  const [showContext, setShowContext] = useState(true);
  const [notice, setNotice] = useState('');
  const [expanded, setExpanded] = useState(false);
  const workspace = useRef<HTMLDivElement>(null);
  const fullscreenTrigger = useRef<HTMLButtonElement>(null);
  const nativeFullscreen = useRef(false);
  const viewport = useRef<ViewportActions>(null);
  const [focusRequest, setFocusRequest] = useState<{ id: string; view: View } | null>(null);
  const nodes = useMemo(() => new Map(milestones.map((node) => [node.id, node])), [milestones]);
  const options = useMemo(() => [...new Set(milestones.flatMap(({ categories }) => categories))].sort(), [milestones]);
  const graph = useMemo(() => graphIndex(milestones, relationships), [milestones, relationships]);
  const filter = useMemo(() => filterMilestones(milestones, graph.incoming, categories, statusFilter, showContext),
    [milestones, graph, categories, statusFilter, showContext]);
  const visibility = useRef(filter.visible);
  visibility.current = filter.visible;
  const publishedSelection = selected && filter.visible.has(selected) ? selected : null;

  const connectionsMode = view === 'tree' ? 'all' : timelineConnections;
  const waveTarget = connectionsMode === 'none' ? null : publishedSelection;
  const highlighted = useMemo(() => selectionWave(waveTarget, graph, filter.visible),
    [filter.visible, graph, waveTarget]);

  const readLocation = useCallback(() => {
    const state = milestoneSelection(location.search, milestones);
    const params = new URLSearchParams(location.search);
    const inspectorClosed = params.has('node') || history.state?.roadmapInspectorClosed;
    const next = state.selected ?? (inspectorClosed ? null : defaultSelection);
    if (next && !visibility.current.has(next)) {
      setCategories(new Set());
      setStatusFilter(new Set());
    }
    setFocusRequest(state.selected ? { id: state.selected, view: state.view } : null);
    setView(state.view);
    setSelected(next);
    setNotice(state.invalid ? 'This link points to a milestone that is unavailable.' : '');
    if (state.selected) {
      if (state.selected !== params.get('node')) writeLocation(state.selected, state.view, 'replace');
    }
  }, [defaultSelection, milestones]);

  useEffect(() => {
    readLocation();
    addEventListener('popstate', readLocation);
    return () => removeEventListener('popstate', readLocation);
  }, [readLocation]);

  useEffect(() => {
    if (focusRequest?.view === view && filter.visible.has(focusRequest.id)) {
      viewport.current?.focus(focusRequest.id);
      setFocusRequest(null);
    }
  }, [view, focusRequest, filter.visible]);

  useEffect(() => {
    if (selected && !filter.visible.has(selected)) {
      setSelected(null);
      setNotice('The selected milestone was hidden by the filters.');
      writeLocation(null, view, 'replace');
    }
  }, [selected, filter.visible, view]);

  const selectNode = useCallback((id: string, focus = false) => {
    if (!visibility.current.has(id)) {
      setCategories(new Set());
      setStatusFilter(new Set());
    }
    setNotice('');
    setSelected(id);
    if (focus) setFocusRequest({ id, view });
    writeLocation(id, view);
  }, [view]);

  function switchView(next: View) {
    if (next === view) return;
    const explicit = new URLSearchParams(location.search).has('node') ? publishedSelection : null;
    setFocusRequest(explicit ? { id: explicit, view: next } : null);
    setView(next);
    if (!explicit && publishedSelection) {
      const url = new URL(location.href);
      if (next === 'timeline') url.searchParams.set('view', next);
      else url.searchParams.delete('view');
      history.pushState({ ...history.state, roadmapInspectorClosed: false }, '', url);
    } else writeLocation(explicit, next);
  }

  function closeInspector() {
    setSelected(null);
    writeLocation(null, view);
    workspace.current?.querySelector<HTMLSelectElement>('[aria-label="Milestone list"]')?.focus();
  }

  async function toggleFullscreen() {
    if (expanded) {
      if (document.fullscreenElement === workspace.current) await document.exitFullscreen().catch(() => {});
      setExpanded(false);
      fullscreenTrigger.current?.focus();
      return;
    }
    setExpanded(true);
    try {
      if (workspace.current?.requestFullscreen) {
        await workspace.current.requestFullscreen();
        nativeFullscreen.current = true;
      }
    } catch {
      // The fixed workspace also supports browsers without fullscreen permission.
    }
  }

  useEffect(() => {
    if (!expanded) return;
    const onChange = () => {
      if (nativeFullscreen.current && !document.fullscreenElement) {
        nativeFullscreen.current = false;
        setExpanded(false);
        fullscreenTrigger.current?.focus();
      }
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && !document.fullscreenElement) {
        setExpanded(false);
        fullscreenTrigger.current?.focus();
      }
    };
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('keydown', onKey);
      nativeFullscreen.current = false;
    };
  }, [expanded]);

  const node = publishedSelection ? nodes.get(publishedSelection) : undefined;
  const connections: Relationship[] = node ? graph.adjacent.get(node.id) ?? [] : [];
  const matchSummary = `${filter.matches.size} of ${milestones.length} milestones` +
    (filter.contextualCount ? ` · ${filter.contextualCount} connecting` : '');

  return <div ref={workspace} className="roadmap-workspace" data-expanded={expanded}>
    <div className="roadmap-toolbar row">
      <div className="roadmap-switch" role="group" aria-label="Roadmap layout">
        <button type="button" aria-pressed={view === 'tree'} onClick={() => switchView('tree')}>Skill Tree</button>
        <button type="button" aria-pressed={view === 'timeline'} onClick={() => switchView('timeline')}>Timeline</button>
      </div>
      <div className="roadmap-filters row">
        <Filter title="Categories" options={options} selected={categories} toggle={(value) => setCategories((prev) => toggled(prev, value))} />
        <Filter title="Statuses" options={statuses} selected={statusFilter} toggle={(value) => setStatusFilter((prev) => toggled(prev, value))} />
        <label className="roadmap-context-toggle"><input type="checkbox" checked={showContext}
          onChange={(event) => setShowContext(event.target.checked)} /> Show connecting milestones</label>
        {(categories.size > 0 || statusFilter.size > 0) && <button type="button" className="roadmap-clear" onClick={() => {
          setCategories(new Set()); setStatusFilter(new Set()); setNotice('');
        }}>Clear filters</button>}
      </div>
      {view === 'timeline' && <select className="roadmap-connection-mode" aria-label="Timeline connections"
        value={timelineConnections} onChange={(event) => setTimelineConnections(event.target.value as TimelineConnections)}>
        <option value="all">All connections</option>
        <option value="path">Progression path</option>
        <option value="none">Timeline only</option>
      </select>}
      <button ref={fullscreenTrigger} type="button" className="button roadmap-fullscreen" onClick={toggleFullscreen}>
        {expanded ? <Minimize size={15} /> : <Expand size={15} />}
        {expanded ? 'Exit fullscreen' : 'Fullscreen'}
      </button>
    </div>

    <div className="roadmap-layout">
      <div className="roadmap-graph-panel">
        <div className="roadmap-viewport-bar row">
          <button type="button" className="icon-button" aria-label="Zoom in" onClick={() => viewport.current?.zoom(1 / 1.2)}><Plus size={17} /></button>
          <button type="button" className="icon-button" aria-label="Zoom out" onClick={() => viewport.current?.zoom(1.2)}><Minus size={17} /></button>
          <button type="button" className="button" onClick={() => viewport.current?.reset()}><RotateCcw size={14} /> Reset view</button>
          <button type="button" onClick={() => viewport.current?.fit(filter.visible)} disabled={!filter.visible.size}>Fit visible nodes</button>
          <select aria-label="Milestone list" value={publishedSelection ?? ''} onChange={(event) => {
            if (event.target.value) selectNode(event.target.value, true);
            else closeInspector();
          }}>
            <option value="">Choose a milestone</option>
            {milestones.filter(({ id }) => filter.visible.has(id)).map(({ id, title }) => <option value={id} key={id}>{title}</option>)}
          </select>
          <span className="roadmap-count mono" role="status" title={matchSummary}>
            <span className="visually-hidden">{matchSummary}</span>
            <span aria-hidden="true">
              {filter.matches.size}/{milestones.length}{filter.contextualCount > 0 ? ` +${filter.contextualCount}` : ''}
            </span>
          </span>
        </div>

        <div className="roadmap-graph-frame">
          <RoadmapCanvas key={view} controls={viewport} view={view} layout={layouts[view]} nodes={nodes}
            matches={filter.matches} visible={filter.visible} selected={publishedSelection}
            connectionsMode={connectionsMode}
            highlighted={highlighted} onSelect={selectNode} />
          {!filter.matches.size && <div className="roadmap-empty" role="status">
            <strong>No matching milestones</strong><p>Change the category or status filters.</p>
          </div>}
        </div>
        <div className="roadmap-graph-footer row between">
          <div className="row roadmap-legend" aria-label="Status legend" role="group">
            {statuses.map((status) => <span className="roadmap-status" data-status={status} key={status}>{labelFor(status)}</span>)}
          </div>
          <small>{view === 'timeline' ? 'Scroll or drag across quarters · pinch to zoom' : 'Scroll or drag horizontally · pinch to zoom'}</small>
        </div>
      </div>

      {node ? <MilestoneInspector key={node.id} node={node} nodes={nodes} connections={connections} close={closeInspector}
        select={(id) => selectNode(id, true)} share={async () => {
          const href = writeLocation(node.id, view, 'replace');
          try { await navigator.clipboard.writeText(href); return true; }
          catch { return false; }
        }} /> : <aside className="roadmap-inspector roadmap-inspector-empty" aria-label="Milestone details">
        <h2>Milestone details</h2>
        {notice && <p className="muted" role="status">{notice}</p>}
        <p className="muted">Select a node or choose a milestone from the list.</p>
      </aside>}
    </div>
  </div>;
}
