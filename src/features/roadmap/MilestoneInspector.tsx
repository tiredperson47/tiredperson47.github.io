import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowUpRight, Link2, X } from 'lucide-react';
import { labelFor } from '../../lib/labels.mjs';
import { chronology } from './model.mjs';
import { milestoneIcon } from './icons';
import type { Relationship } from '../../data/roadmap';
import type { Evidence, MilestoneCard } from './types';

const tabs = ['Overview', 'Research', 'Connections'] as const;
const detailsCache = new Map<string, Promise<{ html: string }>>();

function loadDetails(url: string) {
  const cached = detailsCache.get(url);
  if (cached) return cached;
  const request = fetch(url).then((response) => {
    if (!response.ok) throw new Error('Details could not be loaded.');
    return response.json() as Promise<{ html: string }>;
  }).catch((error) => {
    detailsCache.delete(url);
    throw error;
  });
  detailsCache.set(url, request);
  return request;
}

function DetailedMarkdown({ href }: { href: string }) {
  const [open, setOpen] = useState(false);
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<{ html: string } | { error: string }>();
  useEffect(() => {
    if (!open) return;
    let active = true;
    loadDetails(href).then((data) => { if (active) setResult(data); })
      .catch(() => { if (active) setResult({ error: 'Details could not be loaded.' }); });
    return () => { active = false; };
  }, [href, open, attempt]);
  return <details className="roadmap-detail-document" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>Read full details</summary>
    {open && (!result ? <p role="status">Loading details…</p> : 'html' in result
      ? <div className="article roadmap-markdown" dangerouslySetInnerHTML={{ __html: result.html }} />
      : <div role="status"><p>{result.error}</p><button type="button" onClick={() => {
        setResult(undefined);
        retry((value) => value + 1);
      }}>Retry</button></div>)}
  </details>;
}

function EvidenceLinks({ links, expanded }: { links: Evidence[]; expanded: boolean }) {
  if (!links.length) return null;
  return <ul className="roadmap-evidence">
    {links.map(({ title, href, description }) => <li key={href}>
      <a className="accent" href={href}>{title} <ArrowUpRight size={13} aria-hidden="true" /></a>
      <small>Blog</small>
      {expanded && description && <p className="muted">{description}</p>}
    </li>)}
  </ul>;
}

function connectionTitle(edge: Relationship, id: string) {
  const incoming = edge.target === id;
  if (edge.type === 'related') return 'Related experience';
  if (edge.type === 'prerequisite') return incoming ? 'Prerequisite' : 'Requires this milestone';
  if (edge.type === 'planned-progression') return incoming ? 'Earlier planned step' : 'Planned next step';
  return incoming ? 'Earlier progression' : 'Subsequent milestone';
}

type Props = {
  node: MilestoneCard;
  nodes: Map<string, MilestoneCard>;
  connections: Relationship[];
  close: () => void;
  select: (id: string) => void;
  share: () => Promise<boolean>;
};

export default function MilestoneInspector({ node, nodes, connections, close, select, share }: Props) {
  const [active, setActive] = useState(0);
  const [shareResult, setShareResult] = useState('');
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const Icon = milestoneIcon(node.type);

  function tabKeys(event: KeyboardEvent<HTMLDivElement>) {
    const choices: Record<string, number> = {
      ArrowLeft: (active + tabs.length - 1) % tabs.length,
      ArrowRight: (active + 1) % tabs.length, Home: 0, End: tabs.length - 1,
    };
    if (!Object.hasOwn(choices, event.key)) return;
    event.preventDefault();
    const next = choices[event.key];
    setActive(next);
    buttons.current[next]?.focus();
  }

  return <aside className="roadmap-inspector" aria-label="Milestone details">
    <div className="roadmap-inspector-header">
      <div className="row between">
        <div className="row roadmap-inspector-type">
          <Icon size={17} aria-hidden="true" />
          <span>{labelFor(node.type)}</span>
          {node.draft && <span>Draft</span>}
        </div>
        <div className="row roadmap-inspector-actions">
          <button type="button" className="icon-button" aria-label="Copy milestone link" title="Copy milestone link"
            onClick={async () => setShareResult(await share() ? 'Link copied.' : 'Copy the milestone URL from your address bar.')}>
            <Link2 size={16} />
          </button>
          <button type="button" className="icon-button" aria-label="Close milestone details" onClick={close}><X size={17} /></button>
        </div>
      </div>
      <h2>{node.title}</h2>
      <div className="row roadmap-inspector-meta">
        <span className="roadmap-status" data-status={node.status}>{labelFor(node.status ?? 'unspecified')}</span>
        <span className="mono">{chronology(node.timeline)}</span>
      </div>
      {!!node.categories.length && <ul className="row tags roadmap-tags">
        {node.categories.map((category) => <li className="tag" key={category}>{labelFor(category)}</li>)}
      </ul>}
      {shareResult && <p className="roadmap-feedback" role="status">{shareResult}</p>}
    </div>

    <div className="roadmap-tabs" role="tablist" aria-label="Milestone information" onKeyDown={tabKeys}>
      {tabs.map((tab, index) => <button key={tab} ref={(element) => { buttons.current[index] = element; }}
        type="button" role="tab" id={'milestone-tab-' + index} aria-controls={'milestone-panel-' + index}
        aria-selected={active === index} tabIndex={active === index ? 0 : -1} onClick={() => setActive(index)}>{tab}</button>)}
    </div>
    <div className="roadmap-inspector-scroll">
      <div id="milestone-panel-0" role="tabpanel" aria-labelledby="milestone-tab-0" tabIndex={0} hidden={active !== 0}>
        {node.timeline?.note && <p className="roadmap-timeline-note">{node.timeline.note}</p>}
        {node.html && <div className="article roadmap-markdown" dangerouslySetInnerHTML={{ __html: node.html }} />}
        {!!node.skills.length && <section className="roadmap-info-section">
          <h3>Skills and outcomes</h3>
          <ul className="row tags roadmap-tags">{node.skills.map((skill) => <li className="tag" key={skill}>{skill}</li>)}</ul>
        </section>}
        {!!node.evidence.length && <section className="roadmap-info-section">
          <h3>Related work</h3><EvidenceLinks links={node.evidence.slice(0, 3)} expanded={false} />
        </section>}
        {node.detailsHref && active === 0 && <DetailedMarkdown href={node.detailsHref} />}
      </div>
      <div id="milestone-panel-1" role="tabpanel" aria-labelledby="milestone-tab-1" tabIndex={0} hidden={active !== 1}>
        <EvidenceLinks links={node.evidence} expanded />
        {node.links.length > 0 && <section className="roadmap-info-section">
          <h3>External resources</h3>
          <ul className="roadmap-evidence">{node.links.map(({ href, label }) =>
            <li key={href}><a href={href} className="accent">{label} <ArrowUpRight size={13} aria-hidden="true" /></a></li>)}</ul>
        </section>}
        {!node.evidence.length && !node.links.length && <p className="muted">No supporting links have been added.</p>}
      </div>
      <div id="milestone-panel-2" role="tabpanel" aria-labelledby="milestone-tab-2" tabIndex={0} hidden={active !== 2}>
        {connections.length ? <ul className="roadmap-connections">
          {connections.map((edge) => {
            const other = nodes.get(edge.source === node.id ? edge.target : edge.source)!;
            return <li key={edge.source + ':' + edge.target + ':' + edge.type}>
              <button type="button" onClick={() => select(other.id)}>
                <small>{connectionTitle(edge, node.id)}</small><span>{other.title}</span>
              </button>
            </li>;
          })}
        </ul> : <p className="muted">This milestone has no direct connections.</p>}
      </div>
    </div>
  </aside>;
}
