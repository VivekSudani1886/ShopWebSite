import prisma, { hasPrismaField } from '@/lib/prisma';
import {
  computeCustomerLedgerTotals,
  extractExplicitBillSettledAmount,
  isRedundantSettlementPayment,
  parseBillSettlement,
} from '@/lib/ledgerUtils';
import { getAllProductsCached } from '@/lib/products';
import { getInvoiceBillIdsCached } from '@/lib/invoiceLogCache';
import type { AuthenticatedPortalCustomerData } from '@/lib/customerPortalAuth';
import type { CustomerPortalSessionData } from '@/components/public/CustomerPortalClient';
import { formatInvoiceNumber } from '@/lib/utils';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';

const IST_DATETIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

function formatISTDateTime(date: Date): string {
  return IST_DATETIME_FORMATTER.format(date);
}

/**
 * Loads a customer's bills, Gujarati item names, payments, and transactions
 * for the Customer Portal (shared by /my-bills and /my-bills/[token]).
 */
export async function buildCustomerPortalSessionData(
  customer: AuthenticatedPortalCustomerData
): Promise<CustomerPortalSessionData> {
  if (isDummyMode()) {
    const store = getDummyStore();
    const dummyCust = store.customers.find((c) => c.id === customer.id);
    const custBills = store.bills
      .filter((b) => b.customer.id === customer.id && b.isActive)
      .sort((a, b) => new Date(b.billDate).getTime() - new Date(a.billDate).getTime());

    const mappedBills = custBills.map((b) => ({
      id: b.id,
      isInvoice: b.isInvoice,
      billNumber: b.billNumber,
      billDateIso: b.billDate,
      billDateIST: formatISTDateTime(new Date(b.billDate)),
      subtotal: b.subtotal,
      previousBalance: b.previousBalance,
      totalAmount: b.totalAmount,
      directSettled: b.settledAmount,
      paymentReceived: b.paymentReceived,
      finalBalance: b.finalBalance,
      settledAtIso: b.settledAt,
      notes: b.notes,
      attachmentUrl: b.attachmentUrl,
      status: b.status,
      paymentMethod: b.paymentMethod,
      items: b.items.map((it) => ({
        id: it.id,
        productName: it.productName,
        productNameGu: it.productNameGu,
        variantName: it.variantName,
        variantNameGu: it.variantNameGu,
        quantity: it.quantity,
        unitPrice: it.unitPrice,
        totalPrice: it.totalPrice,
      })),
    }));

    const payments = custBills
      .filter((b) => b.paymentReceived > 0)
      .map((b) => ({
        id: `dummy-pay-${b.id}`,
        amount: b.paymentReceived,
        paymentDateIso: b.billDate,
        paymentDateIST: formatISTDateTime(new Date(b.billDate)),
        paymentMethod: b.paymentMethod,
        notes: `Payment on ${b.billNumber}`,
      }));

    const transactions = custBills.flatMap((b) => {
      const billTx = {
        id: `dummy-tx-bill-${b.id}`,
        dateTimeIST: formatISTDateTime(new Date(b.billDate)),
        type: 'BILL',
        referenceNumber: b.billNumber,
        amount: b.totalAmount,
        previousBalance: b.previousBalance,
        newBalance: b.previousBalance + b.totalAmount,
        paymentMethod: b.paymentMethod,
        notes: b.notes || '',
        billId: b.id,
      };
      if (b.paymentReceived > 0) {
        const payTx = {
          id: `dummy-tx-pay-${b.id}`,
          dateTimeIST: formatISTDateTime(new Date(b.billDate)),
          type: 'PAYMENT',
          referenceNumber: b.billNumber,
          amount: b.paymentReceived,
          previousBalance: b.previousBalance + b.totalAmount,
          newBalance: b.finalBalance,
          paymentMethod: b.paymentMethod,
          notes: `Payment received (${b.paymentMethod})`,
          billId: b.id,
        };
        return [payTx, billTx];
      }
      return [billTx];
    });

    const totalBilled = dummyCust?.totalBilled ?? custBills.reduce((s, b) => s + b.totalAmount, 0);
    const totalPaid = dummyCust?.totalPaid ?? custBills.reduce((s, b) => s + b.paymentReceived, 0);
    const totalDue = dummyCust?.totalDue ?? Math.max(0, totalBilled - totalPaid);
    const totalCredit = dummyCust?.totalJama ?? Math.max(0, totalPaid - totalBilled);
    const pendingBillsCount =
      dummyCust?.pendingBillsCount ?? custBills.filter((b) => b.status !== 'PAID').length;

    return {
      customer: {
        id: customer.id,
        name: customer.name,
        nameGu: customer.nameGu,
        phone: customer.phone,
        address: customer.address,
        addressGu: customer.addressGu,
        gstNumber: customer.gstNumber,
      },
      totals: {
        totalBilled,
        totalPaid,
        totalDue,
        totalCredit,
        pendingBillsCount,
      },
      bills: mappedBills,
      payments,
      transactions,
    };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return {
      customer: {
        id: customer.id,
        name: customer.name,
        nameGu: customer.nameGu,
        phone: customer.phone,
        address: customer.address,
        addressGu: customer.addressGu,
        gstNumber: customer.gstNumber,
      },
      totals: {
        totalBilled: 0,
        totalPaid: 0,
        totalDue: 0,
        totalCredit: 0,
        pendingBillsCount: 0,
      },
      bills: [],
      payments: [],
      transactions: [],
    };
  }
  const [rawBills, payments, transactions, allProducts, invoiceBillIds] = await Promise.all([
    prisma.bill.findMany({
      where: { customerId: customer.id, isActive: true },
      include: {
        items: {
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: { billDate: 'desc' },
    }),
    prisma.payment.findMany({
      where: { customerId: customer.id, isActive: true },
      select: {
        id: true,
        billId: true,
        amount: true,
        paymentDate: true,
        paymentMethod: true,
        isActive: true,
        notes: true,
      },
      orderBy: { paymentDate: 'desc' },
    }),
    prisma.customerTransaction.findMany({
      where: {
        customerId: customer.id,
        AND: [
          { OR: [{ billId: null }, { bill: { isActive: true } }] },
          { OR: [{ paymentId: null }, { payment: { isActive: true } }] },
        ],
      },
      orderBy: { createdAt: 'desc' },
    }),
    getAllProductsCached(),
    getInvoiceBillIdsCached(),
  ]);

  // Exclude 0-amount internal "General Account" placeholder bills created by legacy recordPayment
  const bills = rawBills.filter(
    (b) =>
      !(
        Number(b.totalAmount) === 0 &&
        b.items.length === 0 &&
        (b.billNumber.startsWith('General Account') || b.notes === 'Customer General Account')
      )
  );

  const billIds = bills.map((b) => b.id);
  const attachmentByBillId = new Map<string, string>();
  if (billIds.length > 0 && !hasPrismaField('Bill', 'attachmentUrl')) {
    try {
      const rawAttachments = await prisma.$queryRawUnsafe<
        Array<{ id: string; attachmentUrl: string | null }>
      >(
        `SELECT "id", "attachmentUrl" FROM "Bill" WHERE "id" = ANY($1::text[]) AND "attachmentUrl" IS NOT NULL`,
        billIds
      );
      for (const row of rawAttachments) {
        if (row.attachmentUrl) attachmentByBillId.set(row.id, row.attachmentUrl);
      }
    } catch {}
  }

  const prodById = new Map<string, (typeof allProducts)[number]>();
  const prodByName = new Map<string, (typeof allProducts)[number]>();
  for (const p of allProducts) {
    prodById.set(p.id, p);
    if (p.name) prodByName.set(p.name.toLowerCase().trim(), p);
    if (p.nameGu) prodByName.set(p.nameGu.toLowerCase().trim(), p);
  }

  const ledger = computeCustomerLedgerTotals(
    bills.map((b) => ({
      id: b.id,
      totalAmount: b.totalAmount,
      settledAmount: b.settledAmount,
      status: b.status,
      notes: b.notes,
    })),
    payments
  );

  const billInfoMap = new Map(
    bills.map((b) => [
      b.id,
      {
        directSettled: extractExplicitBillSettledAmount(b),
        status: b.status,
      },
    ])
  );

  const linkedPaymentsByBillId = new Map<string, number>();
  const standalonePayments: typeof payments = [];
  for (const p of payments) {
    if (
      Number(p.amount) > 0 &&
      !isRedundantSettlementPayment(p, billInfoMap)
    ) {
      standalonePayments.push(p);
      if (p.billId) {
        linkedPaymentsByBillId.set(
          p.billId,
          (linkedPaymentsByBillId.get(p.billId) || 0) + Number(p.amount)
        );
      }
    }
  }

  // Compute exact chronological running balance per bill
  const portalTimeline: Array<{ key: string; time: number; order: number; debit: number; credit: number }> = [];
  for (const b of bills) {
    const explicit = extractExplicitBillSettledAmount(b);
    const linked = linkedPaymentsByBillId.get(b.id) || 0;
    const direct =
      explicit !== null
        ? explicit
        : b.status === 'PAID' && linked === 0
          ? Number(b.totalAmount || 0)
          : 0;
    portalTimeline.push({
      key: `bill:${b.id}`,
      time: new Date(b.billDate).getTime(),
      order: 0,
      debit: Number(b.totalAmount || 0),
      credit: direct,
    });
  }
  for (const p of standalonePayments) {
    portalTimeline.push({
      key: `pay:${p.id}`,
      time: new Date(p.paymentDate).getTime(),
      order: 1,
      debit: 0,
      credit: Number(p.amount || 0),
    });
  }
  portalTimeline.sort((a, b) => (a.time !== b.time ? a.time - b.time : a.order - b.order));
  const runningBalanceByBillId = new Map<string, number>();
  const prevBalanceByBillId = new Map<string, number>();
  let portalRunningBal = 0;
  for (const item of portalTimeline) {
    if (item.key.startsWith('bill:')) {
      prevBalanceByBillId.set(item.key.slice(5), portalRunningBal);
    }
    portalRunningBal += item.debit - item.credit;
    if (item.key.startsWith('bill:')) {
      runningBalanceByBillId.set(item.key.slice(5), portalRunningBal);
    }
  }

  return {
    customer: {
      id: customer.id,
      name: customer.name,
      nameGu: customer.nameGu,
      phone: customer.phone,
      address: customer.address,
      addressGu: customer.addressGu,
      gstNumber: customer.gstNumber,
    },
    totals: {
      totalBilled: ledger.totalBilled,
      totalPaid: ledger.totalPaid,
      totalDue: ledger.totalDue,
      totalCredit: ledger.totalCredit,
      pendingBillsCount: ledger.pendingBillsCount,
    },
    bills: bills.map((b) => {
      const totalAmount = Number(b.totalAmount);
      const { settledAmount: parsedSettled, cleanNote } = parseBillSettlement(
        b.notes,
        totalAmount,
        b.status,
        b.settledAt || b.updatedAt
      );
      const explicitSettled = extractExplicitBillSettledAmount(b);
      const linkedPaid = linkedPaymentsByBillId.get(b.id) || 0;
      let directSettled =
        explicitSettled ?? (parsedSettled !== null && b.status !== 'PAID' ? parsedSettled : 0);
      if (directSettled === 0 && linkedPaid === 0 && b.status === 'PAID') {
        directSettled = totalAmount;
      }
      const effectivePaid = directSettled + linkedPaid;
      const runningBal = runningBalanceByBillId.get(b.id) ?? null;
      const timelinePrevBal = prevBalanceByBillId.get(b.id) ?? null;
      const hasExplicitPrev = b.previousBalance !== null && b.previousBalance !== undefined;
      const prevBal =
        timelinePrevBal !== null
          ? timelinePrevBal
          : hasExplicitPrev
            ? Number(b.previousBalance)
            : 0;
      const computedFinal = prevBal + totalAmount - effectivePaid;
      const effectiveBalance =
        runningBal !== null
          ? runningBal
          : b.finalBalance !== null && b.finalBalance !== undefined && Number(b.finalBalance) > 0
            ? Number(b.finalBalance)
            : computedFinal;
      const trulySettled = effectiveBalance <= 0 && b.status === 'PAID';
      const isInvoice = invoiceBillIds.has(b.id) || (b.items.length === 0 && /^(?:KSA|BILL)_/i.test(b.billNumber));

      return {
      id: b.id,
      isInvoice,
      billNumber: isInvoice ? formatInvoiceNumber(b.billNumber, b.billDate) : b.billNumber,
      billDateIso: b.billDate.toISOString(),
      billDateIST: formatISTDateTime(b.billDate),
      subtotal: Number(b.subtotal ?? b.totalAmount),
      previousBalance: prevBal,
      totalAmount,
      directSettled,
      paymentReceived: effectivePaid,
      finalBalance: effectiveBalance,
      settledAtIso: (() => {
        const paidAt = b.settledAt || b.updatedAt;
        return (trulySettled || effectivePaid > 0) && paidAt ? paidAt.toISOString() : null;
      })(),
      notes: cleanNote,
      attachmentUrl: (b as any).attachmentUrl || attachmentByBillId.get(b.id) || null,
      status: trulySettled ? 'PAID' : effectivePaid > 0 ? 'PARTIAL' : 'PENDING',
      paymentMethod: b.paymentMethod || 'CASH',
      items: b.items.map((it) => {
        const matchedProd =
          (it.productId ? prodById.get(it.productId) : undefined) ??
          prodByName.get(it.productName.toLowerCase().trim());
        const productNameGu = matchedProd?.nameGu?.trim() || null;

        let variantNameGu: string | null = null;
        if (matchedProd?.variants && it.variantName) {
          try {
            const rawVars =
              typeof matchedProd.variants === 'string'
                ? JSON.parse(matchedProd.variants)
                : matchedProd.variants;
            if (Array.isArray(rawVars)) {
              const targetVar = it.variantName.toLowerCase().trim();
              const baseVar = targetVar.split('(')[0].trim();
              const foundVar = rawVars.find((v: any) => {
                const vn = String(v?.name || '').toLowerCase().trim();
                const vgu = String(v?.nameGu || '').toLowerCase().trim();
                return (
                  vn === targetVar ||
                  vn === baseVar ||
                  (vgu && (vgu === targetVar || vgu === baseVar))
                );
              });
              if (foundVar?.nameGu) {
                variantNameGu = String(foundVar.nameGu).trim() || null;
              }
            }
          } catch {}
        }

        return {
          id: it.id,
          productId: it.productId,
          productName: it.productName,
          productNameGu,
          variantName: it.variantName,
          variantNameGu,
          quantity: it.quantity,
          unitPrice: Number(it.unitPrice),
          totalPrice: Number(it.totalPrice),
          isPreviousPurchase: Boolean(it.isPreviousPurchase),
          sourceDate: it.sourceDate ? it.sourceDate.toISOString() : null,
        };
      }),
    };
    }),
    payments: standalonePayments.map((p) => ({
      id: p.id,
      amount: Number(p.amount),
      paymentDateIso: p.paymentDate.toISOString(),
      paymentDateIST: formatISTDateTime(p.paymentDate),
      paymentMethod: p.paymentMethod || 'CASH',
      notes: p.notes || null,
    })),
    transactions: transactions.map((t) => ({
      id: t.id,
      dateTimeIST: formatISTDateTime(t.createdAt),
      type: t.type,
      referenceNumber: t.referenceNumber || '-',
      amount: Number(t.amount),
      previousBalance: Number(t.previousBalance),
      newBalance: Number(t.newBalance),
      paymentMethod: t.paymentMethod || '',
      notes: t.notes || '',
      billId: t.billId,
    })),
  };
}
