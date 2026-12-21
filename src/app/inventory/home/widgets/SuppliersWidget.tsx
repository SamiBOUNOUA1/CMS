'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT } from '@/lib/LanguageContext';
import { SkeletonList } from '@/app/components/Skeleton';
import { WidgetCard, EmptyWidget } from '@/app/components/LandingPrimitives';

interface SupplierRow {
  _id: string;
  name: string;
  contactPerson?: string;
  email?: string;
}

export default function SuppliersWidget() {
  const t = useT();
  const ti = t.inventoryHome;
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/inventory/suppliers?page=1&limit=5&isActive=true')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d) setSuppliers(d.suppliers ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <WidgetCard title={ti.suppliers} viewAllHref="/inventory/suppliers" viewAllLabel={ti.viewAll}>
      {loading && <SkeletonList rows={3} card={false} />}
      {!loading && suppliers.length === 0 && <EmptyWidget message={ti.noSuppliers} />}
      {!loading && suppliers.map(s => (
        <Link
          key={s._id}
          href={`/inventory/suppliers/${s._id}`}
          className="block bg-g-surface border border-g-border rounded-[10px] px-4 py-3 mb-2 no-underline hover:shadow-google-1 transition-shadow"
        >
          <div className="text-[14px] font-medium text-g-text truncate">{s.name}</div>
          <div className="text-xs text-g-text-2 font-[Roboto,Arial] truncate mt-0.5">
            {[s.contactPerson, s.email].filter(Boolean).join(' · ')}
          </div>
        </Link>
      ))}
    </WidgetCard>
  );
}
