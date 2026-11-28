'use client';

import { useEffect, useState, useCallback } from 'react';
import { format } from '@/lib/dateFormat';
import { parseISO } from 'date-fns';
import Link from 'next/link';
import { useT, useCurrency } from '@/lib/LanguageContext';
import MonthCalendar, { CalendarLegend, calendarRange, eventTypeColor } from '@/app/components/MonthCalendar';

export default function CalendarPage() {
  const t = useT();
  const currency = useCurrency();
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedOrder, setSelectedOrder] = useState<any>(null);

  const { from: rangeFrom, to: rangeTo } = calendarRange(currentDate);

  // Only load the events visible in the current grid. Old results stay on screen
  // while the next month loads; stale responses are ignored.
  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ from: rangeFrom, to: rangeTo });
    fetch(`/api/calendar?${params}`, { cache: 'no-store' })
      .then(r => r.json())
      .then((d: any) => { if (!cancelled) setOrders(d.orders || []); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [rangeFrom, rangeTo]);

  const closeModal = useCallback(() => setSelectedOrder(null), []);

  const items = orders
    .filter((o: any) => o.event?.eventDate)
    .map((o: any) => ({ _id: String(o._id), date: parseISO(o.event.eventDate), label: o.clientName, type: o.eventType }));
  const usedTypes = [...new Set(orders.map((o: any) => o.eventType).filter(Boolean))] as string[];

  return (
    <div className="max-w-[1100px] mx-auto px-6 py-8">
      <div className="flex justify-between items-start mb-6 flex-wrap gap-3">
        <div>
          <h1 className="text-[28px] font-normal page-title m-0">{t.calendar?.title || 'Calendar'}</h1>
          <p className="text-sm text-g-text-2 mt-1 mb-0">{t.calendar?.subtitle || 'Confirmed events'}</p>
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
        onSelect={id => setSelectedOrder(orders.find((o: any) => String(o._id) === id) || null)}
        t={t}
      />

      {selectedOrder && (
        <OrderModal order={selectedOrder} onClose={closeModal} t={t} currency={currency} />
      )}
    </div>
  );
}

function OrderModal({ order, onClose, t, currency }: { order: any; onClose: () => void; t: any; currency: string }) {
  const ev = order.event;
  const type = order.eventType || 'other';
  const c = eventTypeColor(type);

  // Drives the enter/exit animation: mount hidden, then slide in; on close, slide out before unmounting.
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(id);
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

  return (
    <>
      <div
        onClick={handleClose}
        className={`fixed inset-0 bg-black/35 z-[200] transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0'}`}
      />
      <div
        className={[
          // Mobile: bottom sheet, full width, stuck to the bottom
          'fixed inset-x-0 bottom-0 z-[201] bg-g-surface shadow-google-2 w-full overflow-hidden',
          'rounded-t-[20px] max-h-[90vh] overflow-y-auto pb-[env(safe-area-inset-bottom)]',
          'transition-[transform,opacity] duration-300 ease-out',
          visible ? 'translate-y-0' : 'translate-y-full',
          // Desktop: centered dialog that fades in
          'sm:inset-x-auto sm:bottom-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2',
          'sm:rounded-[20px] sm:max-w-[460px] sm:pb-0',
          visible ? 'sm:opacity-100' : 'sm:opacity-0',
        ].join(' ')}
      >
        <div className="pb-4 pt-5 px-6 relative" style={{ background: c.bg, borderBottom: `3px solid ${c.border}` }}>
          <span className="sm:hidden absolute top-2 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full bg-black/20" />
          <div className="flex justify-between items-start">
            <div>
              <span className="inline-flex items-center gap-1 rounded-full py-0.5 px-2.5 text-xs font-medium text-white mb-2" style={{ background: c.border }}>
                <span className="w-1.5 h-1.5 rounded-full bg-white flex-shrink-0" />
                {t.eventTypes?.[type] || type}
              </span>
              <h2 className="text-xl font-medium m-0" style={{ color: c.text }}>{order.clientName || '—'}</h2>
              {ev?.eventDate && (
                <p className="text-sm mt-1 mb-0" style={{ color: c.text }}>
                  {format(parseISO(ev.eventDate), 'EEEE, d MMMM yyyy')}
                  {ev.startTime && ` · ${ev.startTime}`}
                </p>
              )}
            </div>
            <button onClick={handleClose} className="border-none bg-transparent cursor-pointer p-1 flex-shrink-0" style={{ color: c.text }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" /></svg>
            </button>
          </div>
        </div>

        <div className="p-6">
          <div className="grid grid-cols-2 gap-4 mb-5">
            <InfoBlock label={t.calendar?.client || 'Client'} value={order.clientName} />
            <InfoBlock label={t.calendar?.email || 'Email'} value={order.clientEmail} />
            {order.clientPhone && <InfoBlock label={t.calendar?.phone || 'Phone'} value={order.clientPhone} />}
            <InfoBlock
              label={t.calendar?.guests || 'Guests'}
              value={order.tableCount
                ? `${order.tableCount} table${order.tableCount !== 1 ? 's' : ''} (~${order.guestCount})`
                : `${order.guestCount} guest${order.guestCount !== 1 ? 's' : ''}`}
            />
            <InfoBlock
              label={t.calendar?.eventStatus || 'Status'}
              value={
                <span className="bg-google-green-light text-google-green rounded-xl py-0.5 px-2.5 text-xs font-medium">
                  {t.calendar?.confirmed || 'Confirmed'}
                </span>
              }
            />
          </div>

          {order.notes && (
            <div className="mb-4">
              <p className="text-xs text-g-text-3 mb-1 font-medium uppercase tracking-wider">{t.calendar?.notes || 'Notes'}</p>
              <p className="text-sm text-g-text m-0">{order.notes}</p>
            </div>
          )}

          <div className="flex gap-2.5">
            <Link href={`/orders/${order._id}`} className="flex-1 flex items-center justify-center gap-1.5 bg-google-blue text-white rounded-xl py-3 px-4 text-sm font-medium no-underline">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6zm-1 1.5L18.5 9H13V3.5zM6 20V4h5v7h7v9H6z" /></svg>
              {t.calendar?.viewOrder || 'View order'}
            </Link>
            <Link href={`/orders/${order._id}/event-flow`} className="flex-1 flex items-center justify-center gap-1.5 bg-g-surface text-google-blue border border-google-blue rounded-xl py-3 px-4 text-sm font-medium no-underline">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M3 5h2V3c-1.1 0-2 .9-2 2zm0 8h2v-2H3v2zm4 8h2v-2H7v2zm-4-4h2v-2H3v2zm10-16H7v2h6V1zm6 0v2h2c0-1.1-.9-2-2-2zM5 21v-2H3c0 1.1.9 2 2 2zm-2-4h2v-2H3v2zM21 7h2V5h-2v2zm0 8h2v-2h-2v2zm0-4h2v-2h-2v2zm0 8c1.1 0 2-.9 2-2h-2v2zM7 5h2V3H7v2zm6 16h-2v2h2v-2zm4 0h-2v2h2v-2zm2-18v2h2c0-1.1-.9-2-2-2z" /></svg>
              {t.calendar?.eventFlow || 'Event Flow'}
            </Link>
          </div>
          <Link href={`/events/${order._id}/materials`} className="mt-2.5 flex items-center justify-center gap-1.5 bg-g-surface text-g-text border border-g-border rounded-xl py-3 px-4 text-sm font-medium no-underline">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M20.54 5.23l-1.39-1.68C18.88 3.21 18.47 3 18 3H6c-.47 0-.88.21-1.16.55L3.46 5.23C3.17 5.57 3 6.02 3 6.5V19c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V6.5c0-.48-.17-.93-.46-1.27zM12 17.5L6.5 12H10v-2h4v2h3.5L12 17.5zM5.12 5l.81-1h12l.94 1H5.12z" /></svg>
            {t.calendar?.materialsList || 'Materials list'}
          </Link>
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
