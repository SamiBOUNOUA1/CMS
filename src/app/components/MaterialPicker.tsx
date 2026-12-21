'use client';

// Shared pieces for picking inventory items as materials:
// used by the event materials list and the material templates settings page.
import { useEffect, useMemo, useState } from 'react';
import Modal from './Modal';
import Drawer from './Drawer';
import { useIsMobile } from '@/lib/useIsMobile';
import { btnFilled, btnOutline } from './FormPrimitives';

const ImgPlaceholder = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <circle cx="8.5" cy="8.5" r="1.5" />
    <path d="M21 15l-5-5L5 21" />
  </svg>
);

const SearchIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
    <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" />
  </svg>
);

export function MaterialImage({ url, name, size, onPreview }: { url?: string; name: string; size: number; onPreview?: (url: string) => void }) {
  if (url) {
    const img = <img src={url} alt={name} className="object-cover rounded-xl border border-g-border block" style={{ width: size, height: size }} />;
    if (!onPreview) return <div className="flex-shrink-0">{img}</div>;
    return (
      <button
        type="button"
        onClick={() => onPreview(url)}
        className="p-0 border-0 bg-transparent cursor-zoom-in flex-shrink-0 rounded-xl focus:outline-none focus:ring-2 focus:ring-google-blue"
        aria-label={`View image of ${name}`}
      >
        {img}
      </button>
    );
  }
  return (
    <div className="rounded-xl bg-g-bg border border-g-border flex items-center justify-center text-g-text-3 flex-shrink-0" style={{ width: size, height: size }}>
      <ImgPlaceholder />
    </div>
  );
}

// Live inventory search; calls onAdd with the picked item. Items in excludeIds are hidden.
export function InventorySearch({
  excludeIds, onAdd, label = 'Add material from inventory', placeholder = 'Search inventory items…',
}: {
  excludeIds: Set<string>;
  onAdd: (item: any) => void;
  label?: string;
  placeholder?: string;
}) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (!search) { setResults([]); return; }
    const handle = setTimeout(() => {
      const params = new URLSearchParams({ search });
      setSearching(true);
      fetch(`/api/inventory/items?${params}`)
        .then(r => r.ok ? r.json() : { items: [] })
        .then((d: any) => setResults(d.items || []))
        .finally(() => setSearching(false));
    }, 250);
    return () => clearTimeout(handle);
  }, [search]);

  const addable = results.filter(r => !excludeIds.has(r._id));

  return (
    <div className="bg-g-surface rounded-2xl border border-g-border shadow-google-1 p-4 mb-4">
      <div className="text-[11px] font-semibold text-g-text-3 uppercase tracking-wide mb-2">{label}</div>
      <div className="relative">
        <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-g-text-3 pointer-events-none"><SearchIcon /></span>
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={placeholder}
          className="w-full py-2.5 ps-11 pe-4 rounded-full border border-g-border text-sm bg-g-bg text-g-text outline-none focus:border-google-blue transition-colors"
        />
      </div>
      {search && (
        <div className="mt-2 max-h-[260px] overflow-y-auto flex flex-col gap-1">
          {searching ? (
            <div className="py-3 text-center text-[13px] text-g-text-3">Searching…</div>
          ) : addable.length === 0 ? (
            <div className="py-3 text-center text-[13px] text-g-text-3">No matching items</div>
          ) : addable.map(item => (
            <button
              key={item._id}
              onClick={() => { onAdd(item); setSearch(''); setResults([]); }}
              className="flex items-center gap-3 p-2 rounded-xl border border-transparent hover:bg-g-bg text-start cursor-pointer bg-transparent"
            >
              <MaterialImage url={item.imageUrl} name={item.name} size={40} />
              <span className="flex-1 min-w-0 text-sm text-g-text truncate">{item.name}</span>
              <span className="text-google-blue text-[13px] font-medium flex-shrink-0">+ Add</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// Quantity stepper (− input +). `step` lets per-guest quantities use decimals.
// `size` bumps touch-target size on mobile ('md' = 44px buttons).
export function QtyStepper({ value, onChange, step = 1, size = 'sm' }: { value: number; onChange: (v: number) => void; step?: number; size?: 'sm' | 'md' }) {
  const round = (v: number) => Math.max(0, Math.round(v * 100) / 100);
  const btnCls = size === 'md'
    ? 'w-11 h-11 sm:w-9 sm:h-9'
    : 'w-8 h-8';
  const inputCls = size === 'md'
    ? 'w-16 text-center py-2 sm:py-1.5 rounded-lg border border-g-border text-sm bg-g-bg text-g-text outline-none focus:border-google-blue'
    : 'w-14 text-center py-1.5 rounded-lg border border-g-border text-sm bg-g-bg text-g-text outline-none focus:border-google-blue';
  return (
    <div className="flex items-center gap-1.5 flex-shrink-0">
      <button type="button" onClick={() => onChange(round(value - step))} className={`${btnCls} rounded-full border border-g-border bg-g-surface text-g-text-2 text-lg leading-none flex items-center justify-center cursor-pointer`}>−</button>
      <input
        type="number"
        value={value}
        step={step}
        onChange={e => onChange(round(Number(e.target.value)))}
        className={inputCls}
        min={0}
      />
      <button type="button" onClick={() => onChange(round(value + step))} className={`${btnCls} rounded-full border border-g-border bg-g-surface text-g-text-2 text-lg leading-none flex items-center justify-center cursor-pointer`}>+</button>
    </div>
  );
}

// Multi-select inventory picker. Renders as a Modal on desktop and a Drawer on mobile.
// New items default to { mode: 'fixed', quantity: 1 } in the caller.
export function BulkInventoryPicker({
  open,
  onClose,
  excludeIds,
  onAddItems,
  title = 'Add materials',
  searchPlaceholder = 'Search inventory items…',
  addedLabel = 'Added',
  allLabel = 'All',
  emptyLabel = 'No matching items',
  searchingLabel = 'Searching…',
  typeToSearchLabel = 'Type to search your inventory',
  addSelectedLabel,
  cancelLabel = 'Cancel',
}: {
  open: boolean;
  onClose: () => void;
  excludeIds: Set<string>;
  onAddItems: (items: any[]) => void;
  title?: string;
  searchPlaceholder?: string;
  addedLabel?: string;
  allLabel?: string;
  emptyLabel?: string;
  searchingLabel?: string;
  typeToSearchLabel?: string;
  addSelectedLabel?: (n: number) => string;
  cancelLabel?: string;
}) {
  const isMobile = useIsMobile(768);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>('');
  const [selected, setSelected] = useState<Record<string, any>>({});

  useEffect(() => {
    if (!open) {
      setSearch('');
      setResults([]);
      setCategoryFilter('');
      setSelected({});
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handle = setTimeout(() => {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      setSearching(true);
      fetch(`/api/inventory/items?${params}`)
        .then(r => r.ok ? r.json() : { items: [] })
        .then((d: any) => setResults(d.items || []))
        .finally(() => setSearching(false));
    }, 250);
    return () => clearTimeout(handle);
  }, [search, open]);

  const categories = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const it of results) {
      const c = it.category;
      if (c && c._id) map.set(String(c._id), { id: String(c._id), name: c.name || '—' });
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [results]);

  const visible = useMemo(() => {
    if (!categoryFilter) return results;
    return results.filter(it => String(it.category?._id || '') === categoryFilter);
  }, [results, categoryFilter]);

  const selectedCount = Object.keys(selected).length;

  const toggle = (item: any) => {
    const id = String(item._id);
    setSelected(s => {
      const next = { ...s };
      if (next[id]) delete next[id];
      else next[id] = item;
      return next;
    });
  };

  const commit = () => {
    const items = Object.values(selected);
    if (items.length === 0) { onClose(); return; }
    onAddItems(items);
    onClose();
  };

  const addBtnLabel = addSelectedLabel ? addSelectedLabel(selectedCount) : `Add ${selectedCount}`;

  const body = (
    <div className="flex flex-col gap-3 h-full min-h-0">
      {/* Search */}
      <div className="relative flex-shrink-0">
        <span className="absolute start-3.5 top-1/2 -translate-y-1/2 text-g-text-3 pointer-events-none"><SearchIcon /></span>
        <input
          autoFocus
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={searchPlaceholder}
          className="w-full py-2.5 ps-11 pe-4 rounded-full border border-g-border text-sm bg-g-bg text-g-text outline-none focus:border-google-blue"
        />
      </div>

      {/* Category chips */}
      {categories.length > 1 && (
        <div className="flex gap-2 overflow-x-auto flex-shrink-0 -mx-1 px-1 pb-1">
          <button
            type="button"
            onClick={() => setCategoryFilter('')}
            className={`flex-shrink-0 py-1.5 px-3 rounded-full border text-[13px] cursor-pointer ${categoryFilter === '' ? 'bg-google-blue text-white border-google-blue' : 'bg-g-surface text-g-text-2 border-g-border'}`}
          >
            {allLabel}
          </button>
          {categories.map(c => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategoryFilter(c.id)}
              className={`flex-shrink-0 py-1.5 px-3 rounded-full border text-[13px] cursor-pointer ${categoryFilter === c.id ? 'bg-google-blue text-white border-google-blue' : 'bg-g-surface text-g-text-2 border-g-border'}`}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}

      {/* Results */}
      <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-1">
        {searching && results.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-g-text-3">{searchingLabel}</div>
        ) : !search && results.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-g-text-3">{typeToSearchLabel}</div>
        ) : visible.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-g-text-3">{emptyLabel}</div>
        ) : visible.map(item => {
          const id = String(item._id);
          const already = excludeIds.has(id);
          const isSelected = !!selected[id];
          return (
            <button
              key={id}
              type="button"
              disabled={already}
              onClick={() => toggle(item)}
              className={`flex items-center gap-3 p-2 rounded-xl border text-start cursor-pointer min-h-[56px] ${already ? 'opacity-60 cursor-not-allowed border-transparent' : isSelected ? 'bg-google-blue-light border-google-blue' : 'border-transparent hover:bg-g-bg bg-transparent'}`}
            >
              {/* Checkbox */}
              <span
                className={`w-5 h-5 rounded border flex items-center justify-center flex-shrink-0 ${isSelected ? 'bg-google-blue border-google-blue' : 'bg-g-surface border-g-border'}`}
                aria-hidden="true"
              >
                {isSelected && (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                )}
              </span>
              <MaterialImage url={item.imageUrl} name={item.name} size={40} />
              <span className="flex-1 min-w-0">
                <span className="block text-sm text-g-text truncate">{item.name}</span>
                <span className="block text-[12px] text-g-text-3 truncate">
                  {item.unit || 'unit'}{item.category?.name ? ` · ${item.category.name}` : ''}
                </span>
              </span>
              {already && (
                <span className="text-[12px] text-g-text-3 flex-shrink-0">{addedLabel}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  const footer = (
    <>
      <button type="button" onClick={onClose} className={btnOutline}>{cancelLabel}</button>
      <button type="button" onClick={commit} disabled={selectedCount === 0} className={btnFilled}>
        {addBtnLabel}
      </button>
    </>
  );

  if (isMobile) {
    return (
      <Drawer open={open} onClose={onClose} title={title} widthCls="w-full" footer={footer}>
        <div className="p-4 h-full flex flex-col">{body}</div>
      </Drawer>
    );
  }
  return (
    <Modal open={open} onClose={onClose} title={title} widthCls="max-w-xl">
      <div className="h-[min(70vh,560px)] flex flex-col">{body}</div>
      <div className="flex justify-end gap-2 mt-4">{footer}</div>
    </Modal>
  );
}

// Turn a template's items into concrete event quantities.
// per_guest → ceil(qty × count), where count is guests, or tables for table-mode
// event types; fixed → qty (rounded up to a whole number).
export function resolveTemplateItems(items: any[], count: number) {
  const guests = Math.max(0, Number(count) || 0);
  // Round off float noise first so e.g. 0.1 × 30 gives 3, not 4
  const ceil = (v: number) => Math.ceil(Math.round(v * 1000) / 1000);
  return items
    .filter(i => i.inventoryItem)
    .map(i => ({
      item: i.inventoryItem,
      quantity: i.mode === 'per_guest'
        ? ceil((Number(i.quantity) || 0) * guests)
        : ceil(Number(i.quantity) || 0),
    }));
}
