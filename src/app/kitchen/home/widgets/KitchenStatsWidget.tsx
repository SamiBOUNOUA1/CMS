'use client';

import { useEffect, useState } from 'react';
import { useT, useCurrency } from '@/lib/LanguageContext';
import { formatMoneyOrDash } from '@/lib/money';
import { StatRow, StatTile } from '@/app/components/LandingPrimitives';

interface Stats {
  total: number;
  lowStock: number;
  totalValue: number;
}

export default function KitchenStatsWidget() {
  const t = useT();
  const tk = t.kitchenHome;
  const currency = useCurrency();
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    // The paged stock endpoint returns aggregate stats alongside the list.
    fetch('/api/kitchen/stock?page=1&limit=1')
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (!d?.stats) return;
        setStats(d.stats);
      })
      .catch(() => {});
  }, []);

  if (!stats) return null;

  return (
    <StatRow>
      <StatTile label={tk.totalItems} value={stats.total} color="#e37400" href="/kitchen/stock" />
      <StatTile
        label={tk.lowStockItems}
        value={stats.lowStock}
        color={stats.lowStock > 0 ? '#d93025' : '#137333'}
        href="/kitchen/stock?lowStock=true"
      />
      <StatTile
        label={tk.totalValue}
        value={formatMoneyOrDash(stats.totalValue, currency, 0)}
        color="#1a73e8"
        href="/kitchen/stock"
      />
    </StatRow>
  );
}
