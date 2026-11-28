'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useT, useCurrency } from '@/lib/LanguageContext';
import { format } from '@/lib/dateFormat';
import { ACTION_LABELS, ActivityIcon } from '@/lib/activityHelpers';
import { formatMoneyOrDash } from '@/lib/money';
import { Skeleton, SkeletonList } from '@/app/components/Skeleton';

const formatCurrency = (n: number | null | undefined, cur = '€') => formatMoneyOrDash(n, cur, 0);

interface ReportKpis {
  revenueThisMonth: number;
  orderCount: number;
  outstanding: number;
}

interface Task {
  _id: string;
  type: string;
  scheduledDate: string;
  completed: boolean;
  notes?: string;
}

interface UpcomingEvent {
  _id: string;
  clientName: string;
  eventDate: string;
  startTime: string;
  eventTypeLabel: string;
  guestCount: number;
  tableCount: number;
  eventLocation: string;
  status: string;
  statusLabel: string;
  statusColor: string;
  assigned: boolean;
  materials: { total: number; checked: number; missing: number };
}

interface User {
  name: string;
  permissions?: Record<string, boolean>;
}

interface ActivityEntry {
  _id: string;
  action: string;
  entityLabel: string;
  performedBy?: { name: string } | null;
  createdAt: string;
}

function getDeadlineClass(task: Task): string {
  if (task.completed) return '';
  const now = Date.now();
  const due = new Date(task.scheduledDate).getTime();
  const oneDay = 86400000;
  if (due < now) return 'bg-google-red-light border-s-[3px] border-s-google-red';
  if (due - now <= oneDay) return 'bg-google-yellow-light border-s-[3px] border-s-google-yellow';
  return '';
}

export default function HomePage() {
  const t = useT();
  const tp = t.homePage;
  const tt = t.tasksPage;
  const tr = t.reportsPage;
  const currency = useCurrency();

  const [user, setUser] = useState<User | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loadingTasks, setLoadingTasks] = useState(true);
  const [activities, setActivities] = useState<ActivityEntry[]>([]);
  const [loadingActivities, setLoadingActivities] = useState(true);
  const [canViewActivities, setCanViewActivities] = useState(false);
  const [reportKpis, setReportKpis] = useState<ReportKpis | null>(null);
  const [events, setEvents] = useState<UpcomingEvent[]>([]);
  const [ongoing, setOngoing] = useState<UpcomingEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);

  useEffect(() => {
    fetch(`/api/home/upcoming-events?day=${format(new Date(), 'yyyy-MM-dd')}`)
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d) {
          setEvents(d.events ?? []);
          setOngoing(d.ongoing ?? []);
        }
        setLoadingEvents(false);
      })
      .catch(() => setLoadingEvents(false));
  }, []);

  useEffect(() => {
    fetch('/api/auth/me')
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d) {
          setUser(d.user);
          if (d.user?.permissions?.view_activities) {
            setCanViewActivities(true);
            fetch('/api/activities?limit=10')
              .then(r => r.ok ? r.json() : null)
              .then(data => {
                if (data) setActivities(data.activities ?? []);
                setLoadingActivities(false);
              })
              .catch(() => setLoadingActivities(false));
          } else {
            setLoadingActivities(false);
          }
          if (d.user?.permissions?.view_reports) {
            fetch('/api/reports?range=12m')
              .then(r => r.ok ? r.json() : null)
              .then(rep => {
                if (rep) {
                  const months = rep.revenueByMonth ?? [];
                  setReportKpis({
                    revenueThisMonth: months.length ? months[months.length - 1].revenue : 0,
                    orderCount: rep.kpis?.orderCount ?? 0,
                    outstanding: rep.paymentsSummary?.outstanding ?? 0,
                  });
                }
              })
              .catch(() => {});
          }
        }
      });
  }, []);

  useEffect(() => {
    fetch('/api/tasks?limit=5')
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d) setTasks(d.tasks ?? []);
        setLoadingTasks(false);
      })
      .catch(() => setLoadingTasks(false));
  }, []);

  const handleToggleComplete = useCallback(async (taskId: string, current: boolean) => {
    setTasks(prev => prev.map(t => t._id === taskId ? { ...t, completed: !current } : t));
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ completed: !current }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setTasks(prev => prev.map(t => t._id === taskId ? { ...t, completed: current } : t));
    }
  }, []);

  const now = Date.now();
  const upcoming = tasks.filter(t => !t.completed && new Date(t.scheduledDate).getTime() >= now).length;
  const overdue  = tasks.filter(t => !t.completed && new Date(t.scheduledDate).getTime() < now).length;
  const done     = tasks.filter(t => t.completed).length;

  const typeLabel = (type: string) => tt.types?.[type] ?? type;

  const perms = user?.permissions ?? {};

  // Where an event row leads: the order for users with order access, the My Events
  // detail for team members, otherwise the calendar.
  const eventHref = (ev: UpcomingEvent) => {
    if (perms.view_orders) return `/orders/${ev._id}`;
    if (ev.assigned) return `/manager/events/${ev._id}`;
    return '/calendar';
  };

  // Event flow link, matching the access rules of the order and My Events pages.
  const flowHref = (ev: UpcomingEvent) => {
    if (perms.view_orders) return `/orders/${ev._id}/event-flow`;
    if (ev.assigned && perms.update_flow_status) return `/manager/events/${ev._id}/flow`;
    return null;
  };

  const dayLabel = (iso: string) => {
    const d = new Date(iso);
    const today = new Date();
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diff = Math.round((startOfDay - startOfToday) / 86400000);
    if (diff === 0) return tp.today;
    if (diff === 1) return tp.tomorrow;
    return format(d, 'EEE d MMM');
  };

  const statCards = [
    { label: tp.stats?.upcoming,  count: upcoming, color: '#1a73e8' },
    { label: tp.stats?.overdue,   count: overdue,  color: '#d93025' },
    { label: tp.stats?.completed, count: done,     color: '#137333' },
  ];

  return (
    <div className={`mx-auto px-6 py-8 ${canViewActivities ? 'max-w-[1280px] grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-8 items-start' : 'max-w-[960px]'}`}>
      {/* Ongoing events (today) — full width, above everything else */}
      {user && ongoing.length > 0 && (
        <section className={canViewActivities ? 'lg:col-span-2' : 'mb-8'} aria-labelledby="ongoing-events-title">
          <h2 id="ongoing-events-title" className="flex items-center gap-2 font-sans text-[17px] font-medium text-g-text m-0 mb-3.5">
            <span className="w-2.5 h-2.5 rounded-full bg-google-green" aria-hidden="true" />
            {tp.ongoingEvents}
            <span className="text-[13px] font-normal text-g-text-2">({ongoing.length})</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {ongoing.map(ev => {
              const flow = flowHref(ev);
              return (
                <div key={ev._id} className="bg-g-surface border border-g-border border-s-[3px] border-s-google-green rounded-[10px] p-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[15px] font-medium text-g-text truncate">{ev.clientName}</div>
                      <div className="text-xs text-g-text-2 font-[Roboto,Arial] mt-1 break-words">
                        {[
                          ev.startTime,
                          ev.eventTypeLabel,
                          ev.tableCount ? tp.tables(ev.tableCount) : tp.guests(ev.guestCount),
                          ev.eventLocation,
                        ].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                    <span
                      className="rounded-full py-1 px-3 text-xs font-semibold flex-shrink-0"
                      style={{
                        background: ev.statusColor ? ev.statusColor + '22' : 'var(--google-bg)',
                        color: ev.statusColor || 'var(--google-text-secondary)',
                      }}
                    >
                      {ev.statusLabel}
                    </span>
                  </div>
                  <div className="flex gap-2 flex-wrap">
                    <Link href={eventHref(ev)} className="flex-1 min-w-[130px] text-center bg-google-blue text-white rounded-lg py-2.5 px-3 text-[13px] font-medium no-underline">
                      {tp.openEvent}
                    </Link>
                    {flow && (
                      <Link href={flow} className="flex-1 min-w-[130px] text-center bg-g-surface text-google-blue border border-google-blue rounded-lg py-2.5 px-3 text-[13px] font-medium no-underline">
                        {t.eventFlow.title}
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Left column — greeting, stats, tasks */}
      <div>
        {/* Greeting */}
        <div className="mb-8">
          <h1 className="font-sans text-[26px] font-normal text-g-text m-0">
            {user ? tp.greeting(user.name) : <Skeleton className="h-7 w-64 max-w-full" />}
          </h1>
          <p className="mt-1.5 mb-0 text-[13px] text-g-text-2 font-[Roboto,Arial]">
            {format(new Date(), 'EEEE, d MMMM yyyy')}
          </p>
        </div>

        {/* Business KPI strip (reports permission only) */}
        {reportKpis && (
          <div className="flex gap-4 flex-wrap mb-8">
            <Link href="/reports" className="flex-[1_1_160px] bg-g-surface border border-g-border rounded-xl px-5 py-4 no-underline">
              <div className="font-sans text-[22px] font-medium text-google-blue">{formatCurrency(reportKpis.revenueThisMonth, currency)}</div>
              <div className="text-[13px] text-g-text-2 font-[Roboto,Arial] mt-1">{tr.home.revenueThisMonth}</div>
            </Link>
            <Link href="/reports" className="flex-[1_1_160px] bg-g-surface border border-g-border rounded-xl px-5 py-4 no-underline">
              <div className="font-sans text-[22px] font-medium" style={{ color: '#9334e6' }}>{reportKpis.orderCount}</div>
              <div className="text-[13px] text-g-text-2 font-[Roboto,Arial] mt-1">{tr.home.orders12m}</div>
            </Link>
            <Link href="/reports" className="flex-[1_1_160px] bg-g-surface border border-g-border rounded-xl px-5 py-4 no-underline">
              <div className="font-sans text-[22px] font-medium text-google-red">{formatCurrency(reportKpis.outstanding, currency)}</div>
              <div className="text-[13px] text-g-text-2 font-[Roboto,Arial] mt-1">{tr.home.outstanding}</div>
            </Link>
          </div>
        )}

        {/* Upcoming events (next 7 days) */}
        <div className="mb-8">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="font-sans text-[17px] font-medium text-g-text m-0">{tp.upcomingEvents}</h2>
            <Link
              href={perms.view_calendar ? '/calendar' : '/my-calendar'}
              className="text-[13px] text-google-blue no-underline font-[Roboto,Arial]"
            >
              {perms.view_calendar ? tp.viewCalendar : t.nav.myCalendar} →
            </Link>
          </div>

          {loadingEvents && <SkeletonList rows={3} />}

          {!loadingEvents && events.length === 0 && ongoing.length === 0 && (
            <div className="text-g-text-3 text-sm font-[Roboto,Arial] py-3">{tp.noUpcomingEvents}</div>
          )}

          {!loadingEvents && events.map(ev => (
            <Link
              key={ev._id}
              href={eventHref(ev)}
              className="flex items-center gap-4 flex-wrap sm:flex-nowrap bg-g-surface border border-g-border rounded-[10px] px-4 py-3 mb-2 no-underline hover:shadow-google-1 transition-shadow"
            >
              {/* Day + time */}
              <div className="w-[92px] flex-shrink-0">
                <div className="text-[13px] font-medium text-g-text font-sans">{dayLabel(ev.eventDate)}</div>
                {ev.startTime && (
                  <div className="text-xs text-g-text-2 font-[Roboto,Arial] mt-0.5">{ev.startTime}</div>
                )}
              </div>

              {/* Client + details */}
              <div className="flex-1 min-w-0">
                <div className="text-[14px] font-medium text-g-text truncate">{ev.clientName}</div>
                <div className="text-xs text-g-text-2 font-[Roboto,Arial] truncate mt-0.5">
                  {[
                    ev.eventTypeLabel,
                    ev.tableCount ? tp.tables(ev.tableCount) : tp.guests(ev.guestCount),
                    ev.eventLocation,
                  ].filter(Boolean).join(' · ')}
                </div>
              </div>

              {/* Materials progress */}
              {ev.materials.total > 0 && (
                <div className="text-xs font-[Roboto,Arial] flex-shrink-0 text-end">
                  <div className="text-g-text-2">
                    {tp.materials} {ev.materials.checked}/{ev.materials.total}
                  </div>
                  {ev.materials.missing > 0 && (
                    <div className="text-google-red mt-0.5">{tp.materialsMissing(ev.materials.missing)}</div>
                  )}
                </div>
              )}

              {/* Status */}
              <span
                className="rounded-full py-1 px-3 text-xs font-semibold flex-shrink-0"
                style={{
                  background: ev.statusColor ? ev.statusColor + '22' : 'var(--google-bg)',
                  color: ev.statusColor || 'var(--google-text-secondary)',
                }}
              >
                {ev.statusLabel}
              </span>
            </Link>
          ))}
        </div>

        {/* Stats row */}
        <div className="flex gap-4 flex-wrap mb-8">
          {statCards.map(card => (
            <div
              key={card.label}
              className="flex-[1_1_140px] bg-g-surface border border-g-border rounded-xl px-5 py-4"
            >
              <div className="font-sans text-[28px] font-medium" style={{ color: card.color }}>
                {card.count}
              </div>
              <div className="text-[13px] text-g-text-2 font-[Roboto,Arial] mt-1">
                {card.label}
              </div>
            </div>
          ))}
        </div>

        {/* My Tasks widget */}
        <div>
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="font-sans text-[17px] font-medium text-g-text m-0">{tp.myTasks}</h2>
            <Link href="/tasks" className="text-[13px] text-google-blue no-underline font-[Roboto,Arial]">
              {tp.viewAll} →
            </Link>
          </div>

          {loadingTasks && <SkeletonList rows={3} />}

          {!loadingTasks && tasks.length === 0 && (
            <div className="text-g-text-3 text-sm font-[Roboto,Arial] py-3">{tp.noTasks}</div>
          )}

          {!loadingTasks && tasks.map(task => (
            <div
              key={task._id}
              className={`flex items-center gap-3 bg-g-surface border border-g-border rounded-[10px] px-4 py-3 mb-2 ${getDeadlineClass(task)}`}
            >
              {/* Status toggle */}
              <button
                onClick={() => handleToggleComplete(task._id, task.completed)}
                className="w-5 h-5 rounded flex-shrink-0 p-0 flex items-center justify-center cursor-pointer"
                style={{
                  border: `2px solid ${task.completed ? 'var(--google-green)' : 'var(--google-text-secondary)'}`,
                  background: task.completed ? 'var(--google-green)' : 'transparent',
                }}
                title={task.completed ? tt.statusCompleted : tt.statusPending}
                aria-label={task.completed ? tt.statusCompleted : tt.statusPending}
              >
                {task.completed && (
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="white">
                    <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z" />
                  </svg>
                )}
              </button>

              {/* Task info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-medium uppercase tracking-[0.04em] text-google-blue font-sans">
                    {typeLabel(task.type)}
                  </span>
                  {task.notes && (
                    <span className={`text-[13px] font-[Roboto,Arial] ${task.completed ? 'text-g-text-3 line-through' : 'text-g-text'}`}>
                      {task.notes}
                    </span>
                  )}
                </div>
              </div>

              {/* Date */}
              <div className="text-xs text-g-text-2 font-[Roboto,Arial] flex-shrink-0">
                {format(new Date(task.scheduledDate), 'dd MMM yyyy')}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right column — Recent Activity (admin only) */}
      {canViewActivities && (
        <div className="lg:sticky lg:top-6">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="font-sans text-[17px] font-medium text-g-text m-0">{tp.recentActivity}</h2>
            <Link href="/activities" className="text-[13px] text-google-blue no-underline font-[Roboto,Arial]">
              {tp.viewAllActivity} →
            </Link>
          </div>

          <div className="bg-g-surface border border-g-border rounded-xl overflow-hidden">
            {loadingActivities && <SkeletonList rows={5} card={false} />}

            {!loadingActivities && activities.length === 0 && (
              <div className="px-4 py-6 text-center text-g-text-3 text-[13px] font-[Roboto,Arial]">
                {tp.noActivity}
              </div>
            )}

            {!loadingActivities && activities.map((a, idx) => (
              <div
                key={a._id}
                className={`flex items-start gap-3 px-4 py-3 ${idx < activities.length - 1 ? 'border-b border-g-border' : ''}`}
              >
                <span className="text-g-text-2 mt-0.5 flex-shrink-0">
                  <ActivityIcon action={a.action} />
                </span>

                <div className="flex-1 min-w-0">
                  <div className="text-[13px] font-medium text-g-text leading-tight truncate">
                    {t.activityPage.actions[a.action] ?? ACTION_LABELS[a.action] ?? a.action}
                  </div>
                  {a.entityLabel && (
                    <div className="text-[12px] text-g-text-2 font-[Roboto,Arial] truncate mt-0.5">
                      {a.entityLabel}
                    </div>
                  )}
                </div>

                <div className="text-[11px] text-g-text-3 font-[Roboto,Arial] flex-shrink-0 text-end leading-tight">
                  {format(new Date(a.createdAt), 'dd MMM')}
                  <div>{format(new Date(a.createdAt), 'HH:mm')}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
