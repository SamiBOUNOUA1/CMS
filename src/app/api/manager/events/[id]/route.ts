// @ts-nocheck
import { withTenant } from '@/lib/requireAuth';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { Order } from '@/lib/models';
import { getAuth } from '@/lib/requireAuth';
import { serverError } from '@/lib/logger';
import { toMenu } from '@/lib/eventMenu';

// GET /api/manager/events/[id] — get a single order, only if assigned to the current user.
// Includes a price-free `menu` (what will be served); raw lineGroups are never returned.
async function GET_(request: NextRequest, { params }: { params: Record<string, string> }) {
  const auth = await getAuth(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = auth.userId;

  try {
    await connectDB();
    const { id } = await params;
    const order = await Order.findOne({ _id: id, $or: [{ 'assignees.user': userId }, { assignedManager: userId }] })
      .select('clientName clientEmail clientPhone eventDate eventType status guestCount tableCount startTime eventLocation notes event assignees createdAt lineGroups')
      .lean();

    if (!order) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 });
    }

    const { lineGroups, ...rest } = order;
    return NextResponse.json({ order: { ...rest, menu: toMenu(lineGroups) } });
  } catch (err: unknown) {
    return serverError(err);
  }
}

export const GET = withTenant(GET_);
