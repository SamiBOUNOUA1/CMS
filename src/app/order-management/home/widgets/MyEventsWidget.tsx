'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT } from '@/lib/LanguageContext';
import { format } from '@/lib/dateFormat';
import { SkeletonList } from '@/app/components/Skeleton';
import { WidgetCard, EmptyWidget } from '@/app/components/LandingPrimitives';

interface MyEvent {
  _id: string;
  clientName: string;
  eventDate?: string;
  eventType?: string;
  startTime?: string;
  eventLocation?: string;
  guestCount?: number;
  tableCount?: number;
}

export default function MyEventsWidget() {
  const t = useT();
  const to = t.orderManagementHome;
  const tp = t.homePage;
  const [events, setEvents] = useState<MyEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/manager/events?limit=5')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d) setEvents((d.orders ?? []).slice(0, 5));
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <WidgetCard title={to.myEvents} viewAllHref="/manager/events" viewAllLabel={to.viewAll}>
      {loading && <SkeletonList rows={3} card={false} />}
      {!loading && events.length === 0 && <EmptyWidget message={to.noMyEvents} />}
      {!loading && events.map(ev => (
        <Link
          key={ev._id}
          href={`/manager/events/${ev._id}`}
          className="block bg-g-surface border border-g-border rounded-[10px] px-4 py-3 mb-2 no-underline hover:shadow-google-1 transition-shadow"
        >
          <div className="text-[14px] font-medium text-g-text truncate">{ev.clientName}</div>
          <div className="text-xs text-g-text-2 font-[Roboto,Arial] truncate mt-0.5">
            {[
              ev.eventDate ? format(new Date(ev.eventDate), 'dd MMM yyyy') : null,
              ev.startTime,
              ev.eventType,
              ev.tableCount ? tp.tables(ev.tableCount) : (ev.guestCount ? tp.guests(ev.guestCount) : null),
              ev.eventLocation,
            ].filter(Boolean).join(' · ')}
          </div>
        </Link>
      ))}
    </WidgetCard>
  );
}
