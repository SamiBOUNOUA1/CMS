// @ts-nocheck
import { withTenant, requirePermission } from '@/lib/requireAuth';
import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/mongodb';
import { Quote, Order, Client, CompanySettings } from '@/lib/models';
import { sellerFromCompany } from '@/lib/invoicing';
import { quoteToUbl, buyerFromOrder, xmlFileName } from '@/lib/ubl';
import { serverError } from '@/lib/logger';

// GET /api/quotes/[id]/ubl — the quote as an OASIS UBL 2.1 Quotation.
async function GET_(request: NextRequest, { params }: { params: Record<string, string> }) {
  try {
    const { error } = await requirePermission(request, 'view_orders');
    if (error) return error;
    if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    await connectDB();
    const quote = await Quote.findById(params.id).lean();
    if (!quote) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const order = await Order.findById(quote.order).lean();
    if (!order) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const [company, client] = await Promise.all([
      CompanySettings.findOne({}).lean(),
      order.clientPhone ? Client.findOne({ phone: order.clientPhone }).lean() : null,
    ]);

    const xml = quoteToUbl(quote, {
      order,
      company,
      seller: sellerFromCompany(company || {}),
      buyer: buyerFromOrder(order, client),
    });
    return new NextResponse(xml, {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Content-Disposition': `attachment; filename="${xmlFileName(`quote-${order.clientName}-v${quote.versionNumber || 1}`)}"`,
      },
    });
  } catch (err: unknown) {
    return serverError(err);
  }
}

export const GET = withTenant(GET_);
