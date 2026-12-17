// @ts-nocheck
import { withTenant } from '@/lib/requireAuth';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { Order } from '@/lib/models';
import { getAuth } from '@/lib/requireAuth';
import { serverError } from '@/lib/logger';
import { applyFlowAction } from '@/lib/flowActions';

// GET /api/orders/[id]/flow
async function GET_(request: NextRequest, { params }: { params: Record<string, string> }) {
  try {
    await connectDB();
    const order = await Order.findById(params.id).select('flowInstance eventType clientName eventDate').lean();
    if (!order) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ flowInstance: order.flowInstance, order });
  } catch (err: unknown) {
    return serverError(err);
  }
}

// PATCH /api/orders/[id]/flow — same actions as /event-flow (see lib/flowActions.ts)
async function PATCH_(request: NextRequest, { params }: { params: Record<string, string> }) {
  try {
    const auth = await getAuth(request);
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    await connectDB();
    const body = await request.json();

    const order = await Order.findById(params.id);
    if (!order) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    if (!order.flowInstance) order.flowInstance = { milestones: [], steps: [] };

    const result = applyFlowAction(order.flowInstance, body, auth.permissions);
    if (result.error) return NextResponse.json({ error: result.error }, { status: result.status });

    order.markModified('flowInstance');
    await order.save();
    return NextResponse.json({ flowInstance: order.flowInstance });
  } catch (err: unknown) {
    return serverError(err);
  }
}

export const GET = withTenant(GET_);
export const PATCH = withTenant(PATCH_);
