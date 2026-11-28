// @ts-nocheck
import { withTenant, requirePermission } from '@/lib/requireAuth';
import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { connectDB } from '@/lib/mongodb';
import { Invoice, Order } from '@/lib/models';
import { invoiceToUbl, xmlFileName } from '@/lib/ubl';
import { serverError } from '@/lib/logger';

// GET /api/invoices/[id]/ubl — the invoice (or credit note) as OASIS UBL 2.1 XML.
async function GET_(request: NextRequest, { params }: { params: Record<string, string> }) {
  try {
    const { error } = await requirePermission(request, 'view_invoices');
    if (error) return error;
    if (!mongoose.Types.ObjectId.isValid(params.id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    await connectDB();
    const invoice = await Invoice.findById(params.id).lean();
    if (!invoice) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    const order = invoice.order ? await Order.findById(invoice.order).select('eventDate eventLocation').lean() : null;

    return new NextResponse(invoiceToUbl(invoice, order), {
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Content-Disposition': `attachment; filename="${xmlFileName(invoice.invoiceNumber)}"`,
      },
    });
  } catch (err: unknown) {
    return serverError(err);
  }
}

export const GET = withTenant(GET_);
