'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useT } from '@/lib/LanguageContext';
import { format } from '@/lib/dateFormat';
import { useUser } from '@/lib/UserContext';
import { useToast } from '@/app/components/Toast';
import FlowEditor, { type EditableFlow } from '@/app/components/flow/FlowEditor';

export default function OrderFlowPage() {
  const { id } = useParams() as { id: string };
  const t = useT();
  const tf = t.orderFlow;
  const { perms } = useUser();
  const toast = useToast();

  const [flowInstance, setFlowInstance] = useState<EditableFlow | null>(null);
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadFlow(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadFlow() {
    setLoading(true);
    try {
      const res = await fetch(`/api/orders/${id}/flow`);
      if (!res.ok) throw new Error();
      const data = await res.json();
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

      <div className="mb-6">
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

      <FlowEditor
        apiUrl={`/api/orders/${id}/flow`}
        flow={flowInstance}
        onChange={setFlowInstance}
        canManage={!!perms.manage_flow_templates}
        canUpdate={!!(perms.update_flow_status || perms.manage_flow_templates)}
        emptyText={tf.noFlow}
      />
    </div>
  );
}
