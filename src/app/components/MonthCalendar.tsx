'use client';

import { format } from '@/lib/dateFormat';
import { startOfMonth, endOfMonth, startOfWeek, endOfWeek, addDays, addMonths, subMonths, isSameMonth, isSameDay } from 'date-fns';

// Shared month grid used by /calendar (all events) and /my-calendar (assigned events).

export const EVENT_TYPE_COLORS: Record<string, { bg: string; border: string; text: string; dot: string }> = {
  wedding:    { bg: 'var(--google-red-light)', border: '#d93025', text: '#b31412', dot: '#d93025' },
  corporate:  { bg: 'var(--google-blue-light)', border: '#1a73e8', text: '#1557b0', dot: '#1a73e8' },
  birthday:   { bg: 'var(--google-yellow-light)', border: '#f9ab00', text: '#b06000', dot: '#f9ab00' },
  gala:       { bg: '#f3e8fd', border: '#9334e6', text: '#6e1ca3', dot: '#9334e6' },
  conference: { bg: 'var(--google-green-light)', border: '#1e8e3e', text: '#0d652d', dot: '#1e8e3e' },
  buffet:     { bg: '#fde8f0', border: '#e52592', text: '#a50e4c', dot: '#e52592' },
  other:      { bg: 'var(--google-bg)', border: '#5f6368', text: '#3c4043', dot: '#5f6368' },
};

export const eventTypeColor = (type?: string) => EVENT_TYPE_COLORS[type || 'other'] || EVENT_TYPE_COLORS.other;

/** The visible grid range (Monday-start weeks covering the month), as ISO strings. */
export function calendarRange(date: Date) {
  const calStart = startOfWeek(startOfMonth(date), { weekStartsOn: 1 });
  const calEnd = endOfWeek(endOfMonth(date), { weekStartsOn: 1 });
  return { calStart, calEnd, from: calStart.toISOString(), to: calEnd.toISOString() };
}

export type CalendarItem = { _id: string; date: Date; label: string; type?: string };

function Spinner() {
  return <div className="w-9 h-9 rounded-full border-[3px] border-g-border border-t-google-blue animate-spin" />;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function CalendarLegend({ types, t }: { types: string[]; t: any }) {
  if (types.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2 items-center">
      {types.map(type => {
        const c = eventTypeColor(type);
        return (
          <span key={type} className="inline-flex items-center gap-1 rounded-full py-0.5 px-2.5 text-xs font-medium" style={{ background: c.bg, border: `1px solid ${c.border}`, color: c.text }}>
            <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: c.dot }} />
            {t.eventTypes?.[type] || type}
          </span>
        );
      })}
    </div>
  );
}

export default function MonthCalendar({
  items, loading, currentDate, onMonthChange, onSelect, t,
}: {
  items: CalendarItem[];
  loading: boolean;
  currentDate: Date;
  onMonthChange: (d: Date) => void;
  onSelect: (id: string) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  t: any;
}) {
  const { calStart, calEnd } = calendarRange(currentDate);
  const days: Date[] = [];
  for (let d = calStart; d <= calEnd; d = addDays(d, 1)) days.push(d);

  const today = new Date();
  const weekDayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const itemsOnDay = (day: Date) => items.filter(i => isSameDay(i.date, day));

  return (
    <>
      <div className="flex items-center gap-3 mb-5">
        <button onClick={() => onMonthChange(subMonths(currentDate, 1))} className="w-9 h-9 rounded-full border border-g-border bg-g-surface cursor-pointer text-g-text-2 flex items-center justify-center">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" className="rtl:-scale-x-100"><path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z" /></svg>
        </button>
        <h2 className="text-xl font-medium text-g-text m-0 min-w-[180px] text-center">
          {format(currentDate, 'MMMM yyyy')}
        </h2>
        <button onClick={() => onMonthChange(addMonths(currentDate, 1))} className="w-9 h-9 rounded-full border border-g-border bg-g-surface cursor-pointer text-g-text-2 flex items-center justify-center">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" className="rtl:-scale-x-100"><path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" /></svg>
        </button>
        <button onClick={() => onMonthChange(new Date())} className="ms-1 py-1.5 px-3.5 rounded-full border border-g-border bg-g-surface cursor-pointer text-[13px] text-g-text-2 font-medium">
          {t.calendar?.today || 'Today'}
        </button>
      </div>

      <div className="bg-g-surface rounded-2xl border border-g-border shadow-google-1 overflow-hidden">
        <div className="grid border-b border-g-border" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
          {weekDayLabels.map(label => (
            <div key={label} className="min-w-0 py-2.5 text-center text-xs font-medium text-g-text-2 uppercase tracking-wide">
              {label}
            </div>
          ))}
        </div>

        {loading ? (
          <div className="flex justify-center items-center h-[300px]"><Spinner /></div>
        ) : (
          <div className="grid" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
            {days.map((day, idx) => {
              const dayItems = itemsOnDay(day);
              const isCurrentMonth = isSameMonth(day, currentDate);
              const isToday = isSameDay(day, today);
              const col = idx % 7;
              const isLastRow = idx >= days.length - 7;

              return (
                <div
                  key={day.toISOString()}
                  className="min-h-[110px] min-w-0 overflow-hidden"
                  style={{
                    padding: '8px 6px 6px',
                    borderInlineEnd: col < 6 ? '1px solid var(--google-border)' : 'none',
                    borderBottom: !isLastRow ? '1px solid var(--google-border)' : 'none',
                    background: isCurrentMonth ? 'var(--google-surface)' : 'var(--google-bg)',
                  }}
                >
                  <div className="mb-1 flex justify-end">
                    <span
                      className="w-[26px] h-[26px] flex items-center justify-center rounded-full text-[13px]"
                      style={{
                        background: isToday ? '#1a73e8' : 'transparent',
                        color: isToday ? '#fff' : isCurrentMonth ? 'var(--google-text-primary)' : 'var(--google-text-tertiary)',
                        fontWeight: isToday ? 500 : 400,
                      }}
                    >
                      {format(day, 'd')}
                    </span>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {dayItems.slice(0, 3).map(i => {
                      const c = eventTypeColor(i.type);
                      return (
                        <button
                          key={i._id}
                          onClick={() => onSelect(i._id)}
                          className="block w-full text-start rounded py-0.5 px-1.5 text-[11px] cursor-pointer font-medium overflow-hidden text-ellipsis whitespace-nowrap border"
                          style={{ background: c.bg, borderColor: c.border, color: c.text }}
                        >
                          {i.label || '—'}
                        </button>
                      );
                    })}
                    {dayItems.length > 3 && (
                      <span className="text-[11px] text-g-text-2 ps-1.5">+{dayItems.length - 3} more</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
