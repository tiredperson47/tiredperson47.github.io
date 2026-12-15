import type { Milestone, Relationship } from '../../data/roadmap';

export type View = 'tree' | 'timeline';
export type TimelineConnections = 'none' | 'path' | 'all';
export type Box = { x: number; y: number; width: number; height: number };
export type TimelineDock = { id: string; x: number; y: number; kind: string; label: string };

export type Evidence = { href: string; title: string; description: string };
export type MilestoneCard = Pick<Milestone, 'id' | 'legacyId' | 'title' | 'type' | 'status' |
  'categories' | 'timeline' | 'skills' | 'links' | 'draft'> & {
  html: string;
  detailsHref?: string;
  evidence: Evidence[];
};

export type Point = {
  id: string;
  x: number;
  y: number;
  label: { lines: string[]; width: number; height: number };
  duration: { x: number; end: number; y: number; kind: string } | null;
  box: Box;
};

export type Layout = {
  bounds: Box;
  points: Point[];
  edges: (Omit<Relationship, 'timelineAnchors'> & {
    d: string; fallback: boolean; crossesUndated: boolean; crossesRibbon: boolean; docks: TimelineDock[];
  })[];
  timeline?: { first: number; count: number; datedWidth: number; undated: number };
};

export type ViewportActions = {
  zoom: (factor: number) => void;
  reset: () => void;
  fit: (ids: Set<string>) => void;
  focus: (id: string) => void;
};
