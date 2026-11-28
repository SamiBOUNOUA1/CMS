// @ts-nocheck
import { withTenant } from '@/lib/requireAuth';
import { NextRequest, NextResponse } from 'next/server';
import { connectDB } from '@/lib/mongodb';
import { Order } from '@/lib/models';
import { getAuth } from '@/lib/requireAuth';
import { serverError } from '@/lib/logger';
import { parsePagination, pageMeta } from '@/lib/pagination';
import { LIVE_ORDER_FILTER } from '@/lib/deadStatus';

export const dynamic = 'force-dynamic';

const DAY = 24 * 3600 * 1000;
const MAX_RANGE_DAYS = 366;
const FIELDS = 'clientName clientEmail clientPhone eventDate eventType status guestCount tableCount startTime eventLocation notes event assignees createdAt';

function parseDate(value: string | null): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

// GET /api/manager/events — list orders assigned to the current user.
// With ?from=ISO&to=ISO (My Calendar) returns every assigned order in that range, unpaginated.
async function GET_(request: NextRequest) {
  const auth = await getAuth(request);
  if (!auth) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const userId = auth.userId;

  try {
    await connectDB();
    const searchParams = new URL(request.url).searchParams;
    const filter: Record<string, unknown> = { $or: [{ 'assignees.user': userId }, { assignedManager: userId }], ...LIVE_ORDER_FILTER };

    let from = parseDate(searchParams.get('from'));
    let to = parseDate(searchParams.get('to'));
    if (from && to) {
      if (to < from) [from, to] = [to, from];
      if (to.getTime() - from.getTime() > MAX_RANGE_DAYS * DAY) {
        to = new Date(from.getTime() + MAX_RANGE_DAYS * DAY);
      }
      filter.eventDate = { $gte: from, $lte: to };
      const orders = await Order.find(filter).select(FIELDS).sort({ eventDate: 1 }).lean();
      return NextResponse.json({ orders });
    }

    const pg = parsePagination(searchParams);
    let query = Order.find(filter).select(FIELDS).sort({ eventDate: 1 });
    if (pg) query = query.skip(pg.skip).limit(pg.limit);

    const [orders, total] = await Promise.all([query.lean(), pg ? Order.countDocuments(filter) : null]);
    if (!pg) return NextResponse.json({ orders });
    return NextResponse.json({ orders, ...pageMeta(total, pg) });
  } catch (err: unknown) {
    return serverError(err);
  }
}

export const GET = withTenant(GET_);
