'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { displayType, type FieldInfo, type ObjectInfo, type RelationInfo } from '@/lib/schemaCatalog';
import { Chip, ScopeBadge, fmtCount, inputCls, useCatalog } from '../shared';
import SchemaMap from './SchemaMap';

type Tab = 'fields' | 'relationships' | 'indexes' | 'map';

const isChildOf = (child: string, parent: string) =>
  child.startsWith(`${parent}[].`) || child.startsWith(`${parent}.`);

export default function ObjectDetailPage() {
  const { model } = useParams<{ model: string }>();
  const { objects, error } = useCatalog();
  const [tab, setTab] = useState<Tab>('fields');
  const obj = objects?.find(o => o.name === model);

  if (error) return <div className="bg-google-red-light text-google-red rounded-lg px-3.5 py-2.5 text-[13px]">{error}</div>;
  if (!objects) return <div className="text-g-text-2 text-sm">Loading…</div>;
  if (!obj) {
    return (
      <div className="text-sm text-g-text-2">
        Object <span className="font-mono">{model}</span> not found. <Link href="/platform/schema">Back to Schema</Link>
      </div>
    );
  }

  const lookups = obj.outgoing.filter(r => !r.system).length;
  const related = obj.incoming.filter(r => !r.system).length;
  const tabs: [Tab, string][] = [
    ['fields', `Fields & Relationships (${obj.fields.length})`],
    ['relationships', `Relationships (${lookups + related})`],
    ['indexes', `Indexes (${obj.indexes.length})`],
    ['map', 'Schema map'],
  ];

  return (
    <div>
      <Link href="/platform/schema" className="text-[13px] text-g-text-2 no-underline">← Schema</Link>
      <div className="flex flex-wrap items-center gap-3 mt-2 mb-1">
        <h1 className="font-sans text-[22px] font-normal text-g-text m-0">{obj.label}</h1>
        <ScopeBadge scope={obj.scope} />
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-1 text-[13px] mb-5 mt-2">
        {[
          ['API name', <span key="n" className="font-mono">{obj.name}</span>],
          ['Collection', <span key="c" className="font-mono">{obj.collection}</span>],
          ['Records', fmtCount(obj.count)],
          ['Timestamps', obj.timestamps ? 'createdAt / updatedAt' : 'No'],
        ].map(([k, v]) => (
          <div key={String(k)} className="flex gap-1.5">
            <dt className="text-g-text-2">{k}:</dt>
            <dd className="m-0 text-g-text">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="flex gap-1 border-b border-g-border mb-4 overflow-x-auto">
        {tabs.map(([t, l]) => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2.5 text-sm whitespace-nowrap bg-transparent border-0 border-b-2 cursor-pointer -mb-px ${tab === t ? 'border-google-blue text-google-blue font-medium' : 'border-transparent text-g-text-2'}`}>
            {l}
          </button>
        ))}
      </div>

      {tab === 'fields' && <FieldsTab obj={obj} />}
      {tab === 'relationships' && <RelationshipsTab obj={obj} />}
      {tab === 'indexes' && <IndexesTab obj={obj} />}
      {tab === 'map' && <SchemaMap obj={obj} objects={objects} />}
    </div>
  );
}

// ── Fields ────────────────────────────────────────────────────────────────────

function FieldTypeCell({ f }: { f: FieldInfo }) {
  const t = displayType(f);
  const target = f.ref ?? f.keyRef?.target;
  if (!target) return <>{t}</>;
  const [before, after] = t.split(target);
  return <>{before}<Link href={`/platform/schema/${target}`}>{target}</Link>{after}</>;
}

function FieldDetails({ f }: { f: FieldInfo }) {
  const parts: React.ReactNode[] = [];
  if (f.enum?.length) {
    const shown = f.enum.slice(0, 6);
    parts.push(
      <span key="enum" className="inline-flex flex-wrap gap-1" title={f.enum.join(', ')}>
        {shown.map(v => <Chip key={v}>{v}</Chip>)}
        {f.enum.length > shown.length && <Chip>+{f.enum.length - shown.length}</Chip>}
      </span>,
    );
  }
  const kv: string[] = [];
  if (f.default !== undefined) kv.push(`default: ${f.default}`);
  if (f.min !== undefined) kv.push(`min: ${f.min}`);
  if (f.max !== undefined) kv.push(`max: ${f.max}`);
  if (f.maxLength !== undefined) kv.push(`max length: ${f.maxLength}`);
  if (f.modifiers?.length) kv.push(f.modifiers.join(', '));
  if (kv.length) parts.push(<span key="kv" className="text-xs text-g-text-2 font-mono">{kv.join(' · ')}</span>);
  return <div className="flex flex-col gap-1">{parts.length ? parts : <span className="text-g-text-3">—</span>}</div>;
}

function FieldsTab({ obj }: { obj: ObjectInfo }) {
  const [q, setQ] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const parents = useMemo(
    () => new Set(obj.fields.filter(f => obj.fields.some(c => isChildOf(c.path, f.path))).map(f => f.path)),
    [obj],
  );

  const s = q.trim().toLowerCase();
  const rows = obj.fields.filter(f => {
    if (s) return f.path.toLowerCase().includes(s) || f.label.toLowerCase().includes(s) || displayType(f).toLowerCase().includes(s);
    return ![...collapsed].some(p => isChildOf(f.path, p));
  });

  const toggle = (path: string) => setCollapsed(c => {
    const n = new Set(c);
    if (n.has(path)) n.delete(path); else n.add(path);
    return n;
  });

  return (
    <>
      <div className="flex flex-wrap gap-2 mb-3">
        <input className={`${inputCls} flex-1 min-w-[200px]`} placeholder="Filter fields by name or type…" value={q} onChange={e => setQ(e.target.value)} />
        <button className="h-9 px-4 rounded-full text-sm cursor-pointer border bg-g-surface text-g-text-2 border-g-border"
          onClick={() => setCollapsed(collapsed.size ? new Set() : new Set(parents))}>
          {collapsed.size ? 'Expand all' : 'Collapse sub-records'}
        </button>
      </div>
      <div className="bg-g-surface border border-g-border rounded-2xl overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="text-[11px] uppercase tracking-wider text-g-text-2 border-b border-g-border">
              <th className="px-4 py-3 font-medium text-start">Field label</th>
              <th className="px-4 py-3 font-medium text-start">API name</th>
              <th className="px-4 py-3 font-medium text-start">Data type</th>
              <th className="px-4 py-3 font-medium text-start">Attributes</th>
              <th className="px-4 py-3 font-medium text-start">Values / defaults</th>
            </tr>
          </thead>
          <tbody>
            {!rows.length && <tr><td colSpan={5} className="px-4 py-6 text-center text-g-text-2">No fields match.</td></tr>}
            {rows.map(f => {
              const isParent = parents.has(f.path);
              return (
                <tr key={f.path} className="border-b border-g-border last:border-0 align-top">
                  <td className="px-4 py-2.5 whitespace-nowrap" style={{ paddingInlineStart: 16 + (s ? 0 : f.depth * 20) }}>
                    {isParent && !s ? (
                      <button onClick={() => toggle(f.path)} aria-expanded={!collapsed.has(f.path)}
                        className="bg-transparent border-none p-0 me-1 cursor-pointer text-g-text-2 w-4 inline-block">
                        {collapsed.has(f.path) ? '▸' : '▾'}
                      </button>
                    ) : f.depth > 0 && !s ? <span className="inline-block w-4 me-1 text-g-text-3">└</span> : null}
                    <span className={f.system || f.type === 'ID' ? 'text-g-text-2' : 'text-g-text'}>{f.label}</span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-[13px] text-g-text-2 break-all min-w-[160px]">{f.path}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap"><FieldTypeCell f={f} /></td>
                  <td className="px-4 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      {f.required && <Chip tone="red">Required</Chip>}
                      {f.unique && <Chip tone="blue">Unique</Chip>}
                      {f.indexed && !f.unique && <Chip tone="green" title="Has its own index or is part of a compound index">Indexed</Chip>}
                      {f.validated && <Chip tone="yellow" title="Custom validation rule in the schema">Validated</Chip>}
                      {f.hidden && <Chip title="select: false — not returned by default">Hidden</Chip>}
                      {f.system && <Chip title="Added by the platform (tenant isolation)">System</Chip>}
                    </div>
                  </td>
                  <td className="px-4 py-2.5"><FieldDetails f={f} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

// ── Relationships ─────────────────────────────────────────────────────────────

function RelationTable({ title, hint, rows, direction }: { title: string; hint: string; rows: RelationInfo[]; direction: 'out' | 'in' }) {
  return (
    <section className="mb-6">
      <h2 className="text-[15px] font-medium text-g-text m-0 mb-1">{title} <span className="text-g-text-2 font-normal">({rows.length})</span></h2>
      <p className="text-xs text-g-text-2 mt-0 mb-2">{hint}</p>
      <div className="bg-g-surface border border-g-border rounded-2xl overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="text-[11px] uppercase tracking-wider text-g-text-2 border-b border-g-border">
              <th className="px-4 py-3 font-medium text-start">{direction === 'out' ? 'Related to' : 'Child object'}</th>
              <th className="px-4 py-3 font-medium text-start">{direction === 'out' ? 'Field' : 'Field on child'}</th>
              <th className="px-4 py-3 font-medium text-start">Type</th>
              <th className="px-4 py-3 font-medium text-start">Cardinality</th>
            </tr>
          </thead>
          <tbody>
            {!rows.length && <tr><td colSpan={4} className="px-4 py-5 text-center text-g-text-2">None</td></tr>}
            {rows.map(r => (
              <tr key={`${r.object}.${r.field}`} className="border-b border-g-border last:border-0">
                <td className="px-4 py-2.5"><Link href={`/platform/schema/${r.object}`}>{r.object}</Link></td>
                <td className="px-4 py-2.5 font-mono text-[13px] text-g-text-2 break-all">{r.field}</td>
                <td className="px-4 py-2.5">
                  {r.kind === 'lookup' ? <Chip tone="blue">Lookup</Chip> : <Chip tone="yellow" title="Stores the target's key as text, not an ObjectId">Key reference</Chip>}
                  {r.system && <span className="ms-1"><Chip>System</Chip></span>}
                </td>
                <td className="px-4 py-2.5 text-g-text-2 whitespace-nowrap">
                  {direction === 'out' ? (r.many ? 'Many' : 'One') : (r.many ? 'Many-to-many' : 'One-to-many')}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function RelationshipsTab({ obj }: { obj: ObjectInfo }) {
  const [system, setSystem] = useState(false);
  const keep = (r: RelationInfo) => system || !r.system;
  const hiddenCount = obj.outgoing.filter(r => r.system).length + obj.incoming.filter(r => r.system).length;
  return (
    <>
      {hiddenCount > 0 && (
        <label className="flex items-center gap-2 text-[13px] text-g-text-2 mb-4 cursor-pointer">
          <input type="checkbox" checked={system} onChange={e => setSystem(e.target.checked)} />
          Show tenant isolation links (tenantId → Tenant) ({hiddenCount})
        </label>
      )}
      <RelationTable title="Looks up to" direction="out" rows={obj.outgoing.filter(keep)}
        hint={`Fields on ${obj.name} that reference another object.`} />
      <RelationTable title="Related lists" direction="in" rows={obj.incoming.filter(keep)}
        hint={`Other objects whose records reference a ${obj.name}.`} />
    </>
  );
}

// ── Indexes ───────────────────────────────────────────────────────────────────

function IndexesTab({ obj }: { obj: ObjectInfo }) {
  return (
    <div className="bg-g-surface border border-g-border rounded-2xl overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="text-[11px] uppercase tracking-wider text-g-text-2 border-b border-g-border">
            <th className="px-4 py-3 font-medium text-start">Fields</th>
            <th className="px-4 py-3 font-medium text-start">Options</th>
          </tr>
        </thead>
        <tbody>
          {!obj.indexes.length && <tr><td colSpan={2} className="px-4 py-5 text-center text-g-text-2">Only the default _id index</td></tr>}
          {obj.indexes.map((ix, i) => (
            <tr key={i} className="border-b border-g-border last:border-0">
              <td className="px-4 py-2.5 font-mono text-[13px] text-g-text">
                {Object.entries(ix.fields).map(([k, v]) => `${k} ${v === 1 ? '↑' : v === -1 ? '↓' : v}`).join(', ')}
              </td>
              <td className="px-4 py-2.5">
                <div className="flex flex-wrap gap-1">
                  {ix.unique && <Chip tone="blue">Unique</Chip>}
                  {ix.sparse && <Chip>Sparse</Chip>}
                  {ix.partial && <Chip>Partial</Chip>}
                  {ix.ttlSeconds !== undefined && <Chip tone="yellow">TTL {ix.ttlSeconds}s</Chip>}
                  {!ix.unique && !ix.sparse && !ix.partial && ix.ttlSeconds === undefined && <span className="text-g-text-3">—</span>}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
