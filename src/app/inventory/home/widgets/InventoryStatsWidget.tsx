'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/lib/LanguageContext';
import { StatRow, StatTile } from '@/app/components/LandingPrimitives';

interface Stats {
  total: number;
  lowStock: number;
}

export default function InventoryStatsWidget() {
  const t = useT();
  const ti = t.inventoryHome;
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    // One paged fetch gives us both the total count and the lowStockCount
    // without loading the full list.
    fetch('/api/inventory?page=1&limit=1')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!d) return;
        setStats({ total: d.total ?? 0, lowStock: d.lowStockCount ?? 0 });
      })
      .catch(() => {});
  }, []);

  if (!stats) return null;

  return (
    <StatRow>
      <StatTile
        label={ti.totalItems}
        value={stats.total}
        color="#137333"
        href="/inventory"
      />
      <StatTile
        label={ti.lowStockItems}
        value={stats.lowStock}
        color={stats.lowStock > 0 ? '#d93025' : '#137333'}
        href="/inventory?lowStock=true"
      />
    </StatRow>
  );
}
