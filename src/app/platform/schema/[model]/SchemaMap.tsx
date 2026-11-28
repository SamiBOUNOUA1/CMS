'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ObjectInfo } from '@/lib/schemaCatalog';
import { ScopeBadge } from '../shared';

interface Neighbour {
  name: string;
  out: string[]; // fields on the current object pointing at it
  in: string[];  // fields on it pointing at the current object
  system: boolean;
}

const W = 960;
const NODE_W = 168;
const NODE_H = 36;
const CENTER_W = 210;
const CENTER_H = 48;

const truncate = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Point where the segment from a box's centre towards (dx, dy) leaves the box. */
function edgePoint(cx: number, cy: number, dx: number, dy: number, w: number, h: number) {
  const t = Math.min(dx ? (w / 2) / Math.abs(dx) : Infinity, dy ? (h / 2) / Math.abs(dy) : Infinity);
  return [cx + dx * t, cy + dy * t];
}

// Mini "Schema Builder": the object in the centre, every directly related object
// around it, arrows pointing from the referencing object to the referenced one.
export default function SchemaMap({ obj, objects }: { obj: ObjectInfo; objects: ObjectInfo[] }) {
  const router = useRouter();
  const [system, setSystem] = useState(false);
  const scopeOf = useMemo(() => new Map(objects.map(o => [o.name, o.scope])), [objects]);

  const { neighbours, selfRefs } = useMemo(() => {
    const map = new Map<string, Neighbour>();
    const get = (name: string, sys: boolean) => {
      let n = map.get(name);
      if (!n) { n = { name, out: [], in: [], system: sys }; map.set(name, n); }
      if (!sys) n.system = false;
      return n;
    };
    const self: string[] = [];
    for (const r of obj.outgoing) {
      if (r.system && !system) continue;
      if (r.object === obj.name) { self.push(r.field); continue; }
      get(r.object, r.system).out.push(r.field);
    }
    for (const r of obj.incoming) {
      if (r.system && !system) continue;
      if (r.object === obj.name) continue; // already listed as self-reference
      get(r.object, r.system).in.push(r.field);
    }
    return { neighbours: [...map.values()].sort((a, b) => a.name.localeCompare(b.name)), selfRefs: self };
  }, [obj, system]);

  const hasSystem = obj.outgoing.some(r => r.system) || obj.incoming.some(r => r.system);

  // Up to 14 nodes on one ellipse; beyond that, alternate between two rings.
  const n = neighbours.length;
  const twoRings = n > 14;
  const rx = W / 2 - NODE_W / 2 - 12;
  const ry = Math.max(150, Math.min(340, n * 16));
  const H = ry * 2 + NODE_H + 40;
  const cx = W / 2;
  const cy = H / 2;

  const placed = neighbours.map((nb, i) => {
    const a = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(n, 1);
    const k = twoRings && i % 2 ? 0.62 : 1;
    return { ...nb, x: cx + Math.cos(a) * rx * k, y: cy + Math.sin(a) * ry * k };
  });

  const go = (name: string) => router.push(`/platform/schema/${name}`);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-g-text-2 mb-3">
        <span className="inline-flex items-center gap-1.5">
          <svg width="34" height="10" aria-hidden><line x1="2" y1="5" x2="26" y2="5" stroke="currentColor" strokeWidth="1.5" /><path d="M26 1 L33 5 L26 9 z" fill="currentColor" /></svg>
          A → B: A has a field referencing B
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="34" height="10" aria-hidden><line x1="2" y1="5" x2="32" y2="5" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 3" /></svg>
          Key reference (text key)
        </span>
        {hasSystem && (
          <label className="flex items-center gap-2 cursor-pointer ms-auto">
            <input type="checkbox" checked={system} onChange={e => setSystem(e.target.checked)} />
            Show tenant isolation links
          </label>
        )}
      </div>

      <div className="bg-g-surface border border-g-border rounded-2xl overflow-x-auto">
        {!n ? (
          <div className="px-4 py-10 text-center text-sm text-g-text-2">{obj.name} has no relationships with other objects.</div>
        ) : (
          <svg viewBox={`0 0 ${W} ${H}`} className="block w-full min-w-[720px] h-auto" role="img"
            aria-label={`Relationship map of ${obj.name}`}>
            <defs>
              <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M0 0 L10 5 L0 10 z" fill="var(--google-text-secondary)" />
              </marker>
            </defs>

            {placed.map(p => {
              const dx = p.x - cx, dy = p.y - cy;
              const [x1, y1] = edgePoint(cx, cy, dx, dy, CENTER_W + 8, CENTER_H + 8);
              const [x2, y2] = edgePoint(p.x, p.y, -dx, -dy, NODE_W + 8, NODE_H + 8);
              const keyOnly = [...p.out, ...p.in].every(f => obj.outgoing.concat(obj.incoming)
                .find(r => r.field === f && (r.object === p.name))?.kind === 'key');
              const fields = [...p.out.map(f => `${obj.name}.${f}`), ...p.in.map(f => `${p.name}.${f}`)];
              const label = [...p.out, ...p.in].join(', ');
              const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
              return (
                <g key={`e-${p.name}`}>
                  <title>{fields.join('\n')}</title>
                  <line x1={x1} y1={y1} x2={x2} y2={y2}
                    stroke="var(--google-text-secondary)" strokeOpacity={p.system ? 0.35 : 0.75} strokeWidth="1.4"
                    strokeDasharray={keyOnly ? '5 4' : undefined}
                    markerEnd={p.out.length ? 'url(#arrow)' : undefined}
                    markerStart={p.in.length ? 'url(#arrow)' : undefined} />
                  <text x={mx} y={my} textAnchor="middle" dominantBaseline="middle" fontSize="11"
                    fontFamily="ui-monospace, monospace" fill="var(--google-text-secondary)"
                    stroke="var(--google-surface)" strokeWidth="4" paintOrder="stroke">
                    {truncate(label, 26)}
                  </text>
                </g>
              );
            })}

            {placed.map(p => (
              <g key={`n-${p.name}`} role="link" tabIndex={0} className="cursor-pointer"
                onClick={() => go(p.name)} onKeyDown={e => { if (e.key === 'Enter') go(p.name); }}>
                <title>{`${p.name} (${scopeOf.get(p.name) ?? 'unknown'})`}</title>
                <rect x={p.x - NODE_W / 2} y={p.y - NODE_H / 2} width={NODE_W} height={NODE_H} rx="8"
                  fill="var(--google-surface)" stroke="var(--google-border)" strokeWidth="1.5" />
                <rect x={p.x - NODE_W / 2} y={p.y - NODE_H / 2} width="4" height={NODE_H} rx="2"
                  fill={scopeOf.get(p.name) === 'tenant' ? '#1a73e8' : '#f9ab00'} />
                <text x={p.x} y={p.y} textAnchor="middle" dominantBaseline="middle" fontSize="13"
                  fill="var(--google-blue-accent)">{truncate(p.name, 20)}</text>
              </g>
            ))}

            <g>
              <rect x={cx - CENTER_W / 2} y={cy - CENTER_H / 2} width={CENTER_W} height={CENTER_H} rx="10"
                fill="var(--google-blue-light)" stroke="#1a73e8" strokeWidth="2" />
              <text x={cx} y={cy - 6} textAnchor="middle" dominantBaseline="middle" fontSize="14" fontWeight="500"
                fill="var(--google-text-primary)">{obj.name}</text>
              <text x={cx} y={cy + 12} textAnchor="middle" dominantBaseline="middle" fontSize="11"
                fill="var(--google-text-secondary)">{obj.fields.length} fields</text>
            </g>
          </svg>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-g-text-2 mt-3">
        <span className="inline-flex items-center gap-1.5"><ScopeBadge scope="tenant" /> blue edge</span>
        <span className="inline-flex items-center gap-1.5"><ScopeBadge scope="platform" /> amber edge</span>
        {selfRefs.length > 0 && <span>Self-reference: <span className="font-mono">{selfRefs.join(', ')}</span></span>}
        <span>Click an object to open it.</span>
      </div>
    </div>
  );
}
