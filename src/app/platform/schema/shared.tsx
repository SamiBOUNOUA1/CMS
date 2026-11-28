'use client';

import { useEffect, useState } from 'react';
import type { ObjectInfo, ObjectScope } from '@/lib/schemaCatalog';
import { api } from '../shared';

export const inputCls = 'h-9 px-3 rounded-lg border border-g-border bg-g-surface text-sm text-g-text font-sans';

/** Loads the catalog, then re-fetches with record counts (slower) in the background. */
export function useCatalog() {
  const [objects, setObjects] = useState<ObjectInfo[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    api<{ objects: ObjectInfo[] }>('/api/platform/schema')
      .then(d => {
        if (!alive) return;
        setObjects(d.objects);
        return api<{ objects: ObjectInfo[] }>('/api/platform/schema?counts=1').then(c => { if (alive) setObjects(c.objects); });
      })
      .catch(e => { if (alive) setError((e as Error).message); });
    return () => { alive = false; };
  }, []);
  return { objects, error };
}

export function ScopeBadge({ scope }: { scope: ObjectScope }) {
  const tenant = scope === 'tenant';
  return (
    <span
      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${tenant ? 'bg-google-blue-light text-google-blue' : 'bg-google-yellow-light text-[#b06000]'}`}
      title={tenant ? 'Tenant-scoped: every query is filtered by tenantId' : 'Platform-level: shared across tenants'}
    >
      {tenant ? 'Tenant' : 'Platform'}
    </span>
  );
}

export function Chip({ children, tone = 'gray', title }: { children: React.ReactNode; tone?: 'gray' | 'blue' | 'green' | 'red' | 'yellow'; title?: string }) {
  const cls = {
    gray: 'bg-g-bg text-g-text-2 border border-g-border',
    blue: 'bg-google-blue-light text-google-blue',
    green: 'bg-google-green-light text-google-green',
    red: 'bg-google-red-light text-google-red',
    yellow: 'bg-google-yellow-light text-[#b06000]',
  }[tone];
  return <span title={title} className={`inline-block rounded px-1.5 py-px text-[11px] font-medium whitespace-nowrap ${cls}`}>{children}</span>;
}

export const fmtCount = (n?: number) => (n === undefined ? '…' : n.toLocaleString('fr-FR'));
