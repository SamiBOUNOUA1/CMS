'use client';

import { useState, useEffect } from 'react';
import { format } from '@/lib/dateFormat';
import Link from 'next/link';
import Pagination from '@/app/components/Pagination';
import { usePagination } from '@/lib/usePagination';
import { useT } from '@/lib/LanguageContext';

const EVENT_TYPE_ICONS: Record<string, string> = {
  wedding: '💍', corporate: '🏢', birthday: '🎂',
  gala: '✨', conference: '🎤', buffet: '🍽️', other: '📋',
};

// Find the responsibility the current user holds on an order (assignees.user is an unpopulated id).
function myRole(order: any, userId: string, roleLabels: Record<string, string>): string | null {
  const entry = (order.assignees || []).find((a: any) => String(a.user) === String(userId));
  if (!entry) return null;
  return roleLabels[entry.role] || entry.role;
}

function avatarColor(name = '') {
  const colors = ['#1a73e8', '#137333', '#d93025', '#f9ab00', '#9c27b0', '#00838f', '#e91e63', '#546e7a'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + hash * 31;
  return colors[Math.abs(hash) % colors.length];
}

export default function ManagerEventsPage() {
  const t = useT();
  const tm = (t as any).managerEvents;
  const tet = (t as any).eventTypes;
  const [orders, setOrders] = useState<any[]>([]);
  const [statuses, setStatuses] = useState<any[]>([]);
  const [userId, setUserId] = useState('');
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const pg = usePagination('myEvents');

  useEffect(() => {
    Promise.all([
      fetch('/api/settings/order-statuses').then(r => r.ok ? r.json() : { statuses: [] }),
      fetch('/api/auth/me').then(r => r.ok ? r.json() : null),
    ]).then(([stData, meData]: [any, any]) => {
      setStatuses(stData.statuses || []);
      setUserId(meData?.user?._id || '');
    });
  }, []);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/manager/events?${pg.query}`)
      .then(r => r.ok ? r.json() : { orders: [] })
      .then((evData: any) => {
        setOrders(evData.orders || []);
        setTotal(evData.total ?? 0);
        setLoading(false);
      });
  }, [pg.query]);

  const statusMap = Object.fromEntries(statuses.map((s: any) => [s.name, s]));

  if (loading) {
    return (
      <div className="flex justify-center p-20">
        <div className="w-8 h-8 rounded-full border-[3px] border-g-border border-t-google-blue animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-[900px] mx-auto px-4 py-5 sm:px-6 sm:py-8">
      <div className="mb-5 sm:mb-6">
        <h1 className="text-xl sm:text-2xl font-normal text-g-text m-0">{tm.title}</h1>
        <p className="mt-1 mb-0 text-sm text-g-text-2">
          {tm.count(total)}
        </p>
      </div>

      {orders.length === 0 ? (
        <div className="bg-g-surface rounded-2xl border border-g-border py-12 sm:py-15 px-6 text-center">
          <div className="text-[40px] mb-3">📋</div>
          <p className="text-base text-g-text-2 m-0">{tm.empty}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {orders.map((order: any) => {
            const sc = statusMap[order.status];
            const statusBg = sc?.color ? sc.color + '22' : 'var(--google-bg)';
            const statusFg = sc?.color || 'var(--google-text-secondary)';
            const role = myRole(order, userId, tm.roles);
            const eventTypeLabel = tet[order.eventType] || order.eventType;
            const eventIcon = EVENT_TYPE_ICONS[order.eventType];
            const eventDate = order.eventDate ? format(new Date(order.eventDate), 'dd MMM yyyy') : '—';
            const sizeLabel = order.tableCount ? tm.tablesN(order.tableCount) : tm.guestsN(order.guestCount);
            return (
              <Link
                key={order._id}
                href={`/manager/events/${order._id}`}
                className="no-underline block"
              >
                <div className="bg-g-surface rounded-xl border border-g-border shadow-google-1 p-3 sm:py-4 sm:px-5 transition-shadow hover:shadow-google-2 active:shadow-google-2">
                  {/* Top row: avatar + name/meta + chevron (chevron hidden on mobile) */}
                  <div className="flex items-center gap-3 sm:gap-4">
                    <div
                      className="w-10 h-10 sm:w-[42px] sm:h-[42px] rounded-full flex items-center justify-center text-white font-medium text-base sm:text-[17px] flex-shrink-0"
                      style={{ background: avatarColor(order.clientName) }}
                    >
                      {(order.clientName || '?')[0].toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[15px] font-medium text-g-text mb-0.5 truncate">{order.clientName}</div>
                      {/* On mobile show a compact two-line meta so nothing overflows */}
                      <div className="hidden sm:block text-[13px] text-g-text-2">
                        {eventIcon} {eventTypeLabel}
                        {' · '}
                        {eventDate}
                        {' · '}
                        {sizeLabel}
                      </div>
                      <div className="sm:hidden text-[12px] text-g-text-2 leading-snug">
                        <div className="truncate">{eventIcon} {eventTypeLabel} · {eventDate}</div>
                        <div className="truncate">{sizeLabel}</div>
                      </div>
                    </div>
                    {/* Desktop-only inline badges + chevron */}
                    <span
                      className="hidden sm:inline-flex rounded-full py-1 px-3 text-xs font-semibold flex-shrink-0"
                      style={{ background: statusBg, color: statusFg }}
                    >
                      {sc?.label || order.status}
                    </span>
                    {role && (
                      <span className="hidden sm:inline-flex rounded-full py-1 px-3 text-xs font-semibold flex-shrink-0 bg-google-blue-light text-google-blue">
                        {role}
                      </span>
                    )}
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" className="hidden sm:block flex-shrink-0 text-g-text-3">
                      <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" />
                    </svg>
                  </div>
                  {/* Mobile-only badge row below content */}
                  {(role || sc?.label || order.status) && (
                    <div className="sm:hidden flex flex-wrap gap-2 mt-3 ps-[52px]">
                      <span
                        className="rounded-full py-0.5 px-2.5 text-[11px] font-semibold"
                        style={{ background: statusBg, color: statusFg }}
                      >
                        {sc?.label || order.status}
                      </span>
                      {role && (
                        <span className="rounded-full py-0.5 px-2.5 text-[11px] font-semibold bg-google-blue-light text-google-blue">
                          {role}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <Pagination {...pg.props} total={total} />
    </div>
  );
}
