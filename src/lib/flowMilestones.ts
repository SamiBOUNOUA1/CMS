// Client-safe helpers for event flow milestones (no mongoose imports here).
// A flow is a flat list of steps; each step may reference a milestone (e.g. Breakfast 08:00).
// Steps without a (valid) milestone belong to the "General" group.

export type StepStatus = 'pending' | 'in_progress' | 'completed' | 'skipped';

export interface XY { x: number; y: number; }

export interface FlowMilestone {
  _id: string;
  label: string;
  time?: string;
  sortOrder?: number;
  position?: XY;
}

export interface FlowStep {
  _id: string;
  label: string;
  description?: string;
  sortOrder?: number;
  status?: StepStatus;
  milestone?: string | null;
  position?: XY;
}

export interface FlowLike<S extends FlowStep = FlowStep> {
  milestones?: FlowMilestone[];
  steps?: S[];
}

export interface FlowGroup<S extends FlowStep = FlowStep> {
  milestone: FlowMilestone | null; // null = General
  steps: S[];
}

export type MilestoneState = 'done' | 'active' | 'upcoming';

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const isStepDone = (s?: StepStatus) => s === 'completed' || s === 'skipped';

const idOf = (v: unknown) => (v == null ? '' : String(v));

// Milestones follow their manual order (sortOrder); ties fall back to time.
export function sortMilestones<M extends FlowMilestone>(ms: M[] = []): M[] {
  return [...ms].sort((a, b) => {
    const d = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    if (d !== 0) return d;
    const ta = a.time || '99:99';
    const tb = b.time || '99:99';
    return ta < tb ? -1 : ta > tb ? 1 : 0;
  });
}

// Inserts a new milestone at its chronological position (before the first later-timed one;
// untimed ones go last) and renumbers sortOrder. The user can reorder manually afterwards.
export function insertMilestoneByTime<M extends Partial<FlowMilestone>>(list: M[], item: M): M[] {
  const sorted = sortMilestones(list as FlowMilestone[]) as unknown as M[];
  let at = sorted.length;
  if (item.time) {
    const i = sorted.findIndex(m => !m.time || m.time > item.time!);
    if (i >= 0) at = i;
  }
  sorted.splice(at, 0, item);
  return sorted.map((m, i) => ({ ...m, sortOrder: i }));
}

// Moves the milestone `id` by `dir` (-1 up, +1 down) and renumbers sortOrder.
export function moveMilestone<M extends Partial<FlowMilestone>>(list: M[], id: string, dir: number): M[] {
  const sorted = sortMilestones(list as FlowMilestone[]) as unknown as M[];
  const i = sorted.findIndex(m => String(m._id) === String(id));
  const j = i + dir;
  if (i < 0 || j < 0 || j >= sorted.length) return sorted;
  [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
  return sorted.map((m, k) => ({ ...m, sortOrder: k }));
}

// General group first (only when it has steps), then one group per milestone (even if empty).
export function groupFlow<S extends FlowStep>(flow: FlowLike<S> | null | undefined): FlowGroup<S>[] {
  const milestones = sortMilestones(flow?.milestones || []);
  const known = new Set(milestones.map(m => idOf(m._id)));
  const steps = [...(flow?.steps || [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

  const general = steps.filter(s => !s.milestone || !known.has(idOf(s.milestone)));
  const groups: FlowGroup<S>[] = [];
  if (general.length > 0) groups.push({ milestone: null, steps: general });
  for (const m of milestones) {
    groups.push({ milestone: m, steps: steps.filter(s => idOf(s.milestone) === idOf(m._id)) });
  }
  return groups;
}

// Index of the first group that still has unfinished steps (-1 when everything is done).
export function focusGroupIndex(groups: FlowGroup[]): number {
  return groups.findIndex(g => g.steps.some(s => !isStepDone(s.status)));
}

export function milestoneState(group: FlowGroup, index: number, focusIndex: number): MilestoneState {
  if (group.steps.length > 0 && group.steps.every(s => isStepDone(s.status))) return 'done';
  if (index === focusIndex) return 'active';
  return 'upcoming';
}

// The step to act on next within a group: the in-progress one, otherwise the first pending one.
export function nextStep<S extends FlowStep>(steps: S[]): S | null {
  return steps.find(s => s.status === 'in_progress') || steps.find(s => s.status === 'pending') || null;
}
