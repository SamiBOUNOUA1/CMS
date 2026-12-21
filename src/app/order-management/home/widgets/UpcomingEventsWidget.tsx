'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT } from '@/lib/LanguageContext';
import { useUser } from '@/lib/UserContext';
import { format } from '@/lib/dateFormat';
import { SkeletonList } from '@/app/components/Skeleton';
import { WidgetCard, EmptyWidget } from '@/app/components/LandingPrimitives';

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

function dayLabel(iso: string, todayLabel: string, tomorrowLabel: string): string {
  const d = new Date(iso);
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const startOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((startOfDay - startOfToday) / 86400000);
  if (diff === 0) return todayLabel;
  if (diff === 1) return tomorrowLabel;
  return format(d, 'EEE d MMM');
}

export default function UpcomingEventsWidget() {
  const t = useT();
  const tp = t.homePage;
  const { perms } = useUser();
  const [events, setEvents] = useState<UpcomingEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/home/upcoming-events?day=${format(new Date(), 'yyyy-MM-dd')}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d) setEvents([...(d.ongoing ?? []), ...(d.events ?? [])].slice(0, 5));
      })
      .finally(() => setLoading(false));
  }, []);

  const eventHref = (ev: UpcomingEvent) => {
    if (perms.view_orders) return `/orders/${ev._id}`;
    if (ev.assigned) return `/manager/events/${ev._id}`;
    return '/calendar';
  };

  const viewAll = perms.view_calendar ? '/calendar' : '/my-calendar';

  return (
    <WidgetCard title={tp.upcomingEvents} viewAllHref={viewAll} viewAllLabel={tp.viewCalendar}>
      {loading && <SkeletonList rows={3} card={false} />}
      {!loading && events.length === 0 && <EmptyWidget message={tp.noUpcomingEvents} />}
      {!loading && events.map(ev => (
        <Link
          key={ev._id}
          href={eventHref(ev)}
          className="flex items-center gap-4 flex-wrap sm:flex-nowrap bg-g-surface border border-g-border rounded-[10px] px-4 py-3 mb-2 no-underline hover:shadow-google-1 transition-shadow"
        >
          <div className="w-[92px] flex-shrink-0">
            <div className="text-[13px] font-medium text-g-text font-sans">
              {dayLabel(ev.eventDate, tp.today, tp.tomorrow)}
            </div>
            {ev.startTime && (
              <div className="text-xs text-g-text-2 font-[Roboto,Arial] mt-0.5">{ev.startTime}</div>
            )}
          </div>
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
    </WidgetCard>
  );
}
