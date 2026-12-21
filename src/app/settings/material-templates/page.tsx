'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useT } from '@/lib/LanguageContext';
import { useIsMobile } from '@/lib/useIsMobile';
import { btnFilled, btnOutline, FormInput, Field } from '@/app/components/FormPrimitives';
import { MaterialImage, QtyStepper, BulkInventoryPicker, resolveTemplateItems } from '@/app/components/MaterialPicker';
import Drawer from '@/app/components/Drawer';
import { ConfirmDialog } from '@/app/components/Modal';

type Mode = 'fixed' | 'per_guest';

interface TemplateItem {
  inventoryItem: {
    _id: string;
    name: string;
    imageUrl?: string;
    unit?: string;
    category?: { _id: string; name: string; color?: string } | null;
  };
  mode: Mode;
  quantity: number;
}

interface Template {
  _id: string;
  name: string;
  description?: string;
  items: TemplateItem[];
}

interface Draft {
  _id?: string;
  name: string;
  description: string;
  items: TemplateItem[];
}

const UNCATEGORIZED_KEY = '__uncategorized__';

export default function MaterialTemplatesSettingsPage() {
  const t = useT();
  const tm = t.materialTemplatesSettings;
  const isMobile = useIsMobile(768);

  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [notification, setNotification] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);
  const [listSearch, setListSearch] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [previewGuests, setPreviewGuests] = useState<number>(50);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [kebabFor, setKebabFor] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Template | null>(null);
  const [deleting, setDeleting] = useState(false);
  const kebabRef = useRef<HTMLDivElement>(null);

  const notify = (msg: string, type: 'success' | 'error' = 'success') => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 2800);
  };

  const load = async () => {
    const res = await fetch('/api/material-templates', { cache: 'no-store' });
    const data = res.ok ? await res.json() : { templates: [] };
    setTemplates(data.templates || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!kebabFor) return;
    const onDown = (e: MouseEvent) => {
      if (kebabRef.current && !kebabRef.current.contains(e.target as Node)) setKebabFor(null);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [kebabFor]);

  const startNew = () => { setDraft({ name: '', description: '', items: [] }); setCollapsedGroups({}); };
  const startEdit = (tpl: Template) => {
    setDraft({
      _id: tpl._id,
      name: tpl.name,
      description: tpl.description || '',
      items: tpl.items.map(i => ({ ...i, mode: i.mode || 'fixed' })),
    });
    setCollapsedGroups({});
    setKebabFor(null);
  };
  const duplicate = (tpl: Template) => {
    setDraft({
      name: `${tpl.name} ${tm.copySuffix}`,
      description: tpl.description || '',
      items: tpl.items.map(i => ({ ...i, mode: i.mode || 'fixed' })),
    });
    setCollapsedGroups({});
    setKebabFor(null);
  };

  const updateItem = (itemId: string, patch: Partial<TemplateItem>) =>
    setDraft(d => d && ({ ...d, items: d.items.map(i => i.inventoryItem._id === itemId ? { ...i, ...patch } : i) }));

  const removeItem = (itemId: string) =>
    setDraft(d => d && ({ ...d, items: d.items.filter(i => i.inventoryItem._id !== itemId) }));

  const addBulk = (items: any[]) =>
    setDraft(d => {
      if (!d) return d;
      const existing = new Set(d.items.map(i => i.inventoryItem._id));
      const fresh = items
        .filter(it => !existing.has(String(it._id)))
        .map(it => ({ inventoryItem: it, mode: 'fixed' as Mode, quantity: 1 }));
      return { ...d, items: [...d.items, ...fresh] };
    });

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) { notify(tm.nameRequired, 'error'); return; }
    setSaving(true);
    const body = JSON.stringify({
      name: draft.name,
      description: draft.description,
      items: draft.items.map(i => ({ inventoryItem: i.inventoryItem._id, mode: i.mode, quantity: i.quantity })),
    });
    const res = await fetch(draft._id ? `/api/material-templates/${draft._id}` : '/api/material-templates', {
      method: draft._id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    setSaving(false);
    if (res.ok) {
      setDraft(null);
      notify(tm.saved);
      load();
    } else {
      notify(tm.error, 'error');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const res = await fetch(`/api/material-templates/${deleteTarget._id}`, { method: 'DELETE' });
    setDeleting(false);
    if (res.ok) {
      if (draft?._id === deleteTarget._id) setDraft(null);
      setDeleteTarget(null);
      notify(tm.deleted);
      load();
    } else {
      notify(tm.error, 'error');
    }
  };

  const filtered = useMemo(() => {
    const q = listSearch.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(tpl =>
      tpl.name.toLowerCase().includes(q) ||
      (tpl.description || '').toLowerCase().includes(q)
    );
  }, [templates, listSearch]);

  // Live scaling preview — map by inventory id
  const hasPerGuest = draft?.items.some(i => i.mode === 'per_guest') ?? false;
  const resolvedById = useMemo(() => {
    if (!draft || !hasPerGuest) return new Map<string, number>();
    const resolved = resolveTemplateItems(draft.items, previewGuests);
    const map = new Map<string, number>();
    for (const r of resolved) map.set(String(r.item._id), r.quantity);
    return map;
  }, [draft, previewGuests, hasPerGuest]);

  // Group items by inventory category
  const groupedItems = useMemo(() => {
    if (!draft) return [] as Array<{ key: string; name: string; items: TemplateItem[] }>;
    const groups = new Map<string, { key: string; name: string; items: TemplateItem[] }>();
    for (const it of draft.items) {
      const cat = it.inventoryItem.category;
      const key = cat?._id ? String(cat._id) : UNCATEGORIZED_KEY;
      const name = cat?.name || tm.uncategorized;
      if (!groups.has(key)) groups.set(key, { key, name, items: [] });
      groups.get(key)!.items.push(it);
    }
    const arr = Array.from(groups.values());
    arr.sort((a, b) => {
      if (a.key === UNCATEGORIZED_KEY) return 1;
      if (b.key === UNCATEGORIZED_KEY) return -1;
      return a.name.localeCompare(b.name);
    });
    return arr;
  }, [draft, tm.uncategorized]);

  const excludeIds = useMemo(
    () => new Set(draft?.items.map(i => i.inventoryItem._id) ?? []),
    [draft]
  );

  // ── Editor ─────────────────────────────────────────────────────────────────
  const Editor = (
    <div className="flex flex-col h-full min-h-0">
      {/* Form header */}
      <div className="flex flex-col gap-3 p-4 sm:p-6">
        <Field label={tm.nameLabel}>
          <FormInput
            autoFocus
            value={draft?.name ?? ''}
            onChange={e => setDraft(d => d && ({ ...d, name: e.target.value }))}
            placeholder={tm.namePlaceholder}
          />
        </Field>
        <Field label={tm.descriptionLabel}>
          <FormInput
            value={draft?.description ?? ''}
            onChange={e => setDraft(d => d && ({ ...d, description: e.target.value }))}
            placeholder={tm.descriptionPlaceholder}
          />
        </Field>

        {/* Scaling preview — only when per-guest items exist */}
        {hasPerGuest && (
          <div className="flex items-center gap-3 p-3 bg-g-bg rounded-xl border border-g-border">
            <span className="text-[13px] text-g-text-2 flex-shrink-0">{tm.previewLabel}</span>
            <input
              type="number"
              min={0}
              value={previewGuests}
              onChange={e => setPreviewGuests(Math.max(0, Number(e.target.value) || 0))}
              className="w-20 py-1.5 px-2.5 rounded-lg border border-g-border text-sm bg-g-surface text-g-text outline-none focus:border-google-blue"
            />
            <span className="text-[13px] text-g-text-2">{tm.previewSuffix}</span>
          </div>
        )}
      </div>

      {/* Items header */}
      <div className="flex items-center justify-between gap-3 px-4 sm:px-6 pb-3 flex-wrap">
        <div className="text-[11px] font-semibold text-g-text-2 uppercase tracking-wider">
          {tm.itemsCount(draft?.items.length ?? 0)}
        </div>
        <button type="button" onClick={() => setBulkOpen(true)} className={btnOutline}>
          {tm.addMaterials}
        </button>
      </div>

      {/* Items list */}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 pb-4">
        {draft && draft.items.length === 0 ? (
          <div className="bg-g-surface rounded-2xl border border-dashed border-g-border py-10 px-6 text-center">
            <p className="text-sm text-g-text-2 m-0 mb-3">{tm.noItemsBulk}</p>
            <button type="button" onClick={() => setBulkOpen(true)} className={btnFilled}>
              {tm.addMaterials}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {groupedItems.map(group => {
              const collapsed = !!collapsedGroups[group.key];
              return (
                <div key={group.key} className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => setCollapsedGroups(c => ({ ...c, [group.key]: !c[group.key] }))}
                    className="flex items-center justify-between gap-2 py-2 px-1 bg-transparent border-none cursor-pointer text-start"
                  >
                    <span className="flex items-center gap-2">
                      <svg
                        width="14" height="14" viewBox="0 0 24 24" fill="currentColor"
                        className="text-g-text-3"
                        style={{ transition: 'transform 0.15s', transform: collapsed ? 'rotate(0deg)' : 'rotate(90deg)' }}
                      >
                        <path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" />
                      </svg>
                      <span className="text-[13px] font-medium text-g-text">{group.name}</span>
                      <span className="text-[12px] text-g-text-3">· {group.items.length}</span>
                    </span>
                  </button>
                  {!collapsed && (
                    <div className="flex flex-col gap-2.5">
                      {group.items.map(i => {
                        const id = i.inventoryItem._id;
                        const perGuest = i.mode === 'per_guest';
                        const resolved = resolvedById.get(id);
                        return (
                          <div
                            key={id}
                            className="bg-g-surface rounded-2xl border border-g-border shadow-google-1 p-3 flex flex-col sm:flex-row sm:items-center gap-3"
                          >
                            <div className="flex items-start gap-3 flex-1 min-w-0">
                              <MaterialImage url={i.inventoryItem.imageUrl} name={i.inventoryItem.name} size={56} />
                              <div className="flex-1 min-w-0">
                                <div className="font-medium text-g-text text-sm leading-snug">{i.inventoryItem.name}</div>
                                <div className="text-[12px] text-g-text-3 mt-0.5">
                                  {i.inventoryItem.unit || 'unit'}
                                  {perGuest && resolved !== undefined && (
                                    <> · {tm.scaledTo(resolved, i.inventoryItem.unit || '')}</>
                                  )}
                                </div>
                              </div>
                              <button
                                onClick={() => removeItem(id)}
                                className="flex-shrink-0 w-10 h-10 rounded-full text-g-text-3 hover:text-google-red hover:bg-g-bg border-none bg-transparent cursor-pointer flex items-center justify-center"
                                aria-label={tm.delete}
                              >
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z" /></svg>
                              </button>
                            </div>
                            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap sm:ms-16 md:ms-0">
                              <div className="flex rounded-full border border-g-border overflow-hidden flex-shrink-0 text-[12px]">
                                {(['fixed', 'per_guest'] as Mode[]).map(m => (
                                  <button
                                    key={m}
                                    type="button"
                                    onClick={() => updateItem(id, { mode: m, quantity: m === 'fixed' ? Math.max(1, Math.ceil(i.quantity)) : i.quantity })}
                                    className="min-h-11 sm:min-h-9 px-4 border-none cursor-pointer"
                                    style={{
                                      background: i.mode === m ? '#1a73e8' : 'transparent',
                                      color: i.mode === m ? '#fff' : 'var(--google-text-secondary)',
                                    }}
                                  >
                                    {m === 'fixed' ? tm.fixed : tm.perGuest}
                                  </button>
                                ))}
                              </div>
                              <QtyStepper
                                value={i.quantity}
                                step={perGuest ? 0.1 : 1}
                                size="md"
                                onChange={v => updateItem(id, { quantity: perGuest ? v : Math.round(v) })}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Action bar (always present at the bottom of the editor area) */}
      <div
        className="flex items-center justify-end gap-2.5 px-4 sm:px-6 py-3 border-t border-g-border bg-g-surface flex-shrink-0"
        style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}
      >
        <button onClick={() => setDraft(null)} disabled={saving} className={btnOutline}>{tm.cancel}</button>
        <button onClick={save} disabled={saving || !draft?.name.trim()} className={btnFilled}>
          {saving ? tm.saving : tm.save}
        </button>
      </div>
    </div>
  );

  // ── List column ────────────────────────────────────────────────────────────
  const ListColumn = (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="absolute start-3 top-1/2 -translate-y-1/2 text-g-text-3 pointer-events-none">
          <path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" />
        </svg>
        <input
          value={listSearch}
          onChange={e => setListSearch(e.target.value)}
          placeholder={tm.searchTemplates}
          className="w-full py-2 ps-9 pe-3 rounded-full border border-g-border text-sm bg-g-bg text-g-text outline-none focus:border-google-blue"
        />
      </div>

      <div className="bg-g-surface border border-g-border rounded-2xl overflow-hidden shadow-google-1">
        {loading ? (
          <div className="p-10 text-center text-g-text-3 text-sm">{tm.loading}</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-g-text-3 text-sm">{tm.empty}</div>
        ) : filtered.map((tpl, idx) => {
          const active = draft?._id === tpl._id;
          return (
            <div
              key={tpl._id}
              className="relative"
              style={{ borderTop: idx > 0 ? '1px solid var(--google-border)' : undefined }}
            >
              <button
                onClick={() => startEdit(tpl)}
                className={`w-full text-start flex items-center gap-3 p-4 min-h-[56px] cursor-pointer border-none ${active ? 'bg-google-blue-light' : 'bg-transparent hover:bg-g-bg'}`}
                style={{ borderInlineStart: active ? '3px solid #1a73e8' : '3px solid transparent' }}
              >
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-g-text text-sm truncate">{tpl.name}</div>
                  <div className="text-[12px] text-g-text-2 mt-0.5 truncate">
                    {tm.items(tpl.items.length)}{tpl.description ? ` · ${tpl.description}` : ''}
                  </div>
                </div>
              </button>
              <div
                ref={kebabFor === tpl._id ? kebabRef : undefined}
                className="absolute end-2 top-1/2 -translate-y-1/2"
              >
                <button
                  onClick={e => { e.stopPropagation(); setKebabFor(kebabFor === tpl._id ? null : tpl._id); }}
                  className="w-10 h-10 rounded-full flex items-center justify-center text-g-text-3 hover:text-g-text hover:bg-g-bg border-none bg-transparent cursor-pointer"
                  aria-label="More actions"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z" /></svg>
                </button>
                {kebabFor === tpl._id && (
                  <div className="absolute end-0 top-full mt-1 bg-g-surface border border-g-border rounded-xl shadow-google-2 py-1 min-w-[160px] z-10">
                    <button
                      onClick={() => startEdit(tpl)}
                      className="w-full text-start px-4 py-2 text-sm text-g-text hover:bg-g-bg border-none bg-transparent cursor-pointer"
                    >
                      {tm.edit}
                    </button>
                    <button
                      onClick={() => duplicate(tpl)}
                      className="w-full text-start px-4 py-2 text-sm text-g-text hover:bg-g-bg border-none bg-transparent cursor-pointer"
                    >
                      {tm.duplicate}
                    </button>
                    <button
                      onClick={() => { setDeleteTarget(tpl); setKebabFor(null); }}
                      className="w-full text-start px-4 py-2 text-sm text-google-red hover:bg-g-bg border-none bg-transparent cursor-pointer"
                    >
                      {tm.delete}
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div>
      {notification && (
        <div
          className="fixed bottom-6 left-1/2 -translate-x-1/2 text-white py-3 px-6 rounded-lg text-sm shadow-google-2 z-[1000] max-w-[90vw] text-center"
          style={{
            background: notification.type === 'error' ? '#d93025' : '#137333',
            paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
          }}
        >
          {notification.msg}
        </div>
      )}

      <div className="mb-6 flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-xl font-medium text-g-text m-0 mb-1">{tm.title}</h2>
          <p className="text-[13px] text-g-text-2 m-0">{tm.subtitle}</p>
        </div>
        <button onClick={startNew} className={btnFilled}>+ {tm.addNew}</button>
      </div>

      {/* Split-pane on md+, list only on mobile (editor opens in a Drawer) */}
      <div className="md:flex md:gap-6 md:items-start">
        <div className="md:w-80 lg:w-[340px] md:flex-shrink-0 md:sticky md:top-4">
          {ListColumn}
        </div>

        {/* Desktop editor panel */}
        <div className="hidden md:flex md:flex-1 md:min-w-0 bg-g-surface border border-g-border rounded-2xl shadow-google-1 overflow-hidden" style={{ maxHeight: 'calc(100vh - 160px)' }}>
          {draft ? (
            <div className="w-full flex flex-col min-h-0" style={{ maxHeight: 'calc(100vh - 160px)' }}>
              <div className="flex items-center justify-between px-6 py-4 border-b border-g-border flex-shrink-0">
                <h3 className="text-base font-medium text-g-text m-0">
                  {draft._id ? tm.editTemplateTitle : tm.newTemplateTitle}
                </h3>
              </div>
              {Editor}
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center p-10 text-center text-sm text-g-text-3">
              {tm.selectOrCreate}
            </div>
          )}
        </div>
      </div>

      {/* Mobile editor Drawer */}
      {isMobile && draft && (
        <Drawer
          open={!!draft}
          onClose={() => { if (!saving) setDraft(null); }}
          title={draft._id ? tm.editTemplateTitle : tm.newTemplateTitle}
          widthCls="w-full"
        >
          {Editor}
        </Drawer>
      )}

      {/* Bulk picker */}
      {draft && (
        <BulkInventoryPicker
          open={bulkOpen}
          onClose={() => setBulkOpen(false)}
          excludeIds={excludeIds}
          onAddItems={addBulk}
          title={tm.bulkPickerTitle}
          searchPlaceholder={tm.bulkPickerSearch}
          allLabel={tm.bulkPickerAll}
          addedLabel={tm.bulkPickerAdded}
          emptyLabel={tm.bulkPickerEmpty}
          searchingLabel={tm.bulkPickerSearching}
          typeToSearchLabel={tm.bulkPickerTypeToSearch}
          addSelectedLabel={tm.addSelected}
          cancelLabel={tm.cancel}
        />
      )}

      {/* Delete confirm */}
      <ConfirmDialog
        open={!!deleteTarget}
        title={tm.deleteTitle}
        body={deleteTarget ? tm.deleteConfirm(deleteTarget.name) : ''}
        confirmLabel={tm.delete}
        cancelLabel={tm.cancel}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        busy={deleting}
        danger
      />
    </div>
  );
}
