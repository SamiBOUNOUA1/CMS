// @ts-nocheck
import { withTenant } from '@/lib/requireAuth';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { Order } from '@/lib/models';
import { logActivity } from '@/lib/activityLogger';
import { getAuth } from '@/lib/requireAuth';
import { serverError } from '@/lib/logger';
import { applyFlowAction } from '@/lib/flowActions';

// GET /api/orders/[id]/event-flow
async function GET_(request: NextRequest, { params }: { params: Record<string, string> }) {
  try {
    await connectDB();
    const order = await Order.findById(params.id)
      .select('eventType clientName eventDate event')
      .populate('event')
      .lean();
    if (!order) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ flowInstance: order.event?.flowInstance ?? null, event: order.event, order });
  } catch (err: unknown) {
    return serverError(err);
  }
}

// PATCH /api/orders/[id]/event-flow
// Actions: add_step, remove_step, reorder, move_step, update_status,
//          add_milestone, update_milestone, move_milestone, remove_milestone (see lib/flowActions.ts)
async function PATCH_(request: NextRequest, { params }: { params: Record<string, string> }) {
  try {
    const auth = await getAuth(request);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    await connectDB();
    const body = await request.json();

    const order = await Order.findById(params.id).populate('event');
    if (!order) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (!order.event) return NextResponse.json({ error: 'No event linked to this order' }, { status: 404 });

    const event = order.event;
    if (!event.flowInstance) event.flowInstance = { milestones: [], steps: [] };

    const result = applyFlowAction(event.flowInstance, body, auth.permissions);
    if (result.error) return NextResponse.json({ error: result.error }, { status: result.status });

    event.markModified('flowInstance');
    await event.save();

    if (body.action === 'update_status' && result.step) {
      await logActivity({
        action: 'event_step_changed',
        entityType: 'order',
        entityId: params.id,
        entityLabel: `${order.clientName} – ${result.step.label}`,
        performedBy: auth.userId,
        metadata: { stepId: body.stepId, newStatus: body.status, stepLabel: result.step.label },
      });
    }

    return NextResponse.json({ flowInstance: event.flowInstance });
  } catch (err: unknown) {
    return serverError(err);
  }
}

export const GET = withTenant(GET_);
export const PATCH = withTenant(PATCH_);
