'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT } from '@/lib/LanguageContext';
import { SkeletonList } from '@/app/components/Skeleton';
import { WidgetCard, EmptyWidget } from '@/app/components/LandingPrimitives';

interface InventoryItemRow {
  _id: string;
  name: string;
  currentStock?: number;
  minStock?: number;
  unit?: string;
  category?: { name?: string; color?: string } | null;
  warehouse?: { name?: string } | null;
}

export default function LowStockWidget() {
  const t = useT();
  const ti = t.inventoryHome;
  const [items, setItems] = useState<InventoryItemRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/inventory?lowStock=true&page=1&limit=10')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d) setItems(d.items ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <WidgetCard title={ti.lowStock} viewAllHref="/inventory?lowStock=true" viewAllLabel={ti.viewAll}>
      {loading && <SkeletonList rows={3} card={false} />}
      {!loading && items.length === 0 && <EmptyWidget message={ti.noLowStock} />}
      {!loading && items.map(it => (
        <Link
          key={it._id}
          href={`/inventory/${it._id}`}
          className="flex items-center gap-4 bg-g-surface border border-g-border border-s-[3px] border-s-google-red rounded-[10px] px-4 py-3 mb-2 no-underline hover:shadow-google-1 transition-shadow"
        >
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-medium text-g-text truncate">{it.name}</div>
            <div className="text-xs text-g-text-2 font-[Roboto,Arial] truncate mt-0.5">
              {[it.category?.name, it.warehouse?.name].filter(Boolean).join(' · ')}
            </div>
          </div>
          <div className="text-end flex-shrink-0">
            <div className="text-[14px] font-medium text-google-red font-sans">
              {it.currentStock ?? 0} {it.unit ?? ''}
            </div>
            <div className="text-[11px] text-g-text-2 font-[Roboto,Arial] mt-0.5">
              {ti.min}: {it.minStock ?? 0}
            </div>
          </div>
        </Link>
      ))}
    </WidgetCard>
  );
}
