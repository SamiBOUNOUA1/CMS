'use client';

import { useMemo, useState } from 'react';
import { useRowLink } from '@/lib/useRowLink';
import { ScopeBadge, fmtCount, inputCls, useCatalog } from './shared';

type ScopeFilter = '' | 'tenant' | 'platform';

// Object Manager: every data object (Mongoose model) in the app, read-only.
export default function SchemaPage() {
  const { objects, error } = useCatalog();
  const [q, setQ] = useState('');
  const [scope, setScope] = useState<ScopeFilter>('');
  const rowLink = useRowLink();

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (objects ?? []).filter(o =>
      (!scope || o.scope === scope) &&
      (!s || o.name.toLowerCase().includes(s) || o.label.toLowerCase().includes(s) || o.collection.includes(s)
        || o.fields.some(f => f.path.toLowerCase().includes(s))),
    );
  }, [objects, q, scope]);

  const totals = useMemo(() => {
    const list = objects ?? [];
    return {
      objects: list.length,
      tenant: list.filter(o => o.scope === 'tenant').length,
      fields: list.reduce((n, o) => n + o.fields.length, 0),
      relations: list.reduce((n, o) => n + o.outgoing.filter(r => !r.system).length, 0),
    };
  }, [objects]);

  const fieldMatch = (o: NonNullable<typeof objects>[number]) => {
    const s = q.trim().toLowerCase();
    if (!s || o.name.toLowerCase().includes(s) || o.label.toLowerCase().includes(s)) return null;
    const hits = o.fields.filter(f => f.path.toLowerCase().includes(s)).map(f => f.path);
    return hits.length ? hits.slice(0, 3).join(', ') + (hits.length > 3 ? ` +${hits.length - 3}` : '') : null;
  };

  return (
    <div>
      <h1 className="font-sans text-[22px] font-normal text-g-text m-0 mb-1">Schema</h1>
      <p className="text-[13px] text-g-text-2 mt-0 mb-5">
        Every data object in the app, with its fields, data types, indexes and relationships. This view is read from
        the code&apos;s Mongoose schemas, so it is always current. It is read-only. Record counts are estimates across all tenants.
      </p>

      {error && <div className="bg-google-red-light text-google-red rounded-lg px-3.5 py-2.5 text-[13px] mb-4">{error}</div>}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        {[
          ['Objects', totals.objects],
          ['Tenant-scoped', totals.tenant],
          ['Fields', totals.fields],
          ['Relationships', totals.relations],
        ].map(([label, v]) => (
          <div key={label} className="bg-g-surface border border-g-border rounded-2xl p-4">
            <div className="text-[11px] uppercase tracking-wider text-g-text-2 mb-1">{label}</div>
            <div className="text-[20px] text-g-text">{objects ? v : '…'}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        <input className={`${inputCls} flex-1 min-w-[200px]`} placeholder="Search objects or field names…"
          value={q} onChange={e => setQ(e.target.value)} />
        {([['', 'All'], ['tenant', 'Tenant'], ['platform', 'Platform']] as const).map(([v, l]) => (
          <button key={v} onClick={() => setScope(v)}
            className={`h-9 px-4 rounded-full text-sm cursor-pointer border ${scope === v ? 'bg-google-blue-light text-google-blue border-transparent font-medium' : 'bg-g-surface text-g-text-2 border-g-border'}`}>
            {l}
          </button>
        ))}
      </div>

      <div className="bg-g-surface border border-g-border rounded-2xl overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="text-start text-[11px] uppercase tracking-wider text-g-text-2 border-b border-g-border">
              <th className="px-4 py-3 font-medium text-start">Label</th>
              <th className="px-4 py-3 font-medium text-start">API name</th>
              <th className="px-4 py-3 font-medium text-start">Collection</th>
              <th className="px-4 py-3 font-medium text-start">Scope</th>
              <th className="px-4 py-3 font-medium text-end">Fields</th>
              <th className="px-4 py-3 font-medium text-end" title="Lookups to other objects / related lists from other objects">Lookups / Related</th>
              <th className="px-4 py-3 font-medium text-end">Records</th>
            </tr>
          </thead>
          <tbody>
            {!objects && !error && <tr><td colSpan={7} className="px-4 py-6 text-center text-g-text-2">Loading…</td></tr>}
            {objects && !rows.length && <tr><td colSpan={7} className="px-4 py-6 text-center text-g-text-2">No objects match.</td></tr>}
            {rows.map(o => {
              const hit = fieldMatch(o);
              return (
                <tr key={o.name} {...rowLink(`/platform/schema/${o.name}`)}
                  className="border-b border-g-border last:border-0 cursor-pointer hover:bg-g-bg">
                  <td className="px-4 py-3">
                    <div className="text-google-blue">{o.label}</div>
                    {hit && <div className="text-xs text-g-text-2 font-mono mt-0.5">{hit}</div>}
                  </td>
                  <td className="px-4 py-3 font-mono text-[13px] text-g-text">{o.name}</td>
                  <td className="px-4 py-3 font-mono text-[13px] text-g-text-2">{o.collection}</td>
                  <td className="px-4 py-3"><ScopeBadge scope={o.scope} /></td>
                  <td className="px-4 py-3 text-end">{o.fields.length}</td>
                  <td className="px-4 py-3 text-end whitespace-nowrap">
                    {o.outgoing.filter(r => !r.system).length} / {o.incoming.filter(r => !r.system).length}
                  </td>
                  <td className="px-4 py-3 text-end text-g-text-2">{fmtCount(o.count)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
