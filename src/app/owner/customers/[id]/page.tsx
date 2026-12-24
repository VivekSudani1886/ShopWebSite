import { requireAdmin } from '@/lib/auth';
import { notFound } from 'next/navigation';
import CustomerDetailHeader from '@/components/owner/customers/CustomerDetailHeader';
import CustomerLedgerView, { BillItem, PaymentItem } from '@/components/owner/customers/CustomerLedgerView';
import CustomerPortalAccessCard from '@/components/owner/customers/CustomerPortalAccessCard';
import { getCachedCustomerDetail } from '@/lib/customerActions';
import { getCustomerPortalSecurityState } from '@/lib/customerPortalAuth';
import { getInvoiceBillIdsCached } from '@/lib/invoiceLogCache';
import { formatInvoiceNumber } from '@/lib/utils';
import {
  computeCustomerLedgerTotals,
  extractExplicitBillSettledAmount,
  isRedundantSettlementPayment,
  parseBillSettlement,
} from '@/lib/ledgerUtils';



function calculateCustomerBills(
  activeBills: any[],
  billInfoMap: Map<string, { directSettled: number | null; status: string }>,
  invoiceBillIds: Set<string>
): BillItem[] {
  return activeBills.map((bill) => {
    const totalAmount = Number(bill.totalAmount);
    const isInvoice = invoiceBillIds.has(bill.id) || ((bill.items || []).length === 0 && /^KSA_/i.test(String(bill.billNumber)));
    const { settledAmount, settledAt, cleanNote } = parseBillSettlement(
      bill.notes,
      totalAmount,
      bill.status,
      bill.settledAt || bill.updatedAt
    );

    const dbSettledAmount =
      bill.settledAmount !== undefined && bill.settledAmount !== null
        ? Number(bill.settledAmount)
        : null;
    const explicitSettled =
      dbSettledAmount !== null
        ? dbSettledAmount
        : extractExplicitBillSettledAmount(bill) ?? (settledAmount !== null && bill.status !== 'PAID' ? settledAmount : null);

    // Filter ONLY real standalone active payments specifically assigned to this bill (never duplicate billing/clear payments)
    const directPayments = (bill.payments || []).filter(
      (p: any) =>
        p.isActive !== false &&
        Number(p.amount) > 0 &&
        !isRedundantSettlementPayment(p, billInfoMap)
    );
    const directPaidFromPayments = directPayments.reduce(
      (sum: number, p: any) => sum + Number(p.amount),
      0
    );

    // Only treat a PAID bill without explicit settledAmount as direct-settled when it has NO standalone linked payments
    let finalSettledAmount = explicitSettled;
    if (finalSettledAmount === null && bill.status === 'PAID' && directPaidFromPayments === 0) {
      finalSettledAmount = totalAmount;
    }

    const finalSettledAt = bill.settledAt ? new Date(bill.settledAt) : settledAt;

    const baseBillData = {
      isInvoice: invoiceBillIds.has(bill.id) || ((bill.items || []).length === 0 && !String(bill.billNumber).startsWith('Opening/Adj')),
      isActive: bill.isActive !== false,
      attachmentUrl: (bill as any).attachmentUrl || null,
      subtotal: bill.subtotal ? Number(bill.subtotal) : totalAmount,
      previousBalance: bill.previousBalance ? Number(bill.previousBalance) : 0,
      paymentReceived: bill.paymentReceived ? Number(bill.paymentReceived) : 0,
      finalBalance: bill.finalBalance ? Number(bill.finalBalance) : 0,
      paymentMethod: bill.paymentMethod || null,
      items: (bill.items || []).map((it: any) => ({
        id: it.id,
        productId: it.productId ?? null,
        productName: it.productName,
        productNameGu: it.productNameGu || null,
        variantName: it.variantName,
        variantNameGu: it.variantNameGu || null,
        quantity: it.quantity,
        unitPrice: Number(it.unitPrice),
        totalPrice: Number(it.totalPrice),
        isPreviousPurchase: Boolean(it.isPreviousPurchase),
        sourceDate: it.sourceDate ? String(it.sourceDate) : null,
      })),
    };

    if (finalSettledAmount !== null) {
      const totalEffectivePaid = finalSettledAmount + directPaidFromPayments;
      const remainingDue = Math.max(0, totalAmount - totalEffectivePaid);
      const isOverpaid = totalEffectivePaid > totalAmount;
      const status: 'PENDING' | 'PARTIAL' | 'PAID' | 'OVERPAID' = isOverpaid
        ? 'OVERPAID'
        : totalEffectivePaid >= totalAmount
        ? 'PAID'
        : totalEffectivePaid > 0
        ? 'PARTIAL'
        : 'PENDING';

      return {
        ...baseBillData,
        id: bill.id,
        billNumber: isInvoice ? formatInvoiceNumber(bill.billNumber, bill.billDate) : bill.billNumber,
        billDate: bill.billDate,
        totalAmount,
        settledAmount: finalSettledAmount,
        settledAt: finalSettledAt,
        status,
        notes: cleanNote,
        createdAt: bill.createdAt,
        updatedAt: bill.updatedAt,
        paidAmount: finalSettledAmount, // Direct settlement stored on the Bill itself
        remainingDue,
        payments: directPayments.map((p: any) => ({
          id: p.id,
          amount: Number(p.amount),
          paymentDate: p.paymentDate,
          notes: p.notes,
        })),
      };
    }

    if (totalAmount === 0 || bill.status === 'PAID') {
      const totalEffectivePaid = directPaidFromPayments;
      const isPaidViaLinkedPayments = directPaidFromPayments > 0;
      const directCredit = isPaidViaLinkedPayments ? 0 : totalAmount;
      const status: 'PENDING' | 'PARTIAL' | 'PAID' | 'OVERPAID' =
        totalEffectivePaid > totalAmount && totalAmount > 0 ? 'OVERPAID' : 'PAID';

      return {
        ...baseBillData,
        id: bill.id,
        billNumber: isInvoice ? formatInvoiceNumber(bill.billNumber, bill.billDate) : bill.billNumber,
        billDate: bill.billDate,
        totalAmount,
        settledAmount: isPaidViaLinkedPayments ? null : totalAmount,
        settledAt: bill.settledAt || bill.updatedAt || null,
        status,
        notes: cleanNote,
        createdAt: bill.createdAt,
        updatedAt: bill.updatedAt,
        paidAmount: directCredit,
        remainingDue: 0,
        payments: directPayments.map((p: any) => ({
          id: p.id,
          amount: Number(p.amount),
          paymentDate: p.paymentDate,
          notes: p.notes,
        })),
      };
    }

    // Bill with specific standalone payments linked to it (kept in Payment rows, NOT double-counted in bill settledAmount)
    if (directPaidFromPayments > 0) {
      const remainingDue = Math.max(0, totalAmount - directPaidFromPayments);
      const isOverpaid = directPaidFromPayments > totalAmount;
      const status: 'PENDING' | 'PARTIAL' | 'PAID' | 'OVERPAID' = isOverpaid
        ? 'OVERPAID'
        : directPaidFromPayments >= totalAmount
        ? 'PAID'
        : 'PARTIAL';

      return {
        ...baseBillData,
        id: bill.id,
        billNumber: isInvoice ? formatInvoiceNumber(bill.billNumber, bill.billDate) : bill.billNumber,
        billDate: bill.billDate,
        totalAmount,
        settledAmount: null,
        settledAt: bill.updatedAt || bill.createdAt,
        status,
        notes: cleanNote,
        createdAt: bill.createdAt,
        updatedAt: bill.updatedAt,
        paidAmount: 0,
        remainingDue,
        payments: directPayments.map((p: any) => ({
          id: p.id,
          amount: Number(p.amount),
          paymentDate: p.paymentDate,
          notes: p.notes,
        })),
      };
    }

    // Unsettled Bill: Stays PENDING
    return {
      ...baseBillData,
      id: bill.id,
      billNumber: isInvoice ? formatInvoiceNumber(bill.billNumber, bill.billDate) : bill.billNumber,
      billDate: bill.billDate,
      totalAmount,
      settledAmount: null,
      settledAt: null,
      status: 'PENDING' as const,
      notes: cleanNote,
      createdAt: bill.createdAt,
      updatedAt: bill.updatedAt,
      paidAmount: 0,
      remainingDue: totalAmount,
      payments: [],
    };
  });
}

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [, customer, portalState, invoiceBillIds] = await Promise.all([
    requireAdmin(),
    getCachedCustomerDetail(id),
    getCustomerPortalSecurityState(id),
    getInvoiceBillIdsCached(),
  ]);

  if (!customer) {
    notFound();
  }

  // Filter out any 0-amount placeholder bills
  const activeBills = customer.bills.filter((b) => Number(b.totalAmount) > 0);

  const billInfoMap = new Map(
    customer.bills.map((b) => [
      b.id,
      {
        directSettled: extractExplicitBillSettledAmount(b),
        status: b.status,
      },
    ])
  );

  // Exclude redundant dummy / duplicate billing settlement Payment records
  const formattedPayments: PaymentItem[] = customer.payments
    .filter((p) => Number(p.amount) > 0 && !isRedundantSettlementPayment(p, billInfoMap))
    .map((p) => {
      const amount = Number(p.amount);
      return {
        id: p.id,
        amount,
        paymentDate: p.paymentDate,
        createdAt: p.createdAt,
        updatedAt: (p as any).updatedAt || null,
        notes: p.notes,
        isActive: (p as any).isActive !== false,
        billNumber: p.bill?.billNumber || null,
        billId: p.billId || null,
      };
    });

  // Calculate bill rows & unified customer balance totals cleanly
  const calculatedBills: BillItem[] = calculateCustomerBills(activeBills, billInfoMap, invoiceBillIds);
  const {
    totalBilled,
    totalPaid,
    totalDue,
    totalCredit: totalJama,
    pendingBillsCount,
  } = computeCustomerLedgerTotals(activeBills, customer.payments);
  const totalSettledAndPaid = totalPaid;

  // Display bills in reverse chronological order (newest first)
  const displayBills = [...calculatedBills].sort(
    (a, b) => new Date(b.billDate).getTime() - new Date(a.billDate).getTime()
  );

  // Options for payment dropdown
  const pendingBillsOptions = displayBills
    .filter((b) => b.status !== 'PAID' && b.remainingDue > 0)
    .map((b) => ({
      id: b.id,
      billNumber: b.billNumber,
      totalAmount: b.totalAmount,
      remainingDue: b.remainingDue,
      billDate: b.billDate.toString(),
    }));

  return (
    <CustomerDetailHeader
      customer={{
        id: customer.id,
        name: customer.name,
        nameGu: customer.nameGu,
        phone: customer.phone,
        address: customer.address,
        addressGu: customer.addressGu,
        gstNumber: (customer as any).gstNumber || null,
        portalShareToken: portalState?.portalShareToken || null,
        notes: customer.notes,
        createdAt: customer.createdAt,
      }}
      metrics={{
        totalDue,
        totalJama,
        totalBilled,
        totalPaid: totalSettledAndPaid,
        totalBillsCount: customer.bills.length,
        pendingBillsCount,
      }}
      pendingBillsOptions={pendingBillsOptions}
    >
      <CustomerPortalAccessCard
        customerId={customer.id}
        customerName={customer.name}
        customerNameGu={customer.nameGu}
        customerPhone={customer.phone}
        initialEnabled={Boolean(portalState?.portalEnabled)}
        hasPin={Boolean(portalState?.portalPinHash)}
        currentPin={portalState?.portalPinPlain || null}
        initialShareToken={portalState?.portalShareToken || null}
      />
      <CustomerLedgerView
        customerId={customer.id}
        customerName={customer.name}
        customer={{
          name: customer.name,
          nameGu: customer.nameGu,
          phone: customer.phone,
          address: customer.address,
          addressGu: customer.addressGu,
          gstNumber: (customer as any).gstNumber || null,
        }}
        bills={displayBills}
        payments={formattedPayments}
      />
    </CustomerDetailHeader>
  );
}
