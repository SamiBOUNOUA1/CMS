// @ts-nocheck
import { withTenant, requirePermission } from '@/lib/requireAuth';
import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/mongodb';
import { Order, Quote, Client, CompanySettings } from '@/lib/models';
import { sellerFromCompany } from '@/lib/invoicing';
import { orderToUbl, buyerFromOrder, xmlFileName } from '@/lib/ubl';
import { serverError } from '@/lib/logger';

// GET /api/orders/[id]/ubl — the order's current items/staff as an OASIS UBL 2.1 Order.
async function GET_(request: NextRequest, { params }: { params: Record<string, string> }) {
  try {
    const { error } = await requirePermission(request, 'view_orders');
    if (error) return error;
    if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    await connectDB();
    const order = await Order.findById(params.id).lean();
    if (!order) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const [company, client, activeQuote] = await Promise.all([
      CompanySettings.findOne({}).lean(),
      order.clientPhone ? Client.findOne({ phone: order.clientPhone }).lean() : null,
      Quote.findOne({ order: order._id, isActive: true }).select('taxRate travelVatRate').lean(),
    ]);

    const xml = orderToUbl(order, {
      company,
      seller: sellerFromCompany(company || {}),
      buyer: buyerFromOrder(order, client),
      activeQuote,
    });
    return new NextResponse(xml, {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Content-Disposition': `attachment; filename="${xmlFileName(`order-${order.clientName}-${String(order._id).slice(-6)}`)}"`,
      },
    });
  } catch (err: unknown) {
    return serverError(err);
  }
}

export const GET = withTenant(GET_);
