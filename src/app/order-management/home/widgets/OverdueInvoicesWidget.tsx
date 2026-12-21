'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useT, useCurrency } from '@/lib/LanguageContext';
import { format } from '@/lib/dateFormat';
import { formatMoneyOrDash } from '@/lib/money';
import { SkeletonList } from '@/app/components/Skeleton';
import { WidgetCard, EmptyWidget } from '@/app/components/LandingPrimitives';

interface InvoiceRow {
  _id: string;
  invoiceNumber: string;
  issuedDate: string;
  dueDate?: string;
  status: string;
  totalTTC: number;
  balanceDue: number;
  currency?: string;
  buyer?: { name?: string; legalName?: string };
}

export default function OverdueInvoicesWidget() {
  const t = useT();
  const to = t.orderManagementHome;
  const defaultCurrency = useCurrency();
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // The invoices API has no overdue flag; it filters by status. Grab open
    // invoices and keep the ones with an outstanding balance past due.
    Promise.all([
      fetch('/api/invoices?status=issued&limit=25').then(r => (r.ok ? r.json() : null)),
      fetch('/api/invoices?status=partially_paid&limit=25').then(r => (r.ok ? r.json() : null)),
    ])
      .then(([a, b]) => {
        const now = Date.now();
        const all: InvoiceRow[] = [...(a?.invoices ?? []), ...(b?.invoices ?? [])];
        const overdue = all
          .filter(inv => inv.balanceDue > 0)
          .filter(inv => inv.dueDate && new Date(inv.dueDate).getTime() < now)
          .sort((x, y) => new Date(x.dueDate!).getTime() - new Date(y.dueDate!).getTime())
          .slice(0, 5);
        setInvoices(overdue);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <WidgetCard title={to.overdueInvoices} viewAllHref="/invoices" viewAllLabel={to.viewAll}>
      {loading && <SkeletonList rows={3} card={false} />}
      {!loading && invoices.length === 0 && <EmptyWidget message={to.noOverdueInvoices} />}
      {!loading && invoices.map(inv => (
        <Link
          key={inv._id}
          href={`/invoices/${inv._id}`}
          className="flex items-center gap-4 bg-g-surface border border-g-border border-s-[3px] border-s-google-red rounded-[10px] px-4 py-3 mb-2 no-underline hover:shadow-google-1 transition-shadow"
        >
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-medium text-g-text truncate">
              {inv.invoiceNumber} · {inv.buyer?.name ?? inv.buyer?.legalName ?? ''}
            </div>
            <div className="text-xs text-g-text-2 font-[Roboto,Arial] truncate mt-0.5">
              {inv.dueDate ? `${to.due} ${format(new Date(inv.dueDate), 'dd MMM yyyy')}` : ''}
            </div>
          </div>
          <div className="text-end flex-shrink-0">
            <div className="text-[14px] font-medium text-google-red font-sans">
              {formatMoneyOrDash(inv.balanceDue, inv.currency ?? defaultCurrency, 0)}
            </div>
          </div>
        </Link>
      ))}
    </WidgetCard>
  );
}
