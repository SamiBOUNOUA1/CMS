// @ts-nocheck
import { withTenant, requirePermission } from '@/lib/requireAuth';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { FlowTemplate, Order } from '@/lib/models';
import { serverError } from '@/lib/logger';
import { sanitizeMilestones } from '@/lib/flowActions';

// PATCH /api/settings/flow-templates/[id]
async function PATCH_(request: NextRequest, { params }: { params: Record<string, string> }) {
  try {
    const { error } = await requirePermission(request, 'manage_flow_templates');
    if (error) return error;
    await connectDB();
    const body = await request.json();
    const { name, isActive, steps, milestones } = body;

    const update = {};
    if (name !== undefined) update.name = name.trim();
    if (isActive !== undefined) update.isActive = isActive;
    if (milestones !== undefined) {
      const res = sanitizeMilestones(milestones);
      if (res.error) return NextResponse.json({ error: res.error }, { status: 400 });
      update.milestones = res.milestones;
    }
    if (steps !== undefined || milestones !== undefined) {
      // Steps pointing at a milestone that no longer exists fall back to "General".
      const current = await FlowTemplate.findById(params.id).lean();
      if (!current) return NextResponse.json({ error: 'Not found' }, { status: 404 });
      const msIds = new Set((update.milestones ?? current.milestones ?? []).filter(m => m._id).map(m => String(m._id)));
      update.steps = (steps ?? current.steps ?? []).map(s => ({
        ...s,
        milestone: s.milestone && msIds.has(String(s.milestone)) ? s.milestone : null,
      }));
    }

    const template = await FlowTemplate.findByIdAndUpdate(
      params.id,
      { $set: update },
      { new: true }
    );

    if (!template) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json({ template });
  } catch (err: unknown) {
    return serverError(err);
  }
}

// DELETE /api/settings/flow-templates/[id]
async function DELETE_(request: NextRequest, { params }: { params: Record<string, string> }) {
  try {
    const { error } = await requirePermission(request, 'manage_flow_templates');
    if (error) return error;
    await connectDB();
    const inUse = await Order.exists({ 'flowInstance.templateId': params.id });
    if (inUse) {
      return NextResponse.json(
        { error: 'This template is in use by one or more orders and cannot be deleted.' },
        { status: 400 }
      );
    }
    await FlowTemplate.findByIdAndDelete(params.id);
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    return serverError(err);
  }
}

export const PATCH = withTenant(PATCH_);
export const DELETE = withTenant(DELETE_);
