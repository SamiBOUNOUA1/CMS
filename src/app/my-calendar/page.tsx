'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { format } from '@/lib/dateFormat';
import { useT } from '@/lib/LanguageContext';
import { useUser } from '@/lib/UserContext';
import MonthCalendar, { CalendarLegend, calendarRange, eventTypeColor } from '@/app/components/MonthCalendar';
import EventMenu from '@/app/components/EventMenu';

const ASSIGNEE_ROLE_LABELS: Record<string, string> = {
  manager: 'Manager', materials: 'Materials', kitchen: 'Kitchen',
  staff: 'Staff', logistics: 'Logistics', other: 'Other',
};

// Any signed-in user: a month view of the events they are assigned to
// (order.assignees.user or the legacy assignedManager), with the menu on click.
export default function MyCalendarPage() {
  const t = useT();
  const tm = t.myCalendar;
  const { user, perms } = useUser();
  const userId = String(user?._id || user?.id || '');
  const [orders, setOrders] = useState<any[]>([]);
  const [statuses, setStatuses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { from: rangeFrom, to: rangeTo } = calendarRange(currentDate);

  useEffect(() => {
    fetch('/api/settings/order-statuses')
      .then(r => (r.ok ? r.json() : { statuses: [] }))
      .then((d: any) => setStatuses(d.statuses || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ from: rangeFrom, to: rangeTo });
    fetch(`/api/manager/events?${params}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : { orders: [] }))
      .then((d: any) => { if (!cancelled) setOrders(d.orders || []); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [rangeFrom, rangeTo]);

  const closeModal = useCallback(() => setSelectedId(null), []);

  const items = orders
    .filter((o: any) => o.eventDate)
    .map((o: any) => ({ _id: String(o._id), date: new Date(o.eventDate), label: o.clientName, type: o.eventType }));
  const usedTypes = [...new Set(orders.map((o: any) => o.eventType).filter(Boolean))] as string[];
  const monthHasEvents = items.some(i => i.date.getMonth() === currentDate.getMonth() && i.date.getFullYear() === currentDate.getFullYear());
  const statusMap = Object.fromEntries(statuses.map((s: any) => [s.name, s]));

  return (
    <div className="max-w-[1100px] mx-auto px-4 py-5 sm:px-6 sm:py-8">
      <div className="flex justify-between items-start mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-[28px] font-normal page-title m-0">{tm.title}</h1>
          <p className="text-sm text-g-text-2 mt-1 mb-0">{tm.subtitle}</p>
          <Link href="/profile#calendar-sync" className="inline-block text-[13px] text-google-blue mt-1.5 no-underline hover:underline">
            {t.calendar?.syncLink || 'Sync to Google Calendar'}
          </Link>
        </div>
        <CalendarLegend types={usedTypes} t={t} />
      </div>

      <MonthCalendar
        items={items}
        loading={loading}
        currentDate={currentDate}
        onMonthChange={setCurrentDate}
        onSelect={setSelectedId}
        t={t}
      />

      {!loading && !monthHasEvents && (
        <p className="text-sm text-g-text-3 mt-4 mb-0 text-center">{tm.noEventsMonth}</p>
      )}

      {selectedId && (
        <AssignedEventModal
          id={selectedId}
          preview={orders.find((o: any) => String(o._id) === selectedId)}
          statusMap={statusMap}
          userId={userId}
          perms={perms}
          onClose={closeModal}
          t={t}
        />
      )}
    </div>
  );
}

function AssignedEventModal({ id, preview, statusMap, userId, perms, onClose, t }: {
  id: string; preview: any; statusMap: Record<string, any>; userId: string;
  perms: Record<string, boolean>; onClose: () => void; t: any;
}) {
  const tm = t.myCalendar;
  const [detail, setDetail] = useState<any>(null);
  const [failed, setFailed] = useState(false);
  const order = detail || preview || {};
  const c = eventTypeColor(order.eventType);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/manager/events/${id}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then((d: any) => { if (!cancelled) setDetail(d.order); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [id]);

  // Enter/exit animation: mount hidden, slide in; on close slide out before unmounting.
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(raf);
  }, []);
  const handleClose = useCallback(() => {
    setVisible(false);
    setTimeout(onClose, 300);
  }, [onClose]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') handleClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleClose]);

  const sc = statusMap[order.status];
  const myEntry = (order.assignees || []).find((a: any) => String(a.user) === userId);
  const myRole = myEntry ? (ASSIGNEE_ROLE_LABELS[myEntry.role] || myEntry.role) : null;
  const guests = order.tableCount
    ? `${order.tableCount} table${order.tableCount !== 1 ? 's' : ''} (~${order.guestCount})`
    : order.guestCount ? `${order.guestCount}` : '—';
  const canSeeMaterials = perms.manage_event_materials || perms.check_event_materials;
  const canSeeFlow = perms.update_flow_status && order.event;

  return (
    <>
      <div
        onClick={handleClose}
        className={`fixed inset-0 bg-black/35 z-[200] transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0'}`}
      />
      <div
        role="dialog"
        aria-modal="true"
        className={[
          'fixed inset-x-0 bottom-0 z-[201] bg-g-surface shadow-google-2 w-full overflow-hidden',
          'rounded-t-[20px] max-h-[90vh] overflow-y-auto pb-[env(safe-area-inset-bottom)]',
          'transition-[transform,opacity] duration-300 ease-out',
          visible ? 'translate-y-0' : 'translate-y-full',
          'sm:inset-x-auto sm:bottom-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2',
          'sm:rounded-[20px] sm:max-w-[520px] sm:pb-0',
          visible ? 'sm:opacity-100' : 'sm:opacity-0',
        ].join(' ')}
      >
        <div className="pb-4 pt-5 px-6 relative" style={{ background: c.bg, borderBottom: `3px solid ${c.border}` }}>
          <span className="sm:hidden absolute top-2 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full bg-black/20" />
          <div className="flex justify-between items-start gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap gap-1.5 mb-2">
                <span className="inline-flex items-center gap-1 rounded-full py-0.5 px-2.5 text-xs font-medium text-white" style={{ background: c.border }}>
                  <span className="w-1.5 h-1.5 rounded-full bg-white flex-shrink-0" />
                  {t.eventTypes?.[order.eventType] || order.eventType}
                </span>
                {sc && (
                  <span className="rounded-full py-0.5 px-2.5 text-xs font-semibold bg-g-surface" style={{ color: sc.color || 'var(--google-text-secondary)' }}>
                    {sc.label || order.status}
                  </span>
                )}
                {myRole && (
                  <span className="rounded-full py-0.5 px-2.5 text-xs font-semibold bg-google-blue-light text-google-blue">
                    {tm.myRole}: {myRole}
                  </span>
                )}
              </div>
              <h2 className="text-xl font-medium m-0" style={{ color: c.text }}>{order.clientName || '—'}</h2>
              {order.eventDate && (
                <p className="text-sm mt-1 mb-0" style={{ color: c.text }}>
                  {format(new Date(order.eventDate), 'EEEE, d MMMM yyyy')}
                  {order.startTime && ` · ${order.startTime}`}
                </p>
              )}
            </div>
            <button onClick={handleClose} aria-label={t.nav?.close || 'Close'} className="border-none bg-transparent cursor-pointer p-1 flex-shrink-0" style={{ color: c.text }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
            </button>
          </div>
        </div>

        <div className="p-6">
          <div className="grid grid-cols-2 gap-4 mb-5">
            <InfoBlock label={t.calendar?.guests || 'Guests'} value={guests} />
            {order.eventLocation && <InfoBlock label={tm.location} value={order.eventLocation} />}
          </div>

          {order.notes && (
            <div className="mb-5">
              <p className="text-[11px] text-g-text-3 mb-1 font-medium uppercase tracking-wider">{t.calendar?.notes || 'Notes'}</p>
              <p className="text-sm text-g-text m-0 whitespace-pre-line">{order.notes}</p>
            </div>
          )}

          <div className="mb-5">
            <p className="text-[11px] text-g-text-3 mb-2 font-medium uppercase tracking-wider">{tm.menu}</p>
            {detail ? (
              <EventMenu menu={detail.menu} t={t} />
            ) : failed ? (
              <p className="text-sm text-g-text-3 m-0">{tm.noMenu}</p>
            ) : (
              <p className="text-sm text-g-text-3 m-0">{tm.loading}</p>
            )}
          </div>

          <Link href={`/manager/events/${id}`} className="flex items-center justify-center gap-1.5 bg-google-blue text-white rounded-xl py-3 px-4 text-sm font-medium no-underline">
            {tm.openEvent}
          </Link>
          {(canSeeMaterials || canSeeFlow) && (
            <div className="flex gap-2.5 mt-2.5">
              {canSeeFlow && (
                <Link href={`/manager/events/${id}/flow`} className="flex-1 flex items-center justify-center bg-g-surface text-google-blue border border-google-blue rounded-xl py-3 px-4 text-sm font-medium no-underline">
                  {t.calendar?.eventFlow || 'Event Flow'}
                </Link>
              )}
              {canSeeMaterials && (
                <Link href={`/events/${id}/materials`} className="flex-1 flex items-center justify-center bg-g-surface text-g-text border border-g-border rounded-xl py-3 px-4 text-sm font-medium no-underline">
                  {t.calendar?.materialsList || 'Materials list'}
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function InfoBlock({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-[11px] text-g-text-3 mb-0.5 font-medium uppercase tracking-wider">{label}</p>
      <p className="text-sm text-g-text m-0">{value}</p>
    </div>
  );
}
