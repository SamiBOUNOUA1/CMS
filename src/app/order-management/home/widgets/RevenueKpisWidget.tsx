'use client';

import { useEffect, useState } from 'react';
import { useT, useCurrency } from '@/lib/LanguageContext';
import { formatMoneyOrDash } from '@/lib/money';
import { StatRow, StatTile } from '@/app/components/LandingPrimitives';

interface Kpis {
  revenueThisMonth: number;
  orderCount: number;
  outstanding: number;
}

export default function RevenueKpisWidget() {
  const t = useT();
  const tr = t.reportsPage;
  const currency = useCurrency();
  const [kpis, setKpis] = useState<Kpis | null>(null);

  useEffect(() => {
    fetch('/api/reports?range=12m')
      .then(r => (r.ok ? r.json() : null))
      .then(rep => {
        if (!rep) return;
        const months = rep.revenueByMonth ?? [];
        setKpis({
          revenueThisMonth: months.length ? months[months.length - 1].revenue : 0,
          orderCount: rep.kpis?.orderCount ?? 0,
          outstanding: rep.paymentsSummary?.outstanding ?? 0,
        });
      })
      .catch(() => {});
  }, []);

  if (!kpis) return null;

  return (
    <StatRow>
      <StatTile
        label={tr.home.revenueThisMonth}
        value={formatMoneyOrDash(kpis.revenueThisMonth, currency, 0)}
        color="#1a73e8"
        href="/reports"
      />
      <StatTile
        label={tr.home.orders12m}
        value={kpis.orderCount}
        color="#9334e6"
        href="/reports"
      />
      <StatTile
        label={tr.home.outstanding}
        value={formatMoneyOrDash(kpis.outstanding, currency, 0)}
        color="#d93025"
        href="/reports"
      />
    </StatRow>
  );
}
