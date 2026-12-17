'use client';

import { useState, useEffect } from 'react';
import { useT } from '@/lib/LanguageContext';
import { groupFlow, sortMilestones, insertMilestoneByTime, moveMilestone, type FlowGroup } from '@/lib/flowMilestones';
import { MilestoneForm, groupTitle } from '@/app/components/flow/FlowParts';

interface Step {
  _id: string;
  label: string;
  description?: string;
  sortOrder: number;
  milestone?: string | null;
}

interface Milestone {
  _id: string;
  label: string;
  time?: string;
  sortOrder?: number;
}

interface FlowTemplate {
  _id: string;
  name: string;
  eventTypeKey: string;
  isActive: boolean;
  milestones?: Milestone[];
  steps?: Step[];
}

interface EventTypeConfig {
  _id: string;
  key: string;
  label: string;
}

interface StepForm {
  newLabel?: string;
  newDesc?: string;
  newMilestone?: string;
}

interface StepEdit {
  label: string;
  description: string;
}

interface Notification {
  msg: string;
  type: 'success' | 'error';
}

export default function FlowTemplatesSettingsPage() {
  const t = useT();
  const tf = t.flowTemplateSettings;
  const tm = t.flowMilestones;

  const [templates, setTemplates] = useState<FlowTemplate[]>([]);
  const [eventTypes, setEventTypes] = useState<EventTypeConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [notification, setNotification] = useState<Notification | null>(null);

  const [newName, setNewName] = useState('');
  const [newEventTypeKey, setNewEventTypeKey] = useState('');
  const [adding, setAdding] = useState(false);

  const [expanded, setExpanded] = useState<string | null>(null);
  const [stepForms, setStepForms] = useState<Record<string, StepForm>>({});
  const [stepEdits, setStepEdits] = useState<Record<string, StepEdit>>({});
  const [addingMilestoneFor, setAddingMilestoneFor] = useState<string | null>(null);
  const [editingMilestone, setEditingMilestone] = useState<string | null>(null);

  useEffect(() => {
    load();
    fetch('/api/event-type-configs')
      .then(r => r.ok ? r.json() : { configs: [] })
      .then(d => setEventTypes(d.configs || []));
  }, []);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/settings/flow-templates');
      const data = await res.json();
      setTemplates(data.templates || []);
    } catch {
      showNotification(tf.notifications.loadFailed, 'error');
    } finally {
      setLoading(false);
    }
  }

  function showNotification(msg: string, type: 'success' | 'error' = 'success') {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 3500);
  }

  async function handleAdd() {
    if (!newName.trim() || !newEventTypeKey) return;
    setAdding(true);
    try {
      const res = await fetch('/api/settings/flow-templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName.trim(), eventTypeKey: newEventTypeKey })
      });
      if (!res.ok) throw new Error((await res.json()).error);
      setNewName('');
      setNewEventTypeKey('');
      showNotification(tf.notifications.added);
      await load();
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : tf.notifications.saveFailed, 'error');
    } finally {
      setAdding(false);
    }
  }

  async function handleToggleActive(tmpl: FlowTemplate) {
    try {
      await fetch(`/api/settings/flow-templates/${tmpl._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !tmpl.isActive })
      });
      setTemplates(ts => ts.map(t => t._id === tmpl._id ? { ...t, isActive: !t.isActive } : t));
    } catch {
      showNotification(tf.notifications.saveFailed, 'error');
    }
  }

  async function handleDelete(tmpl: FlowTemplate) {
    if (!confirm(tf.deleteConfirm(tmpl.name))) return;
    try {
      const res = await fetch(`/api/settings/flow-templates/${tmpl._id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error((await res.json()).error);
      showNotification(tf.notifications.deleted);
      await load();
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : tf.notifications.saveFailed, 'error');
    }
  }

  async function patchSteps(templateId: string, steps: Partial<Step>[]) {
    const res = await fetch(`/api/settings/flow-templates/${templateId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ steps })
    });
    if (!res.ok) throw new Error((await res.json()).error);
    return res.json();
  }

  async function handleAddStep(tmpl: FlowTemplate) {
    const form = stepForms[tmpl._id] || {};
    if (!form.newLabel?.trim()) return;
    try {
      const maxOrder = (tmpl.steps || []).reduce((m, s) => Math.max(m, s.sortOrder), -1);
      const newSteps = [
        ...(tmpl.steps || []),
        { label: form.newLabel.trim(), description: (form.newDesc || '').trim(), sortOrder: maxOrder + 1, milestone: form.newMilestone || null },
      ];
      await patchSteps(tmpl._id, newSteps);
      setStepForms(f => ({ ...f, [tmpl._id]: { newLabel: '', newDesc: '', newMilestone: form.newMilestone } }));
      showNotification(tf.notifications.stepAdded);
      await load();
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : tf.notifications.saveFailed, 'error');
    }
  }

  async function handleDeleteStep(tmpl: FlowTemplate, stepId: string) {
    try {
      const newSteps = (tmpl.steps || []).filter(s => s._id !== stepId);
      await patchSteps(tmpl._id, newSteps);
      showNotification(tf.notifications.stepDeleted);
      await load();
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : tf.notifications.saveFailed, 'error');
    }
  }

  // Swap a step with its neighbour inside its milestone group, then renumber the whole list.
  async function handleMoveStep(tmpl: FlowTemplate, group: FlowGroup<Step>, idx: number, dir: number) {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= group.steps.length) return;
    const flat = groupFlow<Step>(tmpl).flatMap(g => g.steps);
    const ia = flat.findIndex(s => s._id === group.steps[idx]._id);
    const ib = flat.findIndex(s => s._id === group.steps[targetIdx]._id);
    [flat[ia], flat[ib]] = [flat[ib], flat[ia]];
    const reordered = flat.map((s, i) => ({ ...s, sortOrder: i }));
    try {
      await patchSteps(tmpl._id, reordered);
      await load();
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : tf.notifications.saveFailed, 'error');
    }
  }

  async function handleMoveToMilestone(tmpl: FlowTemplate, step: Step, milestoneId: string) {
    try {
      const maxOrder = (tmpl.steps || []).reduce((m, s) => Math.max(m, s.sortOrder), -1);
      const newSteps = (tmpl.steps || []).map(s =>
        s._id === step._id ? { ...s, milestone: milestoneId || null, sortOrder: maxOrder + 1 } : s
      );
      await patchSteps(tmpl._id, newSteps);
      showNotification(tm.moved);
      await load();
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : tf.notifications.saveFailed, 'error');
    }
  }

  async function patchMilestones(tmpl: FlowTemplate, milestones: Partial<Milestone>[], msg: string) {
    try {
      const res = await fetch(`/api/settings/flow-templates/${tmpl._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ milestones }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      showNotification(msg);
      await load();
      return true;
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : tf.notifications.saveFailed, 'error');
      return false;
    }
  }

  async function handleAddMilestone(tmpl: FlowTemplate, label: string, time: string) {
    const list = insertMilestoneByTime<Partial<Milestone>>(tmpl.milestones || [], { label, time });
    if (await patchMilestones(tmpl, list, tm.added)) setAddingMilestoneFor(null);
  }

  async function handleMoveMilestone(tmpl: FlowTemplate, id: string, dir: number) {
    await patchMilestones(tmpl, moveMilestone(tmpl.milestones || [], id, dir), tm.updated);
  }

  async function handleUpdateMilestone(tmpl: FlowTemplate, id: string, label: string, time: string) {
    const list = (tmpl.milestones || []).map(m => (m._id === id ? { ...m, label, time } : m));
    if (await patchMilestones(tmpl, list, tm.updated)) setEditingMilestone(null);
  }

  async function handleDeleteMilestone(tmpl: FlowTemplate, m: Milestone) {
    if (!confirm(tm.removeConfirm(m.label))) return;
    await patchMilestones(tmpl, (tmpl.milestones || []).filter(x => x._id !== m._id), tm.removed);
  }

  function startEditStep(step: Step) {
    setStepEdits(e => ({ ...e, [step._id]: { label: step.label, description: step.description || '' } }));
  }

  async function saveEditStep(tmpl: FlowTemplate, step: Step) {
    const edit = stepEdits[step._id];
    if (!edit?.label?.trim()) return;
    try {
      const newSteps = (tmpl.steps || []).map(s =>
        s._id === step._id ? { ...s, label: edit.label.trim(), description: (edit.description || '').trim() } : s
      );
      await patchSteps(tmpl._id, newSteps);
      setStepEdits(e => { const n = { ...e }; delete n[step._id]; return n; });
      showNotification(tf.notifications.updated);
      await load();
    } catch (err: unknown) {
      showNotification(err instanceof Error ? err.message : tf.notifications.saveFailed, 'error');
    }
  }

  function cancelEditStep(stepId: string) {
    setStepEdits(e => { const n = { ...e }; delete n[stepId]; return n; });
  }

  return (
    <div className="max-w-[860px]">
      {/* Header */}
      <div className="mb-7">
        <h2 className="text-[22px] font-medium text-g-text m-0 mb-1.5">
          {tf.title}
        </h2>
        <p className="text-sm text-g-text-2 m-0">
          {tf.subtitle}
        </p>
      </div>

      {/* Add template */}
      <div className="bg-g-surface border border-g-border rounded-2xl shadow-google-1 p-5 mb-6">
        <p className="text-[12px] font-medium uppercase tracking-[0.04em] text-g-text-2 mb-3.5">{tf.addNew}</p>
        <div className="grid gap-3 items-end" style={{ gridTemplateColumns: '1fr 1fr auto' }}>
          <div>
            <label className={lblCls}>{tf.eventType}</label>
            <select
              value={newEventTypeKey}
              onChange={e => setNewEventTypeKey(e.target.value)}
              className={inpCls}
              style={{ color: newEventTypeKey ? 'var(--google-text-primary)' : 'var(--google-text-tertiary)' }}
            >
              <option value="">{tf.selectEventType}</option>
              {eventTypes.map(et => (
                <option key={et._id} value={et.key}>{et.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={lblCls}>{tf.templateName}</label>
            <input
              type="text"
              placeholder={tf.templateNamePlaceholder}
              value={newName}
              onChange={e => setNewName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleAdd()}
              className={inpCls}
            />
          </div>
          <button
            onClick={handleAdd}
            disabled={adding || !newName.trim() || !newEventTypeKey}
            className="py-[9px] px-5 bg-google-blue text-white border-none rounded-lg text-sm font-medium cursor-pointer whitespace-nowrap"
            style={{ opacity: (adding || !newName.trim() || !newEventTypeKey) ? 0.6 : 1 }}
          >
            {adding ? tf.adding : tf.add}
          </button>
        </div>
        <p className="text-xs text-g-text-3 mt-2.5 mb-0">
          {tf.hint}
        </p>
      </div>

      {/* Template list */}
      <div className="bg-g-surface border border-g-border rounded-2xl shadow-google-1 overflow-hidden">
        {loading ? (
          <div className="p-6 text-center text-g-text-3 text-sm">{tf.loading}</div>
        ) : templates.length === 0 ? (
          <div className="p-6 text-center text-g-text-3 text-sm">{tf.noTemplates}</div>
        ) : (
          templates.map((tmpl, tmplIdx) => {
            const isOpen = expanded === tmpl._id;
            const form = stepForms[tmpl._id] || {};
            const etLabel = eventTypes.find(et => et.key === tmpl.eventTypeKey)?.label || tmpl.eventTypeKey;
            const steps = tmpl.steps || [];
            const milestones = sortMilestones(tmpl.milestones || []);
            const groups = groupFlow<Step>(tmpl);

            return (
              <div key={tmpl._id} style={{ borderBottom: tmplIdx < templates.length - 1 ? '1px solid var(--google-border)' : 'none' }}>
                {/* Template header row */}
                <div className="flex items-center gap-3" style={{ padding: '14px 20px' }}>
                  <button
                    onClick={() => setExpanded(isOpen ? null : tmpl._id)}
                    className="bg-transparent border-none cursor-pointer p-1 text-g-text-2 flex flex-shrink-0"
                    title={isOpen ? 'Collapse' : 'Expand'}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"
                      style={{ transform: isOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s' }}>
                      <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" />
                    </svg>
                  </button>
                  <div className="flex-1 min-w-0">
                    <span className="text-[15px] font-medium text-g-text">
                      {tmpl.name}
                    </span>
                    <span className="ms-2.5 text-[11px] py-[2px] px-2 rounded-xl bg-google-blue-light text-google-blue font-medium">
                      {etLabel}
                    </span>
                    <span className="ms-2 text-xs text-g-text-3">
                      {milestones.length > 0 && <>{tm.count(milestones.length)} · </>}
                      {steps.length} {tf.stepsTitle.toLowerCase()}
                    </span>
                  </div>
                  <div className="flex gap-2 items-center flex-shrink-0">
                    <button
                      onClick={() => handleToggleActive(tmpl)}
                      className="py-[7px] px-3.5 border rounded-md cursor-pointer text-xs"
                      style={{
                                                background: 'none',
                        color: tmpl.isActive ? 'var(--google-green)' : 'var(--google-text-tertiary)',
                        borderColor: tmpl.isActive ? 'var(--google-green)' : 'var(--google-border)',
                        backgroundColor: tmpl.isActive ? 'var(--google-green-light)' : 'transparent'
                      }}
                    >
                      {tmpl.isActive ? tf.active : tf.inactive}
                    </button>
                    <button onClick={() => handleDelete(tmpl)}
                      className="py-[7px] px-3.5 bg-transparent text-google-red border border-g-border rounded-lg cursor-pointer text-[13px]"
                     >
                      {tf.delete}
                    </button>
                  </div>
                </div>

                {/* Expanded panel: milestones + steps grouped by milestone */}
                {isOpen && (
                  <div className="border-t border-g-border bg-g-bg" style={{ padding: '16px 20px 20px' }}>
                    {/* Milestones */}
                    <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-g-text-2 mb-1.5">{tm.milestones}</p>
                    <p className="text-xs text-g-text-3 mt-0 mb-3">{tm.hint}</p>
                    <div className="flex flex-col gap-2 mb-5">
                      {milestones.map((m, mIdx) => (
                        editingMilestone === m._id ? (
                          <div key={m._id} className="bg-g-surface border border-google-blue rounded-lg p-3">
                            <MilestoneForm initial={m} submitLabel={tm.save} tm={tm}
                              onCancel={() => setEditingMilestone(null)}
                              onSubmit={(label, time) => handleUpdateMilestone(tmpl, m._id, label, time)} />
                          </div>
                        ) : (
                          <div key={m._id} className="bg-g-surface border border-g-border rounded-lg flex items-center gap-3" style={{ padding: '8px 14px' }}>
                            <span className="text-[13px] font-semibold tabular-nums py-0.5 px-2 rounded-md bg-google-blue-light text-google-blue min-w-[52px] text-center">
                              {m.time || '--:--'}
                            </span>
                            <span className="flex-1 min-w-0 text-sm font-medium text-g-text truncate">{m.label}</span>
                            <span className="text-xs text-g-text-3">
                              {steps.filter(s => s.milestone === m._id).length} {tf.stepsTitle.toLowerCase()}
                            </span>
                            <button onClick={() => handleMoveMilestone(tmpl, m._id, -1)} disabled={mIdx === 0}
                              className="py-1 px-2 bg-transparent border border-g-border rounded-md cursor-pointer text-g-text-2 text-xs"
                              style={{ opacity: mIdx === 0 ? 0.4 : 1 }} title={tf.moveUp}>↑</button>
                            <button onClick={() => handleMoveMilestone(tmpl, m._id, 1)} disabled={mIdx === milestones.length - 1}
                              className="py-1 px-2 bg-transparent border border-g-border rounded-md cursor-pointer text-g-text-2 text-xs"
                              style={{ opacity: mIdx === milestones.length - 1 ? 0.4 : 1 }} title={tf.moveDown}>↓</button>
                            <button onClick={() => setEditingMilestone(m._id)}
                              className="py-1 px-2 bg-transparent border border-g-border rounded-md cursor-pointer text-g-text-2 text-xs">{tm.edit}</button>
                            <button onClick={() => handleDeleteMilestone(tmpl, m)}
                              className="py-1 px-2 bg-transparent border border-g-border rounded-md cursor-pointer text-google-red text-xs">{tm.remove}</button>
                          </div>
                        )
                      ))}
                      {addingMilestoneFor === tmpl._id ? (
                        <div className="bg-g-surface border border-dashed border-g-border rounded-lg p-3">
                          <MilestoneForm submitLabel={tm.addMilestone} tm={tm}
                            onCancel={() => setAddingMilestoneFor(null)}
                            onSubmit={(label, time) => handleAddMilestone(tmpl, label, time)} />
                        </div>
                      ) : (
                        <button onClick={() => setAddingMilestoneFor(tmpl._id)}
                          className="self-start py-[7px] px-3.5 bg-g-surface text-google-blue border border-g-border rounded-lg cursor-pointer text-[13px] font-medium">
                          + {tm.addMilestone}
                        </button>
                      )}
                    </div>

                    {/* Steps */}
                    <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-g-text-2 mb-3">{tf.stepsTitle}</p>

                    {steps.length === 0 && milestones.length === 0 ? (
                      <p className="text-[13px] text-g-text-3 mb-4">{tf.noSteps}</p>
                    ) : (
                      <div className="flex flex-col gap-4 mb-4">
                        {groups.map(group => (
                          <div key={group.milestone?._id || 'general'}>
                            {milestones.length > 0 && (
                              <div className="flex items-center gap-2 mb-2">
                                {group.milestone?.time && (
                                  <span className="text-xs font-semibold tabular-nums text-google-blue">{group.milestone.time}</span>
                                )}
                                <span className="text-[13px] font-semibold text-g-text">{groupTitle(group, tm)}</span>
                                <span className="flex-1 h-px bg-g-border" />
                              </div>
                            )}
                            {group.steps.length === 0 ? (
                              <p className="text-xs text-g-text-3 m-0 ps-1">{tm.empty}</p>
                            ) : (
                              <div className="flex flex-col gap-2">
                                {group.steps.map((step, idx) => {
                                  const editing = stepEdits[step._id];
                                  return (
                                    <div key={step._id}
                                      className="bg-g-surface border border-g-border rounded-lg flex flex-wrap gap-2.5 items-start"
                                      style={{ padding: '10px 14px' }}
                                    >
                                      <span className="min-w-[24px] h-6 rounded-full bg-g-bg flex items-center justify-center text-[11px] font-semibold text-g-text-2 flex-shrink-0">
                                        {idx + 1}
                                      </span>
                                      <div className="flex-1 min-w-[160px]">
                                        {editing ? (
                                          <div className="flex flex-col gap-2">
                                            <input
                                              value={editing.label}
                                              onChange={e => setStepEdits(ed => ({ ...ed, [step._id]: { ...ed[step._id], label: e.target.value } }))}
                                              className={`${inpCls} text-[13px]`}
                                            />
                                            <input
                                              value={editing.description}
                                              placeholder={tf.stepDescriptionPlaceholder}
                                              onChange={e => setStepEdits(ed => ({ ...ed, [step._id]: { ...ed[step._id], description: e.target.value } }))}
                                              className={`${inpCls} text-[13px]`}
                                            />
                                            <div className="flex gap-2">
                                              <button onClick={() => saveEditStep(tmpl, step)}
                                                className="bg-google-blue text-white border-none rounded-lg py-1.5 px-3.5 text-[13px] font-medium cursor-pointer"
                                              >{tf.save}</button>
                                              <button onClick={() => cancelEditStep(step._id)}
                                                className="bg-transparent text-google-blue border border-g-border rounded-lg py-1.5 px-3.5 text-[13px] cursor-pointer"
                                              >{tf.cancel}</button>
                                            </div>
                                          </div>
                                        ) : (
                                          <>
                                            <div className="text-sm font-medium text-g-text">{step.label}</div>
                                            {step.description && (
                                              <div className="text-xs text-g-text-2 mt-0.5">{step.description}</div>
                                            )}
                                          </>
                                        )}
                                      </div>
                                      {!editing && (
                                        <div className="flex gap-1.5 flex-shrink-0 items-center">
                                          {milestones.length > 0 && (
                                            <select
                                              aria-label={tm.moveToMilestone}
                                              title={tm.moveToMilestone}
                                              value={group.milestone?._id || ''}
                                              onChange={e => handleMoveToMilestone(tmpl, step, e.target.value)}
                                              className="py-1 px-1.5 border border-g-border rounded-md text-xs bg-g-surface text-g-text-2 cursor-pointer outline-none max-w-[130px]"
                                            >
                                              <option value="">{tm.general}</option>
                                              {milestones.map(m => (
                                                <option key={m._id} value={m._id}>{m.time ? `${m.time} · ` : ''}{m.label}</option>
                                              ))}
                                            </select>
                                          )}
                                          <button onClick={() => handleMoveStep(tmpl, group, idx, -1)} disabled={idx === 0}
                                            className="py-1 px-2 bg-transparent border border-g-border rounded-md cursor-pointer text-g-text-2 text-xs"
                                            style={{ opacity: idx === 0 ? 0.4 : 1 }} title={tf.moveUp}>↑</button>
                                          <button onClick={() => handleMoveStep(tmpl, group, idx, 1)} disabled={idx === group.steps.length - 1}
                                            className="py-1 px-2 bg-transparent border border-g-border rounded-md cursor-pointer text-g-text-2 text-xs"
                                            style={{ opacity: idx === group.steps.length - 1 ? 0.4 : 1 }} title={tf.moveDown}>↓</button>
                                          <button onClick={() => startEditStep(step)}
                                            className="py-1 px-2 bg-transparent border border-g-border rounded-md cursor-pointer text-g-text-2 text-xs"
                                          >{tf.edit}</button>
                                          <button onClick={() => handleDeleteStep(tmpl, step._id)}
                                            className="py-1 px-2 bg-transparent border border-g-border rounded-md cursor-pointer text-google-red text-xs"
                                          >{tf.delete}</button>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Add step form */}
                    <div className="border border-dashed border-g-border rounded-lg p-3.5 bg-g-surface">
                      <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-g-text-2 mb-2.5">{tf.addStep}</p>
                      <div className="flex flex-col gap-2">
                        {milestones.length > 0 && (
                          <select
                            aria-label={tm.milestone}
                            value={form.newMilestone || ''}
                            onChange={e => setStepForms(f => ({ ...f, [tmpl._id]: { ...f[tmpl._id], newMilestone: e.target.value } }))}
                            className={`${inpCls} text-[13px]`}
                          >
                            <option value="">{tm.noMilestone}</option>
                            {milestones.map(m => (
                              <option key={m._id} value={m._id}>{m.time ? `${m.time} · ` : ''}{m.label}</option>
                            ))}
                          </select>
                        )}
                        <input
                          type="text"
                          placeholder={tf.stepLabelPlaceholder}
                          value={form.newLabel || ''}
                          onChange={e => setStepForms(f => ({ ...f, [tmpl._id]: { ...f[tmpl._id], newLabel: e.target.value } }))}
                          onKeyDown={e => e.key === 'Enter' && handleAddStep(tmpl)}
                          className={`${inpCls} text-[13px]`}
                        />
                        <input
                          type="text"
                          placeholder={tf.stepDescriptionPlaceholder}
                          value={form.newDesc || ''}
                          onChange={e => setStepForms(f => ({ ...f, [tmpl._id]: { ...f[tmpl._id], newDesc: e.target.value } }))}
                          className={`${inpCls} text-[13px]`}
                        />
                        <div>
                          <button
                            onClick={() => handleAddStep(tmpl)}
                            disabled={!form.newLabel?.trim()}
                            className="bg-google-blue text-white border-none rounded-lg py-[7px] px-4 text-[13px] font-medium cursor-pointer"
                            style={{ opacity: !form.newLabel?.trim() ? 0.6 : 1 }}
                          >
                            {tf.addStep}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Toast */}
      {notification && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 text-white py-2.5 px-5 rounded-lg text-sm whitespace-nowrap"
          style={{ background: notification.type === 'error' ? '#d93025' : '#202124', zIndex: 9999, boxShadow: '0 4px 12px rgba(0,0,0,.2)' }}>
          {notification.msg}
        </div>
      )}
    </div>
  );
}

const inpCls = 'py-[9px] px-3 border border-g-border rounded-lg text-sm outline-none bg-g-surface text-g-text w-full box-border';
const lblCls = 'text-[11px] font-medium uppercase tracking-[0.04em] text-g-text-2 block mb-1';
