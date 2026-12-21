// @ts-nocheck
// Server-side event flow helpers: building a flow instance from a template and applying
// PATCH actions (steps + milestones). Shared by /api/orders/[id]/event-flow and /api/orders/[id]/flow.
import { Types } from 'mongoose';
import { TIME_RE, insertMilestoneByTime, moveMilestone, sortMilestones } from '@/lib/flowMilestones';

const VALID_STATUSES = ['pending', 'in_progress', 'completed', 'skipped'];

// Copies a FlowTemplate into a fresh flow instance: new milestone ids, remapped step refs, all pending.
export function instanceFromTemplate(template) {
  if (!template) return { milestones: [], steps: [] };
  const idMap = {};
  const milestones = sortMilestones(template.milestones || [])
    .map((m, i) => {
      const _id = new Types.ObjectId();
      idMap[String(m._id)] = _id;
      return { _id, label: m.label, time: m.time || '', sortOrder: i };
    });
  const steps = (template.steps || [])
    .slice()
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
    .map((s, i) => ({
      label: s.label,
      description: s.description || '',
      sortOrder: i,
      status: 'pending',
      milestone: (s.milestone && idMap[String(s.milestone)]) || null,
    }));
  return { templateId: template._id, templateName: template.name, milestones, steps };
}

// Validates and normalises a milestones array coming from a client (template editor).
// Returns { milestones } or { error }.
export function sanitizeMilestones(input) {
  if (!Array.isArray(input)) return { error: 'Invalid milestones' };
  const out = [];
  for (const [i, m] of input.entries()) {
    const label = String(m?.label || '').trim();
    const time = String(m?.time || '').trim();
    if (!label) return { error: 'Milestone name is required' };
    if (time && !TIME_RE.test(time)) return { error: 'Invalid milestone time' };
    const item = { label, time, sortOrder: Number.isFinite(m?.sortOrder) ? m.sortOrder : i };
    if (m?._id && Types.ObjectId.isValid(m._id)) item._id = m._id;
    out.push(item);
  }
  return { milestones: out };
}

const fail = (error, status = 400) => ({ error, status });

// Applies one PATCH action to a mongoose flowInstance (mutates it). Caller saves.
// Returns { error, status } on failure, or { ok: true, step? } (step set for update_status).
export function applyFlowAction(flow, body, perms) {
  const { action } = body || {};
  if (!flow.steps) flow.steps = [];
  if (!flow.milestones) flow.milestones = [];
  const canManage = !!perms?.manage_flow_templates;

  const findStep = id => flow.steps.find(s => String(s._id) === String(id));
  const findMilestone = id => flow.milestones.find(m => String(m._id) === String(id));
  const resolveMilestone = id => {
    if (!id) return { value: null };
    const m = findMilestone(id);
    return m ? { value: m._id } : { error: 'Milestone not found' };
  };
  const nextSortOrder = arr => arr.reduce((max, x) => Math.max(max, x.sortOrder ?? 0), -1) + 1;
  // Writes the sortOrder of a reordered plain list back onto the mongoose milestones.
  const applyMilestoneOrder = ordered => {
    const map = Object.fromEntries(ordered.map(m => [String(m._id), m.sortOrder]));
    flow.milestones.forEach(m => { if (map[String(m._id)] !== undefined) m.sortOrder = map[String(m._id)]; });
  };
  const plainMilestones = () => flow.milestones.map(m => ({ _id: String(m._id), time: m.time, sortOrder: m.sortOrder }));

  switch (action) {
    case 'add_step': {
      if (!canManage) return fail('Forbidden', 403);
      const label = String(body.label || '').trim();
      if (!label) return fail('Label is required');
      const ms = resolveMilestone(body.milestoneId);
      if (ms.error) return fail(ms.error, 404);
      flow.steps.push({
        label,
        description: String(body.description || '').trim(),
        sortOrder: nextSortOrder(flow.steps),
        status: 'pending',
        milestone: ms.value,
      });
      return { ok: true };
    }
    case 'remove_step': {
      if (!canManage) return fail('Forbidden', 403);
      flow.steps = flow.steps.filter(s => String(s._id) !== String(body.stepId));
      return { ok: true };
    }
    case 'reorder': {
      if (!canManage) return fail('Forbidden', 403);
      const orderMap = Object.fromEntries((body.steps || []).map(s => [String(s._id), s.sortOrder]));
      flow.steps.forEach(s => {
        if (orderMap[String(s._id)] !== undefined) s.sortOrder = orderMap[String(s._id)];
      });
      flow.steps.sort((a, b) => a.sortOrder - b.sortOrder);
      return { ok: true };
    }
    case 'move_step': {
      if (!canManage) return fail('Forbidden', 403);
      const step = findStep(body.stepId);
      if (!step) return fail('Step not found', 404);
      const ms = resolveMilestone(body.milestoneId);
      if (ms.error) return fail(ms.error, 404);
      step.milestone = ms.value;
      step.sortOrder = nextSortOrder(flow.steps);
      return { ok: true };
    }
    case 'update_step': {
      if (!canManage) return fail('Forbidden', 403);
      const step = findStep(body.stepId);
      if (!step) return fail('Step not found', 404);
      if (body.label !== undefined) {
        const label = String(body.label || '').trim();
        if (!label) return fail('Step label is required');
        step.label = label;
      }
      if (body.description !== undefined) {
        step.description = String(body.description || '').trim();
      }
      return { ok: true };
    }
    case 'update_status': {
      if (!perms?.update_flow_status) return fail('Forbidden', 403);
      if (!VALID_STATUSES.includes(body.status)) return fail('Invalid status');
      const step = findStep(body.stepId);
      if (!step) return fail('Step not found', 404);
      step.status = body.status;
      return { ok: true, step };
    }
    case 'add_milestone': {
      if (!canManage) return fail('Forbidden', 403);
      const label = String(body.label || '').trim();
      const time = String(body.time || '').trim();
      if (!label) return fail('Milestone name is required');
      if (time && !TIME_RE.test(time)) return fail('Invalid milestone time');
      const _id = new Types.ObjectId();
      const ordered = insertMilestoneByTime(plainMilestones(), { _id: String(_id), time });
      flow.milestones.push({ _id, label, time, sortOrder: ordered.find(m => m._id === String(_id)).sortOrder });
      applyMilestoneOrder(ordered);
      return { ok: true };
    }
    case 'move_milestone': {
      if (!canManage) return fail('Forbidden', 403);
      if (!findMilestone(body.milestoneId)) return fail('Milestone not found', 404);
      const dir = Number(body.dir) < 0 ? -1 : 1;
      applyMilestoneOrder(moveMilestone(plainMilestones(), String(body.milestoneId), dir));
      return { ok: true };
    }
    case 'reorder_milestones': {
      if (!canManage) return fail('Forbidden', 403);
      const orderMap = Object.fromEntries((body.milestones || []).map(m => [String(m._id), m.sortOrder]));
      flow.milestones.forEach(m => {
        if (orderMap[String(m._id)] !== undefined) m.sortOrder = orderMap[String(m._id)];
      });
      flow.milestones.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      return { ok: true };
    }
    case 'update_milestone': {
      if (!canManage) return fail('Forbidden', 403);
      const m = findMilestone(body.milestoneId);
      if (!m) return fail('Milestone not found', 404);
      if (body.label !== undefined) {
        const label = String(body.label || '').trim();
        if (!label) return fail('Milestone name is required');
        m.label = label;
      }
      if (body.time !== undefined) {
        const time = String(body.time || '').trim();
        if (time && !TIME_RE.test(time)) return fail('Invalid milestone time');
        m.time = time;
      }
      return { ok: true };
    }
    case 'remove_milestone': {
      if (!canManage) return fail('Forbidden', 403);
      const id = String(body.milestoneId);
      if (!findMilestone(id)) return fail('Milestone not found', 404);
      flow.steps.forEach(s => { if (String(s.milestone) === id) s.milestone = null; });
      flow.milestones = flow.milestones.filter(m => String(m._id) !== id);
      return { ok: true };
    }
    case 'save_layout': {
      if (!canManage) return fail('Forbidden', 403);
      const isPos = p => p && Number.isFinite(p.x) && Number.isFinite(p.y);
      const msMap = Object.fromEntries((body.milestones || []).map(m => [String(m._id), m.position]));
      const stMap = Object.fromEntries((body.steps || []).map(s => [String(s._id), s.position]));
      flow.milestones.forEach(m => { const p = msMap[String(m._id)]; if (isPos(p)) m.position = { x: p.x, y: p.y }; });
      flow.steps.forEach(s => { const p = stMap[String(s._id)]; if (isPos(p)) s.position = { x: p.x, y: p.y }; });
      return { ok: true };
    }
    default:
      return fail('Unknown action');
  }
}
