// @ts-nocheck
import { withTenant, requirePermission } from '@/lib/requireAuth';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { CompanySettings, OrderStatusConfig } from '@/lib/models';
import { serverError } from '@/lib/logger';
import { ensureDefaultOrderStatuses, isOrderStepperEnabled } from '@/lib/orderStatus';

async function GET_() {
  try {
    await connectDB();
    await ensureDefaultOrderStatuses();
    const [statuses, stepperEnabled] = await Promise.all([
      OrderStatusConfig.find().sort({ sortOrder: 1, createdAt: 1 }).lean(),
      isOrderStepperEnabled(),
    ]);
    return NextResponse.json({ statuses, stepperEnabled });
  } catch (err: unknown) {
    return serverError(err);
  }
}

async function POST_(request: NextRequest) {
  try {
    const { error } = await requirePermission(request, 'manage_order_statuses');
    if (error) return error;
    await connectDB();
    const body = await request.json();
    const name = body.label?.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
    if (!name) return NextResponse.json({ error: 'Invalid label' }, { status: 400 });

    const existing = await OrderStatusConfig.findOne({ name });
    if (existing) return NextResponse.json({ error: 'Status already exists' }, { status: 409 });

    const count = await OrderStatusConfig.countDocuments();
    const status = await OrderStatusConfig.create({
      name,
      label: body.label,
      color: body.color || '#5f6368',
      triggerEvent: false,
      isSystem: false,
      sortOrder: count,
    });
    return NextResponse.json({ status }, { status: 201 });
  } catch (err: unknown) {
    return serverError(err);
  }
}

// PATCH /api/settings/order-statuses — turns the order detail stepper on or off.
async function PATCH_(request: NextRequest) {
  try {
    const { error } = await requirePermission(request, 'manage_order_statuses');
    if (error) return error;
    await connectDB();
    const body = await request.json();
    if (typeof body.stepperEnabled !== 'boolean') {
      return NextResponse.json({ error: 'Invalid value' }, { status: 400 });
    }
    const settings = await CompanySettings.findOneAndUpdate(
      {},
      { $set: { orderStepperEnabled: body.stepperEnabled } },
      { upsert: true, new: true, runValidators: true }
    ).select('orderStepperEnabled').lean();
    return NextResponse.json({ stepperEnabled: settings.orderStepperEnabled !== false });
  } catch (err: unknown) {
    return serverError(err);
  }
}

export const GET = withTenant(GET_);
export const POST = withTenant(POST_);
export const PATCH = withTenant(PATCH_);
