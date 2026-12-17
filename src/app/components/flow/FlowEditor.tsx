'use client';

// Admin flow editor: milestones (add / rename / re-time / remove), steps grouped under them
// (add, reorder within group, move between groups, remove) and one-tap status updates.
// Used by /orders/[id]/event-flow (Event flow) and /orders/[id]/flow (order-level flow).
import { useMemo, useState } from 'react';
import { useT } from '@/lib/LanguageContext';
import { useToast } from '@/app/components/Toast';
import { ConfirmDialog } from '@/app/components/Modal';
import {
  type FlowGroup, type FlowMilestone, type FlowStep, type StepStatus,
  groupFlow, focusGroupIndex, milestoneState, isStepDone,
} from '@/lib/flowMilestones';
import {
  StepNode, StepActions, MilestoneHeader, MilestoneForm, IconButton, EditIcon, TrashIcon, Spinner,
  STATUS_BADGE, btnPrimary, btnGhost, inputCls, groupKey,
} from './FlowParts';

export type EditableFlow = { templateName?: string; milestones?: FlowMilestone[]; steps: FlowStep[] };

export default function FlowEditor({ apiUrl, flow, onChange, canManage, canUpdate, emptyText }: {
  apiUrl: string;
  flow: EditableFlow | null;
  onChange: (flow: EditableFlow) => void;
  canManage: boolean;
  canUpdate: boolean;
  emptyText: string;
}) {
  const t = useT();
  const te = t.eventFlow;
  const tm = t.flowMilestones;
  const toast = useToast();

  const [savingId, setSavingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [openOverride, setOpenOverride] = useState<Record<string, boolean>>({});
  const [addStepFor, setAddStepFor] = useState<string | null>(null); // group key with the add-step form open
  const [newLabel, setNewLabel] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [showAddMilestone, setShowAddMilestone] = useState(false);
  const [editingMilestone, setEditingMilestone] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState<FlowMilestone | null>(null);

  const steps = flow?.steps || [];
  const milestones = flow?.milestones || [];
  const hasMilestones = milestones.length > 0;
  const groups = useMemo(() => groupFlow(flow), [flow]);
  const focusIdx = focusGroupIndex(groups);
  const states = groups.map((g, i) => milestoneState(g, i, focusIdx));
  const milestoneIndex = (mid: string) => groups.filter(g => g.milestone).findIndex(g => g.milestone!._id === mid);

  const completedCount = steps.filter(s => s.status === 'completed').length;
  const doneCount = steps.filter(s => isStepDone(s.status)).length;
  const progressPct = steps.length > 0 ? Math.round((doneCount / steps.length) * 100) : 0;

  async function patch(body: object, successMsg?: string) {
    setBusy(true);
    try {
      const res = await fetch(apiUrl, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      onChange(data.flowInstance);
      if (successMsg) toast(successMsg);
      return true;
    } catch (err: any) {
      toast(err?.message || te.notifications.saveFailed, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(stepId: string, status: StepStatus) {
    if (!flow || savingId) return;
    const previous = flow;
    onChange({ ...previous, steps: previous.steps.map(s => (s._id === stepId ? { ...s, status } : s)) });
    setSavingId(stepId);
    const ok = await patch({ action: 'update_status', stepId, status }, te.notifications.statusUpdated);
    if (!ok) onChange(previous);
    setSavingId(null);
  }

  // Swap a step with its neighbour inside its group, then renumber the whole flat list.
  function moveWithinGroup(group: FlowGroup, idx: number, dir: number) {
    const target = idx + dir;
    if (target < 0 || target >= group.steps.length) return;
    const a = group.steps[idx]._id;
    const b = group.steps[target]._id;
    const flat = groups.flatMap(g => g.steps.map(s => s._id));
    const ia = flat.indexOf(a);
    const ib = flat.indexOf(b);
    [flat[ia], flat[ib]] = [flat[ib], flat[ia]];
    patch({ action: 'reorder', steps: flat.map((_id, i) => ({ _id, sortOrder: i })) });
  }

  async function addStep(group: FlowGroup) {
    if (!newLabel.trim()) return;
    const ok = await patch(
      { action: 'add_step', label: newLabel.trim(), description: newDesc.trim(), milestoneId: group.milestone?._id || null },
      te.notifications.stepAdded,
    );
    if (ok) { setNewLabel(''); setNewDesc(''); setAddStepFor(null); }
  }

  function renderAddStep(group: FlowGroup) {
    if (!canManage) return null;
    const key = groupKey(group);
    if (addStepFor !== key) {
      return (
        <button
          onClick={() => { setAddStepFor(key); setNewLabel(''); setNewDesc(''); }}
          className="flex items-center gap-2 w-full justify-center min-h-[40px] px-4 bg-g-surface border border-dashed border-g-border rounded-xl cursor-pointer text-sm text-google-blue hover:bg-g-bg"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" /></svg>
          {te.addStep}
        </button>
      );
    }
    return (
      <div className="bg-g-surface border border-g-border rounded-xl p-4 flex flex-col gap-2.5">
        <input autoFocus value={newLabel} placeholder={te.stepLabelPlaceholder} onChange={e => setNewLabel(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && addStep(group)} className={`${inputCls} w-full`} />
        <input value={newDesc} placeholder={te.stepDescriptionPlaceholder} onChange={e => setNewDesc(e.target.value)}
          className={`${inputCls} w-full`} />
        <div className="flex gap-2">
          <button onClick={() => addStep(group)} disabled={busy || !newLabel.trim()} className={`${btnPrimary} bg-google-blue text-white hover:bg-google-blue-dark`}>
            {busy && <Spinner />}{te.addStep}
          </button>
          <button onClick={() => setAddStepFor(null)} className={btnGhost}>{te.cancel}</button>
        </div>
      </div>
    );
  }

  function renderSteps(group: FlowGroup) {
    if (group.steps.length === 0) {
      return <p className="text-sm text-g-text-2 text-center py-3 m-0">{tm.empty}</p>;
    }
    return (
      <ol className="list-none m-0 p-0">
        {group.steps.map((step, idx) => {
          const status = step.status || 'pending';
          const last = idx === group.steps.length - 1;
          return (
            <li key={step._id} className="relative flex gap-3.5 pb-3">
              {!last && <span aria-hidden className={`absolute start-[15px] top-9 bottom-0 w-0.5 ${status === 'completed' ? 'bg-google-green' : 'bg-g-border'}`} />}
              <div className="flex-shrink-0 pt-1"><StepNode status={status} index={idx} /></div>
              <div className={`flex-1 min-w-0 rounded-xl border border-g-border bg-g-surface p-3.5 ${isStepDone(status) ? 'opacity-80' : ''}`}>
                <div className="flex items-start justify-between gap-2 mb-1">
                  <span className={`text-[15px] font-medium ${status === 'skipped' ? 'line-through text-g-text-2' : 'text-g-text'}`}>{step.label}</span>
                  <span className={`text-[11px] py-0.5 px-2 rounded-xl font-medium whitespace-nowrap ${STATUS_BADGE[status]}`}>{te.status[status]}</span>
                </div>
                {step.description && <p className="text-[13px] text-g-text-2 m-0">{step.description}</p>}
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  {canUpdate ? <StepActions step={step} savingId={savingId} onSet={setStatus} te={te} /> : <span />}
                  {canManage && (
                    <div className="flex items-center gap-1.5">
                      {hasMilestones && (
                        <select
                          aria-label={tm.moveToMilestone}
                          title={tm.moveToMilestone}
                          value={step.milestone && milestones.some(m => m._id === step.milestone) ? String(step.milestone) : ''}
                          disabled={busy}
                          onChange={e => patch({ action: 'move_step', stepId: step._id, milestoneId: e.target.value || null }, tm.moved)}
                          className="h-9 px-2 border border-g-border rounded-lg text-[13px] bg-g-surface text-g-text-2 cursor-pointer outline-none max-w-[150px]"
                        >
                          <option value="">{tm.general}</option>
                          {groups.filter(g => g.milestone).map(g => (
                            <option key={g.milestone!._id} value={g.milestone!._id}>
                              {g.milestone!.time ? `${g.milestone!.time} · ` : ''}{g.milestone!.label}
                            </option>
                          ))}
                        </select>
                      )}
                      <IconButton title={te.moveUp} onClick={() => moveWithinGroup(group, idx, -1)} disabled={busy || idx === 0}>↑</IconButton>
                      <IconButton title={te.moveDown} onClick={() => moveWithinGroup(group, idx, 1)} disabled={busy || last}>↓</IconButton>
                      <IconButton title={te.deleteStep} danger disabled={busy}
                        onClick={() => patch({ action: 'remove_step', stepId: step._id }, te.notifications.stepDeleted)}>
                        <TrashIcon />
                      </IconButton>
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    );
  }

  const isEmpty = steps.length === 0 && !hasMilestones;

  return (
    <>
      {isEmpty && (
        <div className="bg-g-surface border border-g-border rounded-xl p-8 text-center mb-4">
          <p className="text-sm text-g-text-2 m-0">{emptyText}</p>
        </div>
      )}

      {steps.length > 0 && (
        <div className="bg-g-surface border border-g-border rounded-xl p-4 mb-5">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm font-medium text-g-text">{te.progress(completedCount, steps.length)}</span>
            <span className="text-[13px] text-g-text-2">{progressPct}%</span>
          </div>
          <div className="h-2 bg-g-bg rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all duration-300 ${progressPct === 100 ? 'bg-google-green' : 'bg-google-blue'}`} style={{ width: `${progressPct}%` }} />
          </div>
          {flow?.templateName && <p className="text-xs text-g-text-3 mt-2 mb-0">{te.template}: {flow.templateName}</p>}
        </div>
      )}

      {/* No milestones: one flat list, exactly like before */}
      {!hasMilestones && !isEmpty && (
        <div className="mb-3">{renderSteps(groups[0] || { milestone: null, steps: [] })}</div>
      )}
      {!hasMilestones && <div className="mb-5">{renderAddStep({ milestone: null, steps: [] })}</div>}

      {hasMilestones && (
        <div className="flex flex-col gap-3 mb-5">
          {groups.map((g, i) => {
            const key = groupKey(g);
            const open = openOverride[key] ?? true;
            const m = g.milestone;
            if (m && editingMilestone === m._id) {
              return (
                <div key={key} className="bg-g-surface border border-google-blue rounded-xl p-3">
                  <MilestoneForm
                    initial={m}
                    submitLabel={tm.save}
                    busy={busy}
                    tm={tm}
                    onCancel={() => setEditingMilestone(null)}
                    onSubmit={async (label, time) => {
                      if (await patch({ action: 'update_milestone', milestoneId: m._id, label, time }, tm.updated)) setEditingMilestone(null);
                    }}
                  />
                </div>
              );
            }
            return (
              <section key={key}>
                <MilestoneHeader
                  group={g}
                  state={states[i]}
                  open={open}
                  onToggle={() => setOpenOverride(o => ({ ...o, [key]: !open }))}
                  tm={tm}
                  actions={canManage && m ? (
                    <>
                      <IconButton title={te.moveUp} disabled={busy || milestoneIndex(m._id) === 0}
                        onClick={() => patch({ action: 'move_milestone', milestoneId: m._id, dir: -1 })}>↑</IconButton>
                      <IconButton title={te.moveDown} disabled={busy || milestoneIndex(m._id) === milestones.length - 1}
                        onClick={() => patch({ action: 'move_milestone', milestoneId: m._id, dir: 1 })}>↓</IconButton>
                      <IconButton title={tm.edit} onClick={() => setEditingMilestone(m._id)} disabled={busy}><EditIcon /></IconButton>
                      <IconButton title={tm.remove} danger onClick={() => setConfirmRemove(m)} disabled={busy}><TrashIcon /></IconButton>
                    </>
                  ) : undefined}
                />
                {open && (
                  <div className="pt-3 ps-1 sm:ps-2 flex flex-col gap-1">
                    {renderSteps(g)}
                    {renderAddStep(g)}
                  </div>
                )}
              </section>
            );
          })}
          {/* Steps can always be added outside a milestone */}
          {!groups.some(g => !g.milestone) && canManage && (
            <div className="opacity-90">{renderAddStep({ milestone: null, steps: [] })}</div>
          )}
        </div>
      )}

      {canManage && (
        <div className="bg-g-surface border border-g-border rounded-xl p-4">
          {showAddMilestone ? (
            <MilestoneForm
              submitLabel={tm.addMilestone}
              busy={busy}
              tm={tm}
              onCancel={() => setShowAddMilestone(false)}
              onSubmit={async (label, time) => {
                if (await patch({ action: 'add_milestone', label, time }, tm.added)) setShowAddMilestone(false);
              }}
            />
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[13px] text-g-text-2 m-0 flex-1 min-w-[200px]">{tm.hint}</p>
              <button onClick={() => setShowAddMilestone(true)} className={`${btnPrimary} border border-solid border-google-blue bg-g-surface text-google-blue hover:bg-google-blue-light`}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" /></svg>
                {tm.addMilestone}
              </button>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={!!confirmRemove}
        title={tm.removeConfirmTitle}
        body={confirmRemove ? tm.removeConfirm(confirmRemove.label) : ''}
        confirmLabel={tm.remove}
        cancelLabel={tm.cancel}
        busy={busy}
        onCancel={() => setConfirmRemove(null)}
        onConfirm={async () => {
          if (!confirmRemove) return;
          if (await patch({ action: 'remove_milestone', milestoneId: confirmRemove._id }, tm.removed)) setConfirmRemove(null);
        }}
      />
    </>
  );
}
