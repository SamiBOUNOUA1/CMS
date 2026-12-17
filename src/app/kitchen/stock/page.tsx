'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useT, useCurrency } from '@/lib/LanguageContext';
import { useUser } from '@/lib/UserContext';
import { formatMoney } from '@/lib/money';
import { useRowLink } from '@/lib/useRowLink';
import Pagination from '@/app/components/Pagination';
import { usePagination } from '@/lib/usePagination';

const PlusIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" />
  </svg>
);

const TrashIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
    <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zm2.46-7.12 1.41-1.41L12 12.59l2.12-2.12 1.41 1.41L13.41 14l2.12 2.12-1.41 1.41L12 15.41l-2.12 2.12-1.41-1.41L10.59 14l-2.13-2.12zM15.5 4l-1-1h-5l-1 1H5v2h14V4z" />
  </svg>
);

const SearchIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M15.5 14h-.79l-.28-.27A6.47 6.47 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" />
  </svg>
);

const ACCENT = '#e37400';

export default function KitchenStockPage() {
  const t = useT();
  const router = useRouter();
  const rowLink = useRowLink();
  const currency = useCurrency();
  const tk = (t as any).kitchenPage.stock;

  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('');
  const [filterLowStock, setFilterLowStock] = useState(false);
  const { user } = useUser();
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 640);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  const [stats, setStats] = useState({ total: 0, lowStock: 0, totalValue: 0 });
  const [reloadKey, setReloadKey] = useState(0);
  const pg = usePagination('kitchenStock', [search, filterCategory, filterLowStock]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (filterCategory) params.set('category', filterCategory);
    if (filterLowStock) params.set('lowStock', 'true');
    setLoading(true);
    fetch(`/api/kitchen/stock?${params}&${pg.query}`)
      .then(r => r.ok ? r.json() : { items: [] })
      .then((d: any) => {
        if (pg.page > (d.totalPages ?? 1)) { pg.setPage(d.totalPages ?? 1); return; }
        setItems(d.items ?? []);
        if (d.stats) setStats(d.stats);
        setLoading(false);
      });
  }, [search, filterCategory, filterLowStock, pg.query, reloadKey]);

  const canManage = user?.permissions?.manage_kitchen;

  const lowStockCount = stats.lowStock;
  const totalValue = stats.totalValue;

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  }

  async function handleDelete() {
    if (!deleteId) return;
    const res = await fetch(`/api/kitchen/stock/${deleteId}`, { method: 'DELETE' });
    setDeleteId(null);
    if (res.status === 409) {
      showToast(tk.deleteInUse);
    } else if (res.ok) {
      setReloadKey(k => k + 1);
      showToast(tk.deleted);
    } else {
      showToast(tk.deleteFailed);
    }
  }

  const fmt = (n: number) => formatMoney(n, currency);

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: isMobile ? '20px 16px' : '32px 24px' }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <h1 style={{ fontSize: isMobile ? 20 : 24, fontWeight: 700, color: 'var(--google-text-primary)', margin: 0 }}>{tk.title}</h1>
        {canManage && (
          <button
            onClick={() => router.push('/kitchen/stock/new')}
            style={{ display: 'flex', alignItems: 'center', gap: 6, background: ACCENT, color: '#fff', border: 'none', borderRadius: 8, padding: '9px 18px', cursor: 'pointer', fontWeight: 600, fontSize: 14, ...(isMobile ? { width: '100%', justifyContent: 'center' } : {}) }}
          >
            <PlusIcon /> {tk.newItem}
          </button>
        )}
      </div>

      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(auto-fit, minmax(160px, 1fr))', gap: isMobile ? 10 : 16, marginBottom: 24 }}>
        {[
          { label: tk.stats.total, value: stats.total, color: ACCENT },
          { label: tk.stats.lowStock, value: lowStockCount, color: '#d93025' },
          { label: tk.stats.totalValue, value: fmt(totalValue), color: '#137333' },
          { label: tk.stats.active, value: stats.total, color: '#1a73e8' },
        ].map(s => (
          <div key={s.label} style={{ background: 'var(--google-surface)', borderRadius: 12, padding: isMobile ? '12px 14px' : '16px 20px', boxShadow: '0 1px 2px rgba(60,64,67,.3)' }}>
            <div style={{ fontSize: isMobile ? 18 : 22, fontWeight: 700, color: s.color }}>{s.value}</div>
            <div style={{ fontSize: isMobile ? 11 : 13, color: 'var(--google-text-secondary)', marginTop: 2 }}>{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 200px', minWidth: 0 }}>
          <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--google-text-secondary)' }}><SearchIcon /></span>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={tk.search}
            style={{ width: '100%', padding: '9px 12px 9px 38px', border: '1px solid var(--google-border)', borderRadius: 8, fontSize: 14, outline: 'none', boxSizing: 'border-box' }}
          />
        </div>
        <select
          value={filterCategory}
          onChange={e => setFilterCategory(e.target.value)}
          style={{ padding: '9px 12px', border: '1px solid var(--google-border)', borderRadius: 8, fontSize: 14, background: 'var(--google-surface)', cursor: 'pointer', flex: isMobile ? '1 1 auto' : '0 0 auto' }}
        >
          <option value="">{tk.allCategories}</option>
          {(['vegetables', 'dairy', 'meat', 'dry', 'spices', 'beverages', 'other'] as const).map(c => (
            <option key={c} value={c}>{tk.categories[c]}</option>
          ))}
        </select>
        <button
          onClick={() => setFilterLowStock(v => !v)}
          style={{
            padding: '9px 16px', borderRadius: 20, fontSize: 13, fontWeight: 600, cursor: 'pointer', border: '1px solid',
            background: filterLowStock ? '#d93025' : '#fff',
            color: filterLowStock ? '#fff' : '#d93025',
            borderColor: '#d93025',
            whiteSpace: 'nowrap',
          }}
        >
          {tk.lowStock}
        </button>
      </div>

      {/* Content */}
      <div style={{ background: 'var(--google-surface)', borderRadius: 12, boxShadow: '0 1px 2px rgba(60,64,67,.3)', overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--google-text-secondary)' }}>{tk.loading}</div>
        ) : items.length === 0 ? (
          <div style={{ padding: 48, textAlign: 'center' }}>
            <div style={{ fontSize: 32, marginBottom: 8 }}>🥄</div>
            <div style={{ fontWeight: 600, color: 'var(--google-text-primary)', marginBottom: 4 }}>{tk.empty.title}</div>
            <div style={{ color: 'var(--google-text-secondary)', fontSize: 14 }}>{tk.empty.body}</div>
          </div>
        ) : isMobile ? (
          /* Mobile card list */
          <div>
            {items.map((item, idx) => {
              const isLow = item.currentStock < item.minStock;
              return (
                <div
                  key={item._id}
                  {...rowLink(`/kitchen/stock/${item._id}`)}
                  style={{
                    padding: '14px 16px',
                    borderBottom: idx < items.length - 1 ? '1px solid var(--google-border)' : 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    background: 'var(--google-surface)',
                    WebkitTapHighlightColor: 'transparent',
                  }}
                >
                  {/* Row 1: name + delete */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <div>
                      <div style={{ fontWeight: 700, color: 'var(--google-text-primary)', fontSize: 15 }}>{item.name}</div>
                      {item.nameAr && <div dir="rtl" lang="ar" style={{ fontSize: 13, color: 'var(--google-text-secondary)', textAlign: 'start' }}>{item.nameAr}</div>}
                    </div>
                    {canManage && (
                      <button
                        onClick={e => { e.stopPropagation(); setDeleteId(item._id); }}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--google-text-secondary)', padding: 4, flexShrink: 0 }}
                      >
                        <TrashIcon />
                      </button>
                    )}
                  </div>
                  {/* Row 2: category badge */}
                  <div>
                    <span style={{ background: 'var(--google-bg)', borderRadius: 12, padding: '3px 10px', fontSize: 12, color: 'var(--google-text-secondary)' }}>
                      {tk.categories[item.category as keyof typeof tk.categories] || item.category}
                    </span>
                    {isLow && (
                      <span style={{ marginInlineStart: 8, background: 'var(--google-red-light)', color: '#d93025', borderRadius: 10, padding: '2px 8px', fontSize: 11, fontWeight: 600 }}>
                        ↓ {tk.lowStock}
                      </span>
                    )}
                  </div>
                  {/* Row 3: stats grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--google-text-secondary)', textTransform: 'uppercase', letterSpacing: 0.3 }}>{tk.table.stock}</div>
                      <div style={{ fontWeight: 700, color: isLow ? '#d93025' : '#202124', fontSize: 14 }}>{item.currentStock} {item.unit}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--google-text-secondary)', textTransform: 'uppercase', letterSpacing: 0.3 }}>{tk.table.minStock}</div>
                      <div style={{ color: 'var(--google-text-secondary)', fontSize: 14 }}>{item.minStock} {item.unit}</div>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--google-text-secondary)', textTransform: 'uppercase', letterSpacing: 0.3 }}>{tk.table.unitCost}</div>
                      <div style={{ color: 'var(--google-text-secondary)', fontSize: 14 }}>{fmt(item.unitCost)}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          /* Desktop table */
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--google-border)' }}>
                {[tk.table.name, tk.table.category, tk.table.unit, tk.table.stock, tk.table.minStock, tk.table.unitCost, ''].map((h, i) => (
                  <th key={i} style={{ padding: '12px 16px', textAlign: 'start', fontSize: 12, fontWeight: 600, color: 'var(--google-text-secondary)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map(item => {
                const isLow = item.currentStock < item.minStock;
                return (
                  <tr className="hover:bg-[var(--google-row-hover)]"
                    key={item._id}
                    {...rowLink(`/kitchen/stock/${item._id}`)}
                    style={{ borderBottom: '1px solid var(--google-border)', cursor: 'pointer' }}
                  >
                    <td style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--google-text-primary)' }}>
                      {item.name}
                      {item.nameAr && <div dir="rtl" lang="ar" style={{ fontSize: 13, fontWeight: 400, color: 'var(--google-text-secondary)', textAlign: 'start' }}>{item.nameAr}</div>}
                    </td>
                    <td style={{ padding: '12px 16px', color: 'var(--google-text-secondary)', fontSize: 13 }}>
                      <span style={{ background: 'var(--google-bg)', borderRadius: 12, padding: '3px 10px', fontSize: 12 }}>
                        {tk.categories[item.category as keyof typeof tk.categories] || item.category}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', color: 'var(--google-text-secondary)' }}>{item.unit}</td>
                    <td style={{ padding: '12px 16px' }}>
                      <span style={{ fontWeight: 700, color: isLow ? '#d93025' : '#202124' }}>{item.currentStock}</span>
                      {isLow && (
                        <span style={{ marginInlineStart: 6, background: 'var(--google-red-light)', color: '#d93025', borderRadius: 10, padding: '2px 8px', fontSize: 11, fontWeight: 600 }}>
                          ↓ {tk.lowStock}
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '12px 16px', color: 'var(--google-text-secondary)' }}>{item.minStock}</td>
                    <td style={{ padding: '12px 16px', color: 'var(--google-text-secondary)' }}>{fmt(item.unitCost)}</td>
                    <td style={{ padding: '12px 16px' }} onClick={e => e.stopPropagation()}>
                      {canManage && (
                        <button
                          onClick={() => setDeleteId(item._id)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--google-text-secondary)', padding: 4 }}
                          title="Delete"
                        >
                          <TrashIcon />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {!loading && <Pagination {...pg.props} total={stats.total} />}

      {/* Delete Dialog */}
      {deleteId && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: 'var(--google-surface)', borderRadius: 16, padding: isMobile ? '24px 20px' : '28px 32px', maxWidth: 380, width: '90%', boxShadow: '0 8px 32px rgba(0,0,0,0.18)' }}>
            <div style={{ fontWeight: 700, fontSize: 18, marginBottom: 12, color: 'var(--google-text-primary)' }}>{tk.deleteDialog.title}</div>
            <div style={{ color: 'var(--google-text-secondary)', marginBottom: 24, fontSize: 14 }}>{tk.deleteDialog.body}</div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
              <button onClick={() => setDeleteId(null)} style={{ padding: '8px 20px', borderRadius: 8, border: '1px solid var(--google-border)', background: 'var(--google-surface)', cursor: 'pointer', fontWeight: 600 }}>{tk.deleteDialog.cancel}</button>
              <button onClick={handleDelete} style={{ padding: '8px 20px', borderRadius: 8, border: 'none', background: '#d93025', color: '#fff', cursor: 'pointer', fontWeight: 600 }}>{tk.deleteDialog.delete}</button>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', background: '#202124', color: '#fff', borderRadius: 8, padding: '12px 24px', fontSize: 14, zIndex: 2000, boxShadow: '0 4px 12px rgba(0,0,0,0.2)', whiteSpace: 'nowrap' }}>
          {toast}
        </div>
      )}
    </div>
  );
}
