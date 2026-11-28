'use client';

import { useEffect, useState } from 'react';

export interface StepperStatus {
  name: string;
  label: string;
  color?: string;
}

interface StepperLabels {
  title: string;
  stepOf: (step: number, total: number) => string;
  showSteps: string;
  hideSteps: string;
}

interface OrderStatusStepperProps {
  statuses: StepperStatus[];
  current: string;
  canEdit: boolean;
  onSelect: (statusName: string) => void;
  labels: StepperLabels;
}

type StepState = 'done' | 'current' | 'upcoming';

const FALLBACK_COLOR = '#5f6368';

// Custom statuses are appended after the system ones, so "completed" is moved to the end
// of the path and "cancelled" is kept apart as an exit rather than a stage to pass through.
function orderSteps(statuses: StepperStatus[]) {
  const path = statuses.filter(s => s.name !== 'completed' && s.name !== 'cancelled');
  const completed = statuses.find(s => s.name === 'completed');
  if (completed) path.push(completed);
  const cancelled = statuses.find(s => s.name === 'cancelled');
  return { path, steps: cancelled ? [...path, cancelled] : path };
}

// Status colors are user-chosen, so pick whichever text color stays readable on them.
function textOn(hex: string) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return '#fff';
  const [r, g, b] = m.slice(1).map(v => parseInt(v, 16));
  return (0.299 * r + 0.587 * g + 0.114 * b) > 170 ? '#202124' : '#fff';
}

function Marker({ status, state, index }: { status: StepperStatus; state: StepState; index: number }) {
  const color = status.color || FALLBACK_COLOR;
  const filled = state !== 'upcoming';
  const showCheck = state === 'done' || (state === 'current' && status.name === 'completed');
  return (
    <span
      aria-hidden
      className={`relative w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-semibold flex-shrink-0 transition-transform group-enabled:group-hover:scale-110 ${filled ? '' : 'bg-g-surface border-2 border-g-border text-g-text-2'}`}
      style={filled ? {
        background: color,
        color: textOn(color),
        boxShadow: state === 'current' ? `0 0 0 3px ${color}33` : undefined,
      } : undefined}
    >
      {status.name === 'cancelled' ? '✕' : showCheck ? (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z" /></svg>
      ) : index + 1}
    </span>
  );
}

/**
 * Order status progress. Horizontal from the `sm` breakpoint; on phones it collapses to a
 * summary with a progress bar that expands into a vertical list with large tap targets.
 * Selecting a step only calls onSelect: the parent is responsible for confirming it.
 */
export default function OrderStatusStepper({ statuses, current, canEdit, onSelect, labels }: OrderStatusStepperProps) {
  const [expanded, setExpanded] = useState(false);
  useEffect(() => { setExpanded(false); }, [current]);

  const { path, steps } = orderSteps(statuses);
  const currentIdx = path.findIndex(s => s.name === current);
  const currentStatus = steps.find(s => s.name === current);

  const stateOf = (s: StepperStatus, i: number): StepState => {
    if (s.name === current) return 'current';
    return currentIdx >= 0 && i < currentIdx ? 'done' : 'upcoming';
  };
  const isInteractive = (s: StepperStatus) => canEdit && s.name !== current;
  const connectorStyle = (i: number) => {
    const next = steps[i + 1];
    const reached = currentIdx >= 0 && i < currentIdx;
    return {
      borderColor: reached ? (steps[i].color || FALLBACK_COLOR) : 'var(--google-border)',
      borderStyle: next?.name === 'cancelled' ? 'dashed' : 'solid',
    };
  };

  return (
    <nav aria-label={labels.title}>
      {/* Tablet & desktop */}
      <ol className="hidden sm:flex list-none m-0 p-0 py-1 overflow-x-auto" style={{ scrollbarWidth: 'thin' }}>
        {steps.map((s, i) => {
          const state = stateOf(s, i);
          return (
            <li key={s.name} className="relative flex-1 min-w-[92px]">
              {i < steps.length - 1 && (
                <span aria-hidden className="absolute top-[19px] start-1/2 w-full border-t-2" style={connectorStyle(i)} />
              )}
              <button
                type="button"
                disabled={!isInteractive(s)}
                aria-current={state === 'current' ? 'step' : undefined}
                onClick={() => onSelect(s.name)}
                className={`group relative w-full flex flex-col items-center gap-1.5 bg-transparent border-none p-1 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-google-blue ${isInteractive(s) ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <Marker status={s} state={state} index={i} />
                <span className={`max-w-full px-1 text-xs text-center leading-tight break-words ${state === 'current' ? 'font-semibold text-g-text' : 'text-g-text-2'}`}>
                  {s.label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {/* Phone */}
      <div className="sm:hidden">
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? labels.hideSteps : labels.showSteps}
          onClick={() => setExpanded(v => !v)}
          className="w-full min-h-[44px] flex items-center gap-3 bg-transparent border-none p-0 cursor-pointer text-start"
        >
          {currentStatus && <Marker status={currentStatus} state="current" index={Math.max(currentIdx, 0)} />}
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-medium text-g-text truncate">{currentStatus?.label || current}</span>
            {currentIdx >= 0 && (
              <span className="block text-xs text-g-text-2">{labels.stepOf(currentIdx + 1, path.length)}</span>
            )}
          </span>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden className={`text-g-text-2 flex-shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`}>
            <path d="M7.4 8.6 12 13.2l4.6-4.6L18 10l-6 6-6-6z" />
          </svg>
        </button>

        {!expanded && currentIdx >= 0 && (
          <div aria-hidden className="flex gap-1 mt-2">
            {path.map((s, i) => (
              <span key={s.name} className="h-1 flex-1 rounded-full"
                style={{ background: i <= currentIdx ? (currentStatus?.color || FALLBACK_COLOR) : 'var(--google-border)' }} />
            ))}
          </div>
        )}

        {expanded && (
          <ol className="list-none m-0 mt-2 p-0">
            {steps.map((s, i) => {
              const state = stateOf(s, i);
              return (
                <li key={s.name} className="relative">
                  {i < steps.length - 1 && (
                    <span aria-hidden className="absolute top-8 bottom-[-8px] start-[19px] border-s-2" style={connectorStyle(i)} />
                  )}
                  <button
                    type="button"
                    disabled={!isInteractive(s)}
                    aria-current={state === 'current' ? 'step' : undefined}
                    onClick={() => onSelect(s.name)}
                    className={`group relative w-full min-h-[48px] flex items-center gap-3 bg-transparent border-none py-2 px-1 rounded-lg text-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-google-blue ${isInteractive(s) ? 'cursor-pointer active:bg-g-bg' : 'cursor-default'}`}
                  >
                    <Marker status={s} state={state} index={i} />
                    <span className={`text-sm break-words min-w-0 ${state === 'current' ? 'font-semibold text-g-text' : 'text-g-text-2'}`}>{s.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </nav>
  );
}
