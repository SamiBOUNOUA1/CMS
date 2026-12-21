'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT } from '@/lib/LanguageContext';
import { SkeletonList } from '@/app/components/Skeleton';
import { WidgetCard, EmptyWidget } from '@/app/components/LandingPrimitives';

interface StockItemRow {
  _id: string;
  name: string;
  currentStock?: number;
  minStock?: number;
  unit?: string;
}

export default function KitchenLowStockWidget() {
  const t = useT();
  const tk = t.kitchenHome;
  const [items, setItems] = useState<StockItemRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/kitchen/stock?lowStock=true&page=1&limit=10')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d) setItems(d.items ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <WidgetCard title={tk.lowStock} viewAllHref="/kitchen/stock?lowStock=true" viewAllLabel={tk.viewAll}>
      {loading && <SkeletonList rows={3} card={false} />}
      {!loading && items.length === 0 && <EmptyWidget message={tk.noLowStock} />}
      {!loading && items.map(it => (
        <Link
          key={it._id}
          href={`/kitchen/stock/${it._id}`}
          className="flex items-center gap-4 bg-g-surface border border-g-border border-s-[3px] border-s-google-red rounded-[10px] px-4 py-3 mb-2 no-underline hover:shadow-google-1 transition-shadow"
        >
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-medium text-g-text truncate">{it.name}</div>
          </div>
          <div className="text-end flex-shrink-0">
            <div className="text-[14px] font-medium text-google-red font-sans">
              {it.currentStock ?? 0} {it.unit ?? ''}
            </div>
            <div className="text-[11px] text-g-text-2 font-[Roboto,Arial] mt-0.5">
              {tk.min}: {it.minStock ?? 0}
            </div>
          </div>
        </Link>
      ))}
    </WidgetCard>
  );
}
