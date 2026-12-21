'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useT } from '@/lib/LanguageContext';
import { format } from '@/lib/dateFormat';
import { useUser } from '@/lib/UserContext';
import { useToast } from '@/app/components/Toast';
import FlowEditor, { type EditableFlow } from '@/app/components/flow/FlowEditor';
import FlowCanvas from '@/app/components/flow/FlowCanvas';
import Drawer from '@/app/components/Drawer';

export default function EventFlowPage() {
  const { id } = useParams() as { id: string };
  const t = useT();
  const tf = t.eventFlow;
  const { perms } = useUser();
  const toast = useToast();

  const [flowInstance, setFlowInstance] = useState<EditableFlow | null>(null);
  const [order, setOrder] = useState<any>(null);
  const [hasEvent, setHasEvent] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [canvasOpen, setCanvasOpen] = useState(false);

  useEffect(() => { loadFlow(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadFlow() {
    setLoading(true);
    try {
      const res = await fetch(`/api/orders/${id}/event-flow`);
      const data = await res.json();
      if (!res.ok) {
        setHasEvent(false);
        setOrder(data.order || null);
        return;
      }
      setHasEvent(!!data.event);
      setFlowInstance(data.flowInstance || { milestones: [], steps: [] });
      setOrder(data.order);
    } catch {
      toast(tf.notifications.loadFailed, 'error');
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="p-8 flex justify-center items-center h-[200px]">
        <div className="w-9 h-9 rounded-full border-[3px] border-g-border border-t-google-blue animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-[760px] mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-12">
      <div className="mb-5">
        <Link href={`/orders/${id}`} className="text-sm text-google-blue no-underline inline-flex items-center gap-1.5">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className="rtl:-scale-x-100">
            <path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" />
          </svg>
          {tf.backToOrder}
        </Link>
      </div>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[22px] font-medium text-g-text mb-1">{tf.title}</h2>
          {order && (
            <p className="text-sm text-g-text-2 m-0">
              {order.clientName}
              {order.eventDate && ` · ${format(new Date(order.eventDate), 'dd MMM yyyy')}`}
              {order.eventType && (
                <span className="ms-2 text-[11px] py-0.5 px-2 rounded-xl bg-google-blue-light text-google-blue font-medium">
                  {order.eventType}
                </span>
              )}
            </p>
          )}
        </div>
        {hasEvent && perms.manage_flow_templates && (
          <button
            type="button"
            onClick={() => setCanvasOpen(true)}
            className="min-h-[40px] px-4 rounded-lg text-sm font-medium inline-flex items-center justify-center gap-2 border border-solid border-google-blue bg-g-surface text-google-blue hover:bg-google-blue-light transition-colors cursor-pointer"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M3 3h8v8H3V3zm10 0h8v4h-8V3zm0 6h8v12h-8V9zM3 13h8v8H3v-8z" /></svg>
            {tf.canvas.openCanvas}
          </button>
        )}
      </div>

      {!hasEvent ? (
        <div className="bg-g-surface border border-g-border rounded-xl p-8 text-center">
          <svg width="48" height="48" viewBox="0 0 24 24" className="mb-3 text-g-border fill-current">
            <path d="M17 12h-5v5h5v-5zM16 1v2H8V1H6v2H5c-1.11 0-1.99.9-1.99 2L3 19c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2h-1V1h-2zm3 18H5V8h14v11z" />
          </svg>
          <p className="text-sm text-g-text-2 m-0">{tf.noEvent}</p>
        </div>
      ) : (
        <FlowEditor
          apiUrl={`/api/orders/${id}/event-flow`}
          flow={flowInstance}
          onChange={setFlowInstance}
          canManage={!!perms.manage_flow_templates}
          canUpdate={!!(perms.update_flow_status || perms.manage_flow_templates)}
          emptyText={tf.noFlow}
        />
      )}

      <Drawer open={canvasOpen} onClose={() => setCanvasOpen(false)} title={tf.canvas.title}>
        {flowInstance && (
          <FlowCanvas
            apiUrl={`/api/orders/${id}/event-flow`}
            flow={flowInstance}
            onChange={setFlowInstance}
            canManage={!!perms.manage_flow_templates}
            canUpdate={!!(perms.update_flow_status || perms.manage_flow_templates)}
          />
        )}
      </Drawer>
    </div>
  );
}
