import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { getAuthenticatedOwner } from '@/lib/auth';
import { getAuthenticatedPortalCustomer } from '@/lib/customerPortalAuth';
import { verifyBillPrintToken } from '@/lib/billLinkToken';
import { generateInvoiceHtml, type InvoiceData } from '@/lib/invoicePdfGenerator';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const token = req.nextUrl.searchParams.get('token') || '';
  const langParam = req.nextUrl.searchParams.get('lang') === 'gu' ? 'gu' : 'en';

  if (isDummyMode()) {
    const store = getDummyStore();
    const dummyBill = store.bills.find((b) => b.id === id);
    if (!dummyBill) {
      return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
    }
    const invoiceData: InvoiceData = {
      billNumber: dummyBill.billNumber,
      billDate: dummyBill.billDate,
      customerName: dummyBill.customer.name,
      customerNameGu: dummyBill.customer.nameGu,
      customerPhone: dummyBill.customer.phone,
      customerAddress: dummyBill.customer.address,
      customerAddressGu: dummyBill.customer.addressGu,
      customerGstNumber: dummyBill.customer.gstNumber,
      items: dummyBill.items.map((it) => ({
        productId: it.productId,
        productName: it.productName,
        productNameGu: it.productNameGu,
        variantName: it.variantName,
        variantNameGu: it.variantNameGu,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        totalPrice: it.totalPrice,
      })),
      subtotal: dummyBill.subtotal,
      previousBalance: dummyBill.previousBalance,
      currentBillAmount: dummyBill.totalAmount,
      paymentReceived: dummyBill.paymentReceived,
      finalBalance: dummyBill.finalBalance,
      paymentMethod: dummyBill.paymentMethod,
      settledAt: dummyBill.settledAt,
      notes: dummyBill.notes,
      language: langParam,
      shop: store.shopSettings,
    };
    const html = generateInvoiceHtml(invoiceData, { colorTheme: true });
    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }

  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json(
      { error: 'Database is not configured yet. Add DATABASE_URL in .env.' },
      { status: 503 }
    );
  }

  const isTokenValid = verifyBillPrintToken(id, token);
  let portalCustomerId: string | null = null;
  if (!isTokenValid) {
    const owner = await getAuthenticatedOwner();
    if (!owner) {
      const portalCustomer = await getAuthenticatedPortalCustomer();
      if (!portalCustomer) {
        return NextResponse.json(
          { error: 'Unauthorized or expired bill link.' },
          { status: 401 }
        );
      }
      portalCustomerId = portalCustomer.id;
    }
  }

  const bill = await prisma.bill.findUnique({
    where: { id },
    include: {
      customer: true,
      items: {
        orderBy: { createdAt: 'asc' },
      },
    },
  });

  if (!bill) {
    return NextResponse.json({ error: 'Bill not found' }, { status: 404 });
  }

  if (portalCustomerId && bill.customerId !== portalCustomerId) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const invoiceData: InvoiceData = {
    billNumber: bill.billNumber,
    billDate: bill.billDate,
    customerName: bill.customer?.name || 'Customer',
    customerNameGu: bill.customer?.nameGu || null,
    customerPhone: bill.customer?.phone || '',
    customerAddress: bill.customer?.address || null,
    customerAddressGu: bill.customer?.addressGu || null,
    customerGstNumber: bill.customer?.gstNumber || null,
    items: bill.items.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      variantName: item.variantName,
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      totalPrice: Number(item.totalPrice),
      isPreviousPurchase: item.isPreviousPurchase,
      sourceDate: item.sourceDate ? item.sourceDate.toISOString() : null,
    })),
    subtotal: Number(bill.subtotal ?? bill.totalAmount),
    previousBalance: Number(bill.previousBalance ?? 0),
    currentBillAmount: Number(bill.totalAmount),
    paymentReceived: Number(bill.paymentReceived ?? 0),
    finalBalance: Number(bill.finalBalance ?? 0),
    paymentMethod: bill.paymentMethod || 'CASH',
    settledAt: bill.settledAt,
    notes: bill.notes,
    language: langParam,
    layoutMode: 'double',
  };

  let html = generateInvoiceHtml(invoiceData, { colorTheme: true });

  // Inject a floating Print / Save PDF bar and clean screen padding around the invoice sheet
  const toolbar = `
    <style>
      @media screen {
        html, body {
          background: #f1f5f9 !important;
          margin: 0 !important;
          padding: 0 !important;
        }
        .email-bill-sheet-wrap {
          padding: 20px 16px 36px !important;
          box-sizing: border-box !important;
          width: 100% !important;
        }
        @media (max-width: 640px) {
          .email-bill-sheet-wrap {
            padding: 12px 10px 28px !important;
          }
        }
      }
      @media print {
        .email-bill-toolbar { display: none !important; }
        .email-bill-sheet-wrap { padding: 0 !important; margin: 0 !important; }
      }
      .email-bill-toolbar {
        position: sticky;
        top: 0;
        z-index: 9999;
        background: #0f172a;
        color: #ffffff;
        padding: 12px 18px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        font-family: system-ui, -apple-system, sans-serif;
        box-shadow: 0 2px 10px rgba(15, 23, 42, 0.22);
      }
      .email-bill-btn {
        background: #2563eb;
        color: #ffffff;
        border: none;
        border-radius: 8px;
        padding: 8px 14px;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        white-space: nowrap;
      }
    </style>
    <div class="email-bill-toolbar">
      <div style="font-size:13px;font-weight:700;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
        Bill #${bill.billNumber} • ${bill.customer?.name || 'Customer'}
      </div>
      <button type="button" class="email-bill-btn" onclick="window.print()">
        Download / Print PDF
      </button>
    </div>
    <div class="email-bill-sheet-wrap">
  `;

  html = html.replace('<body>', `<body>${toolbar}`).replace('</body>', '</div></body>');

  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
    },
  });
}
