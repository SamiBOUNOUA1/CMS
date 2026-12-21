'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT, useCurrency } from '@/lib/LanguageContext';
import { format } from '@/lib/dateFormat';
import { formatMoneyOrDash } from '@/lib/money';
import { SkeletonList } from '@/app/components/Skeleton';
import { WidgetCard, EmptyWidget } from '@/app/components/LandingPrimitives';

interface OrderRow {
  _id: string;
  clientName: string;
  eventType?: string;
  eventDate?: string;
  totalAmount?: number;
  paymentStatus?: string;
  status?: string;
  createdAt: string;
}

const PAYMENT_COLOR: Record<string, string> = {
  'unpaid': '#d93025',
  'partially-paid': '#f9ab00',
  'fully-paid': '#137333',
};

export default function RecentOrdersWidget() {
  const t = useT();
  const to = t.orderManagementHome;
  const currency = useCurrency();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/orders?limit=5&sort=date')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d) setOrders(d.orders ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <WidgetCard title={to.recentOrders} viewAllHref="/orders" viewAllLabel={to.viewAll}>
      {loading && <SkeletonList rows={3} card={false} />}
      {!loading && orders.length === 0 && <EmptyWidget message={to.noRecentOrders} />}
      {!loading && orders.map(o => (
        <Link
          key={o._id}
          href={`/orders/${o._id}`}
          className="flex items-center gap-4 bg-g-surface border border-g-border rounded-[10px] px-4 py-3 mb-2 no-underline hover:shadow-google-1 transition-shadow"
        >
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-medium text-g-text truncate">{o.clientName}</div>
            <div className="text-xs text-g-text-2 font-[Roboto,Arial] truncate mt-0.5">
              {[
                o.eventType,
                o.eventDate ? format(new Date(o.eventDate), 'dd MMM yyyy') : null,
              ].filter(Boolean).join(' · ')}
            </div>
          </div>
          <div className="text-end flex-shrink-0">
            <div className="text-[14px] font-medium text-g-text font-sans">
              {formatMoneyOrDash(o.totalAmount, currency, 0)}
            </div>
            {o.paymentStatus && (
              <div
                className="text-[11px] font-medium mt-0.5"
                style={{ color: PAYMENT_COLOR[o.paymentStatus] ?? 'var(--google-text-secondary)' }}
              >
                {to.paymentStatus?.[o.paymentStatus] ?? o.paymentStatus}
              </div>
            )}
          </div>
        </Link>
      ))}
    </WidgetCard>
  );
}
