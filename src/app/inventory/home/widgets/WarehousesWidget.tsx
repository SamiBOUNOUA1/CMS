'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT } from '@/lib/LanguageContext';
import { SkeletonList } from '@/app/components/Skeleton';
import { WidgetCard, EmptyWidget } from '@/app/components/LandingPrimitives';

interface WarehouseRow {
  _id: string;
  name: string;
  address?: { city?: string; street?: string };
}

export default function WarehousesWidget() {
  const t = useT();
  const ti = t.inventoryHome;
  const [warehouses, setWarehouses] = useState<WarehouseRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/inventory/warehouses?page=1&limit=5&isActive=true')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d) setWarehouses(d.warehouses ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <WidgetCard title={ti.warehouses} viewAllHref="/inventory/warehouses" viewAllLabel={ti.viewAll}>
      {loading && <SkeletonList rows={3} card={false} />}
      {!loading && warehouses.length === 0 && <EmptyWidget message={ti.noWarehouses} />}
      {!loading && warehouses.map(w => (
        <Link
          key={w._id}
          href={`/inventory/warehouses/${w._id}`}
          className="block bg-g-surface border border-g-border rounded-[10px] px-4 py-3 mb-2 no-underline hover:shadow-google-1 transition-shadow"
        >
          <div className="text-[14px] font-medium text-g-text truncate">{w.name}</div>
          {w.address?.city && (
            <div className="text-xs text-g-text-2 font-[Roboto,Arial] truncate mt-0.5">
              {[w.address.street, w.address.city].filter(Boolean).join(' · ')}
            </div>
          )}
        </Link>
      ))}
    </WidgetCard>
  );
}
