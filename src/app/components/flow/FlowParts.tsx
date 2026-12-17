'use client';

// Shared building blocks for event flow pages (manager view, admin event flow, order flow).
import { useState, type ReactNode } from 'react';
import type { FlowGroup, FlowMilestone, FlowStep, MilestoneState, StepStatus } from '@/lib/flowMilestones';
import { isStepDone } from '@/lib/flowMilestones';

const CHECK_PATH = 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z';

export const STATUS_BADGE: Record<StepStatus, string> = {
  pending:     'bg-g-bg text-g-text-2',
  in_progress: 'bg-google-blue-light text-google-blue',
  completed:   'bg-google-green-light text-google-green',
  skipped:     'bg-google-yellow-light text-[#b45309]',
};

export const btnPrimary = 'min-h-[40px] px-4 rounded-lg text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors border-none cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed';
export const btnGhost = 'min-h-[40px] px-3 rounded-lg text-sm font-medium text-g-text-2 bg-transparent border-none cursor-pointer hover:bg-g-bg inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60 disabled:cursor-not-allowed';
export const inputCls = 'py-2 px-3 border border-g-border rounded-lg text-sm bg-g-surface text-g-text outline-none box-border';

export function Spinner({ className = '' }: { className?: string }) {
  return <span className={`inline-block w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin ${className}`} />;
}

export function CheckIcon({ size = 16 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d={CHECK_PATH} /></svg>;
}

export function StepNode({ status, index }: { status: StepStatus; index: number }) {
  if (status === 'completed') {
    return (
      <span className="w-8 h-8 rounded-full bg-google-green text-white flex items-center justify-center"><CheckIcon /></span>
    );
  }
  if (status === 'in_progress') {
    return (
      <span className="relative w-8 h-8 flex items-center justify-center">
        <span className="absolute inset-0 rounded-full bg-google-blue/30 animate-ping" />
        <span className="relative w-8 h-8 rounded-full bg-google-blue text-white flex items-center justify-center text-[13px] font-semibold">{index + 1}</span>
      </span>
    );
  }
  if (status === 'skipped') {
    return (
      <span className="w-8 h-8 rounded-full border-2 border-dashed border-google-yellow bg-google-yellow-light text-[#b45309] flex items-center justify-center">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" className="rtl:-scale-x-100"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" /></svg>
      </span>
    );
  }
  return (
    <span className="w-8 h-8 rounded-full border-2 border-g-border bg-g-surface text-g-text-2 flex items-center justify-center text-[13px] font-semibold">{index + 1}</span>
  );
}

// One-tap status buttons for a step, matched to its current status.
export function StepActions({ step, savingId, onSet, te }: {
  step: FlowStep;
  savingId: string | null;
  onSet: (stepId: string, status: StepStatus) => void;
  te: any;
}) {
  const busy = savingId === step._id;
  const disabled = !!savingId;
  const status = step.status || 'pending';

  if (status === 'pending') {
    return (
      <div className="flex flex-wrap gap-2">
        <button disabled={disabled} onClick={() => onSet(step._id, 'in_progress')} className={`${btnPrimary} bg-google-blue text-white hover:bg-google-blue-dark`}>
          {busy && <Spinner />}{te.start}
        </button>
        <button disabled={disabled} onClick={() => onSet(step._id, 'completed')} className={`${btnPrimary} border border-solid border-g-border bg-g-surface text-google-green hover:bg-google-green-light`}>
          {te.done}
        </button>
        <button disabled={disabled} onClick={() => onSet(step._id, 'skipped')} className={btnGhost}>{te.skip}</button>
      </div>
    );
  }
  if (status === 'in_progress') {
    return (
      <div className="flex flex-wrap gap-2">
        <button disabled={disabled} onClick={() => onSet(step._id, 'completed')} className={`${btnPrimary} bg-google-green text-white hover:opacity-90`}>
          {busy ? <Spinner /> : <CheckIcon />}{te.markDone}
        </button>
        <button disabled={disabled} onClick={() => onSet(step._id, 'pending')} className={btnGhost}>{te.backToPending}</button>
        <button disabled={disabled} onClick={() => onSet(step._id, 'skipped')} className={btnGhost}>{te.skip}</button>
      </div>
    );
  }
  return (
    <button disabled={disabled} onClick={() => onSet(step._id, 'pending')} className={`${btnGhost} -ms-3`}>
      {busy ? <Spinner /> : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="rtl:-scale-x-100"><path d="M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z" /></svg>
      )}
      {te.undo}
    </button>
  );
}

const STATE_PILL: Record<MilestoneState, string> = {
  done: 'bg-google-green-light text-google-green',
  active: 'bg-google-blue text-white',
  upcoming: 'bg-g-bg text-g-text-2',
};

export function groupKey(group: FlowGroup) {
  return group.milestone ? String(group.milestone._id) : 'general';
}

export function groupTitle(group: FlowGroup, tm: any) {
  return group.milestone ? group.milestone.label : tm.general;
}

// Collapsible header of a milestone section: time · name · state pill · progress.
export function MilestoneHeader({ group, state, open, onToggle, tm, actions }: {
  group: FlowGroup;
  state: MilestoneState;
  open: boolean;
  onToggle: () => void;
  tm: any;
  actions?: ReactNode;
}) {
  const total = group.steps.length;
  const done = group.steps.filter(s => isStepDone(s.status)).length;
  const pct = total > 0 ? (done / total) * 100 : 0;
  const stateLabel = state === 'done' ? tm.done : state === 'active' ? tm.active : tm.upcoming;

  return (
    <div className={`rounded-xl border bg-g-surface ${state === 'active' ? 'border-google-blue' : 'border-g-border'}`}>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex-1 min-w-0 flex items-center gap-3 p-3 bg-transparent border-none cursor-pointer text-start"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"
            className={`text-g-text-2 flex-shrink-0 transition-transform ${open ? 'rotate-90' : 'rtl:rotate-180'}`}>
            <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" />
          </svg>
          {group.milestone?.time ? (
            <span className={`text-[13px] font-semibold tabular-nums py-1 px-2 rounded-md flex-shrink-0 ${state === 'active' ? 'bg-google-blue-light text-google-blue' : 'bg-g-bg text-g-text'}`}>
              {group.milestone.time}
            </span>
          ) : null}
          <span className="flex-1 min-w-0">
            <span className="flex items-center gap-2 flex-wrap">
              <span className="text-[15px] font-medium text-g-text truncate">{groupTitle(group, tm)}</span>
              <span className={`text-[11px] py-0.5 px-2 rounded-xl font-medium ${STATE_PILL[state]}`}>{stateLabel}</span>
            </span>
            <span className="flex items-center gap-2 mt-1.5">
              <span className="flex-1 h-1.5 bg-g-bg rounded-full overflow-hidden max-w-[220px]">
                <span className={`block h-full rounded-full transition-all duration-300 ${state === 'done' ? 'bg-google-green' : 'bg-google-blue'}`} style={{ width: `${pct}%` }} />
              </span>
              <span className="text-xs text-g-text-2 tabular-nums">{tm.stepsCount(done, total)}</span>
            </span>
          </span>
        </button>
        {actions && <div className="flex items-center gap-1 pe-2 flex-shrink-0">{actions}</div>}
      </div>
    </div>
  );
}

// Horizontal "day schedule" chips; tapping one jumps to its section.
export function MilestoneStrip({ groups, states, onSelect, tm }: {
  groups: FlowGroup[];
  states: MilestoneState[];
  onSelect: (index: number) => void;
  tm: any;
}) {
  return (
    <div className="flex gap-2 overflow-x-auto pb-1 mb-4 -mx-1 px-1" style={{ scrollbarWidth: 'none' }}>
      {groups.map((g, i) => {
        const state = states[i];
        const total = g.steps.length;
        const done = g.steps.filter(s => isStepDone(s.status)).length;
        return (
          <button
            key={groupKey(g)}
            type="button"
            onClick={() => onSelect(i)}
            className={`flex-shrink-0 flex items-center gap-2 min-h-[40px] py-1.5 ps-2 pe-3 rounded-full border text-[13px] cursor-pointer transition-colors ${
              state === 'active'
                ? 'bg-google-blue text-white border-google-blue'
                : state === 'done'
                  ? 'bg-google-green-light text-google-green border-transparent'
                  : 'bg-g-surface text-g-text border-g-border hover:bg-g-bg'
            }`}
          >
            <span className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${
              state === 'active' ? 'bg-white/20' : state === 'done' ? 'bg-google-green text-white' : 'bg-g-bg'
            }`}>
              {state === 'done' ? <CheckIcon size={14} /> : <span className={`w-2 h-2 rounded-full ${state === 'active' ? 'bg-white' : 'bg-g-text-3'}`} />}
            </span>
            {g.milestone?.time && <span className="font-semibold tabular-nums">{g.milestone.time}</span>}
            <span className="font-medium whitespace-nowrap">{groupTitle(g, tm)}</span>
            <span className="text-xs opacity-80 tabular-nums">{tm.stepsCount(done, total)}</span>
          </button>
        );
      })}
    </div>
  );
}

// Name + time form used to add or edit a milestone.
export function MilestoneForm({ initial, submitLabel, busy, onSubmit, onCancel, tm }: {
  initial?: Partial<FlowMilestone>;
  submitLabel: string;
  busy?: boolean;
  onSubmit: (label: string, time: string) => void;
  onCancel?: () => void;
  tm: any;
}) {
  const [label, setLabel] = useState(initial?.label || '');
  const [time, setTime] = useState(initial?.time || '');
  const valid = label.trim().length > 0;
  return (
    <div className="flex flex-wrap gap-2 items-end">
      <label className="flex-1 min-w-[160px]">
        <span className="block text-[11px] font-medium uppercase tracking-wide text-g-text-2 mb-1">{tm.milestone}</span>
        <input
          autoFocus
          value={label}
          placeholder={tm.milestoneNamePlaceholder}
          onChange={e => setLabel(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && valid) onSubmit(label.trim(), time); }}
          className={`${inputCls} w-full`}
        />
      </label>
      <label className="w-[120px]">
        <span className="block text-[11px] font-medium uppercase tracking-wide text-g-text-2 mb-1">{tm.milestoneTime}</span>
        <input type="time" value={time} onChange={e => setTime(e.target.value)} className={`${inputCls} w-full`} />
      </label>
      <div className="flex gap-2">
        <button disabled={!valid || busy} onClick={() => onSubmit(label.trim(), time)} className={`${btnPrimary} bg-google-blue text-white hover:bg-google-blue-dark`}>
          {busy && <Spinner />}{submitLabel}
        </button>
        {onCancel && <button onClick={onCancel} className={btnGhost}>{tm.cancel}</button>}
      </div>
    </div>
  );
}

export function IconButton({ title, onClick, disabled, danger, children }: {
  title: string; onClick: () => void; disabled?: boolean; danger?: boolean; children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className={`w-9 h-9 rounded-lg border border-g-border bg-g-surface cursor-pointer flex items-center justify-center text-sm disabled:opacity-40 disabled:cursor-not-allowed hover:bg-g-bg ${danger ? 'text-google-red' : 'text-g-text-2'}`}
    >
      {children}
    </button>
  );
}

export const EditIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" /></svg>
);
export const TrashIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" /></svg>
);
