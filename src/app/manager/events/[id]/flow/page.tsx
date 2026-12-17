'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { format } from '@/lib/dateFormat';
import { useLanguage } from '@/lib/LanguageContext';
import { useToast } from '@/app/components/Toast';
import {
  type FlowGroup, type FlowMilestone, type FlowStep, type StepStatus,
  groupFlow, focusGroupIndex, milestoneState, nextStep, isStepDone,
} from '@/lib/flowMilestones';
import {
  StepNode, StepActions, MilestoneHeader, MilestoneStrip, Spinner, CheckIcon,
  STATUS_BADGE, btnPrimary, groupKey,
} from '@/app/components/flow/FlowParts';

type Filter = 'all' | 'todo' | 'done';
type Flow = { templateName?: string; milestones?: FlowMilestone[]; steps: FlowStep[] };

export default function ManagerEventFlowPage() {
  const { id } = useParams() as { id: string };
  const { t } = useLanguage();
  const te = t.eventFlow;
  const tm = t.flowMilestones;
  const toast = useToast();

  const [flowInstance, setFlowInstance] = useState<Flow | null>(null);
  const [order, setOrder] = useState<any>(null);
  const [hasEvent, setHasEvent] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  // Manual open/closed choices per milestone; otherwise done milestones start collapsed.
  const [openOverride, setOpenOverride] = useState<Record<string, boolean>>({});
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => { loadFlow(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadFlow() {
    setLoading(true);
    try {
      const res = await fetch(`/api/orders/${id}/event-flow`);
      const data = await res.json();
      if (!res.ok) {
        setHasEvent(false);
        setOrder(data.order || null);
        return;
      }
      setHasEvent(!!data.event);
      setFlowInstance(data.flowInstance);
      setOrder(data.order);
    } catch {
      toast(te.notifications.loadFailed, 'error');
    } finally {
      setLoading(false);
    }
  }

  async function setStatus(stepId: string, status: StepStatus) {
    if (!flowInstance || savingId) return;
    const previous = flowInstance;
    // Optimistic: show the new status right away, roll back if the save fails.
    setFlowInstance({ ...previous, steps: previous.steps.map(s => (s._id === stepId ? { ...s, status } : s)) });
    setSavingId(stepId);
    try {
      const res = await fetch(`/api/orders/${id}/event-flow`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'update_status', stepId, status }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setFlowInstance(data.flowInstance);
      toast(te.notifications.statusUpdated);
    } catch (err: any) {
      setFlowInstance(previous);
      toast(err?.message || te.notifications.saveFailed, 'error');
    } finally {
      setSavingId(null);
    }
  }

  const steps: FlowStep[] = flowInstance?.steps || [];
  const hasMilestones = (flowInstance?.milestones?.length || 0) > 0;
  const groups = useMemo(() => groupFlow(flowInstance), [flowInstance]);
  const focusIdx = focusGroupIndex(groups);
  const states = groups.map((g, i) => milestoneState(g, i, focusIdx));
  const focusGroup = focusIdx >= 0 ? groups[focusIdx] : null;
  const current = focusGroup ? nextStep(focusGroup.steps) : null;

  const completedCount = steps.filter(s => s.status === 'completed').length;
  const skippedCount = steps.filter(s => s.status === 'skipped').length;
  const inProgressCount = steps.filter(s => s.status === 'in_progress').length;
  const doneCount = completedCount + skippedCount;
  const progressPct = steps.length > 0 ? Math.round((doneCount / steps.length) * 100) : 0;

  const matchesFilter = (s: FlowStep) =>
    filter === 'all' || (filter === 'done' ? isStepDone(s.status) : !isStepDone(s.status));

  const isOpen = (g: FlowGroup, i: number) => openOverride[groupKey(g)] ?? states[i] !== 'done';

  function jumpTo(i: number) {
    const g = groups[i];
    setOpenOverride(o => ({ ...o, [groupKey(g)]: true }));
    requestAnimationFrame(() => sectionRefs.current[groupKey(g)]?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  if (loading) {
    return (
      <div className="p-8 flex justify-center items-center h-[200px]">
        <div className="w-9 h-9 rounded-full border-[3px] border-g-border border-t-google-blue animate-spin" />
      </div>
    );
  }

  function renderTimeline(list: FlowStep[]) {
    const visible = list.map((step, index) => ({ step, index })).filter(({ step }) => matchesFilter(step));
    if (visible.length === 0) {
      return <div className="text-center text-sm text-g-text-2 py-4">{list.length === 0 ? tm.empty : te.nothingHere}</div>;
    }
    return (
      <ol className="list-none m-0 p-0">
        {visible.map(({ step, index }, i) => {
          const status = step.status || 'pending';
          const isCurrent = current?._id === step._id;
          const last = i === visible.length - 1;
          return (
            <li key={step._id} className="relative flex gap-3.5 pb-4">
              {!last && (
                <span aria-hidden className={`absolute start-[15px] top-9 bottom-0 w-0.5 ${status === 'completed' ? 'bg-google-green' : 'bg-g-border'}`} />
              )}
              <div className="flex-shrink-0 pt-1"><StepNode status={status} index={index} /></div>
              <div className={`flex-1 min-w-0 rounded-xl border p-3.5 bg-g-surface transition-colors ${
                isCurrent ? 'border-google-blue shadow-google-1' : 'border-g-border'
              } ${isStepDone(status) ? 'opacity-75' : ''}`}>
                <div className="flex items-start justify-between gap-2 mb-1">
                  <span className={`text-[15px] font-medium ${status === 'skipped' ? 'line-through text-g-text-2' : 'text-g-text'}`}>{step.label}</span>
                  <span className={`text-[11px] py-0.5 px-2 rounded-xl font-medium whitespace-nowrap ${STATUS_BADGE[status]}`}>{te.status[status]}</span>
                </div>
                {step.description && <p className="text-[13px] text-g-text-2 m-0">{step.description}</p>}
                <div className="mt-2.5"><StepActions step={step} savingId={savingId} onSet={setStatus} te={te} /></div>
              </div>
            </li>
          );
        })}
      </ol>
    );
  }

  const filters: { key: Filter; label: string; count: number }[] = [
    { key: 'all', label: te.filterAll, count: steps.length },
    { key: 'todo', label: te.filterTodo, count: steps.length - doneCount },
    { key: 'done', label: te.filterDone, count: doneCount },
  ];

  const currentContext = focusGroup?.milestone
    ? `${focusGroup.milestone.label}${focusGroup.milestone.time ? ` · ${focusGroup.milestone.time}` : ''}`
    : null;

  return (
    <div className="max-w-[760px] mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-12">
      <div className="mb-5">
        <Link href={`/manager/events/${id}`} className="text-sm text-google-blue no-underline inline-flex items-center gap-1.5">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="rtl:-scale-x-100">
            <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
          </svg>
          {te.backToEvent}
        </Link>
      </div>

      <div className="mb-5">
        <h2 className="text-[22px] font-medium text-g-text mb-1">{te.title}</h2>
        {order && (
          <p className="text-sm text-g-text-2 m-0">
            {order.clientName}
            {order.eventDate && ` · ${format(new Date(order.eventDate), 'dd MMM yyyy')}`}
          </p>
        )}
      </div>

      {!hasEvent && (
        <div className="bg-g-surface border border-g-border rounded-xl p-10 text-center">
          <p className="text-sm text-g-text-2 m-0">{te.notSetUp}</p>
        </div>
      )}

      {hasEvent && steps.length === 0 && (
        <div className="bg-g-surface border border-g-border rounded-xl p-10 text-center">
          <p className="text-sm text-g-text-2 m-0">{te.noSteps}</p>
        </div>
      )}

      {hasEvent && steps.length > 0 && (
        <>
          {/* Progress summary */}
          <div className="bg-g-surface border border-g-border rounded-xl p-4 mb-4">
            <div className="flex justify-between items-center mb-2 gap-3">
              <span className="text-sm font-medium text-g-text">{te.progress(completedCount, steps.length)}</span>
              <span className="text-[13px] font-medium text-g-text-2">{progressPct}%</span>
            </div>
            <div className="h-2 bg-g-bg rounded-full overflow-hidden flex">
              <div className="h-full bg-google-green transition-all duration-300" style={{ width: `${(completedCount / steps.length) * 100}%` }} />
              <div className="h-full bg-google-yellow transition-all duration-300" style={{ width: `${(skippedCount / steps.length) * 100}%` }} />
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2.5 text-xs text-g-text-2">
              {inProgressCount > 0 && (
                <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-google-blue" />{te.status.in_progress}: {inProgressCount}</span>
              )}
              {skippedCount > 0 && (
                <span className="inline-flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-google-yellow" />{te.status.skipped}: {skippedCount}</span>
              )}
              {flowInstance?.templateName && <span className="text-g-text-3">{te.template}: {flowInstance.templateName}</span>}
            </div>
          </div>

          {/* Day schedule */}
          {hasMilestones && <MilestoneStrip groups={groups} states={states} onSelect={jumpTo} tm={tm} />}

          {/* Current step spotlight */}
          {current ? (
            <div className="rounded-xl border-2 border-google-blue bg-google-blue-light/60 p-4 mb-5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-google-blue mb-1">
                {te.currentStep}
                {currentContext && <> · {currentContext}</>}
              </div>
              <div className="text-[17px] font-medium text-g-text">{current.label}</div>
              {current.description && <p className="text-[13px] text-g-text-2 mt-1 mb-0">{current.description}</p>}
              <div className="mt-3">
                {current.status === 'pending' ? (
                  <button disabled={!!savingId} onClick={() => setStatus(current._id, 'in_progress')} className={`${btnPrimary} w-full sm:w-auto min-h-[44px] bg-google-blue text-white hover:bg-google-blue-dark`}>
                    {savingId === current._id && <Spinner />}{te.start}
                  </button>
                ) : (
                  <button disabled={!!savingId} onClick={() => setStatus(current._id, 'completed')} className={`${btnPrimary} w-full sm:w-auto min-h-[44px] bg-google-green text-white hover:opacity-90`}>
                    {savingId === current._id && <Spinner />}{te.markDone}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-google-green/40 bg-google-green-light p-4 mb-5 flex items-center gap-3">
              <span className="w-10 h-10 rounded-full bg-google-green text-white flex items-center justify-center flex-shrink-0"><CheckIcon size={20} /></span>
              <div>
                <div className="text-[15px] font-medium text-google-green">{te.allDone}</div>
                <div className="text-[13px] text-g-text-2">{te.allDoneHint}</div>
              </div>
            </div>
          )}

          {/* Filter chips */}
          <div className="flex gap-2 mb-4 overflow-x-auto">
            {filters.map(f => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`min-h-[36px] px-3.5 rounded-full text-[13px] font-medium border whitespace-nowrap cursor-pointer transition-colors ${
                  filter === f.key ? 'bg-google-blue text-white border-google-blue' : 'bg-g-surface text-g-text-2 border-g-border hover:bg-g-bg'
                }`}
              >
                {f.label} <span className="opacity-75">({f.count})</span>
              </button>
            ))}
          </div>

          {/* Timeline: flat when there are no milestones, otherwise one section per milestone */}
          {!hasMilestones ? (
            renderTimeline(groups[0]?.steps || [])
          ) : (
            <div className="flex flex-col gap-3">
              {groups.map((g, i) => {
                if (filter !== 'all' && !g.steps.some(matchesFilter)) return null;
                const key = groupKey(g);
                const open = isOpen(g, i);
                return (
                  <section key={key} ref={el => { sectionRefs.current[key] = el; }} className="scroll-mt-4">
                    <MilestoneHeader
                      group={g}
                      state={states[i]}
                      open={open}
                      onToggle={() => setOpenOverride(o => ({ ...o, [key]: !open }))}
                      tm={tm}
                    />
                    {open && <div className="pt-3 ps-1 sm:ps-2">{renderTimeline(g.steps)}</div>}
                  </section>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
