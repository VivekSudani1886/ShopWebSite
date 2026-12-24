import prisma from '@/lib/prisma';
import {
  computeCustomerLedgerTotals,
  extractExplicitBillSettledAmount,
  isRedundantSettlementPayment,
} from '@/lib/ledgerUtils';
import { generateAutoBillNumber } from '@/lib/utils';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export interface ISTDateRange {
  label: string;
  fileTag: string;
  monthKey: string;
  startDateStr: string;
  endDateStr: string;
  startUtc: Date;
  endUtc: Date;
}

export interface PeriodReportAttachment {
  filename: string;
  content: string;
  contentType: string;
}

export interface CustomerWiseDetailedRow {
  customerId: string;
  customerName: string;
  customerPhone: string;
  isoDate: string;
  timestamp: number;
  dateTimeIST: string;
  entryType: string;
  refNumber: string;
  billId?: string | null;
  attachmentUrl?: string | null;
  itemsCount?: number;
  billAmount: number;
  paidAmount: number;
  dueAtThatTime: number;
  afterTotalDue: number;
  paymentMethod: string;
  notes: string;
}

export interface CustomerWiseSummaryRow {
  customerId: string;
  name: string;
  phone: string;
  gstNumber: string;
  periodBillsCount: number;
  periodBilledAmount: number;
  periodPaymentsCount: number;
  periodPaidAmount: number;
  periodCashPaid: number;
  periodOnlinePaid: number;
  totalDue: number;
  totalCredit: number;
  pendingBillsCount: number;
}

export interface PeriodReportSummary {
  label: string;
  startDateStr: string;
  endDateStr: string;
  generatedAtIST: string;
  totalBillsCount: number;
  paidBillsCount: number;
  partialBillsCount: number;
  pendingBillsCount: number;
  totalBilledAmount: number;
  totalPaymentsCollected: number;
  totalPaymentsCount: number;
  cashCollected: number;
  onlineCollected: number;
  otherCollected: number;
  transactionsCount: number;
  customersWithDueCount: number;
  totalOutstandingDue: number;
  totalAdvanceCredit: number;
  cashbookInAmount: number;
  cashbookOutAmount: number;
  netCashFlow: number;
  cashbookEntries: Array<{
    id: string;
    isoDate: string;
    timestamp: number;
    dateTimeIST: string;
    entryType: 'IN' | 'OUT';
    category: string;
    partyName: string;
    paymentMethod: string;
    amount: number;
    notes: string;
  }>;
  customerWiseRows: CustomerWiseSummaryRow[];
  detailedEntries: CustomerWiseDetailedRow[];
  topDueCustomers: Array<{
    name: string;
    phone: string;
    totalDue: number;
    pendingBillsCount: number;
  }>;
}

export interface GeneratedPeriodReport {
  range: ISTDateRange;
  summary: PeriodReportSummary;
  attachments: PeriodReportAttachment[];
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getISTDateParts(date: Date = new Date()) {
  const ist = new Date(date.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1;
  const day = ist.getUTCDate();
  return {
    year,
    month,
    day,
    yyyyMm: `${year}-${pad2(month)}`,
    yyyyMmDd: `${year}-${pad2(month)}-${pad2(day)}`,
  };
}

export function formatDateTimeIST(value: Date | string): string {
  const d = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function getPreviousISTMonthRange(now: Date = new Date()): ISTDateRange {
  const { year, month } = getISTDateParts(now);
  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();

  const startDateStr = `${prevYear}-${pad2(prevMonth)}-01`;
  const endDateStr = `${prevYear}-${pad2(prevMonth)}-${pad2(lastDay)}`;
  const monthKey = `${prevYear}-${pad2(prevMonth)}`;

  const startUtc = new Date(`${startDateStr}T00:00:00.000+05:30`);
  const endUtc = new Date(`${endDateStr}T23:59:59.999+05:30`);
  const label = startUtc.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'long',
    year: 'numeric',
  });

  return {
    label,
    fileTag: monthKey,
    monthKey,
    startDateStr,
    endDateStr,
    startUtc,
    endUtc,
  };
}

export function getCustomISTDateRange(fromDateStr: string, toDateStr: string): ISTDateRange {
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const from = fromDateStr.trim();
  const to = toDateStr.trim();

  if (!datePattern.test(from) || !datePattern.test(to)) {
    throw new Error('Please provide valid From and To dates (YYYY-MM-DD).');
  }
  if (from > to) {
    throw new Error('From date cannot be after To date.');
  }

  const startUtc = new Date(`${from}T00:00:00.000+05:30`);
  const endUtc = new Date(`${to}T23:59:59.999+05:30`);
  if (Number.isNaN(startUtc.getTime()) || Number.isNaN(endUtc.getTime())) {
    throw new Error('Invalid date range.');
  }

  const fmtShort = (d: Date) =>
    d.toLocaleDateString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

  return {
    label: from === to ? fmtShort(startUtc) : `${fmtShort(startUtc)} – ${fmtShort(endUtc)}`,
    fileTag: from === to ? from : `${from}_to_${to}`,
    monthKey: from.slice(0, 7),
    startDateStr: from,
    endDateStr: to,
    startUtc,
    endUtc,
  };
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const str = String(value).replace(/\r?\n/g, ' ');
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  // UTF-8 BOM so Excel opens Gujarati/₹ symbols cleanly without garbled characters
  return `\uFEFF${lines.join('\r\n')}`;
}

export async function generateISTPeriodReport(
  range: ISTDateRange,
  customerId?: string
): Promise<GeneratedPeriodReport> {
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error('Database is not configured yet.');
  }
  const { startUtc, endUtc, fileTag, label, startDateStr, endDateStr } = range;
  const targetCustomerId = customerId && customerId !== 'ALL' ? customerId : undefined;

  const [bills, payments, customers, cashbookRawRows] = await Promise.all([
    prisma.bill.findMany({
      where: {
        isActive: true,
        totalAmount: { gt: 0 },
        billDate: { gte: startUtc, lte: endUtc },
        ...(targetCustomerId ? { customerId: targetCustomerId } : {}),
      },
      include: {
        customer: {
          select: { name: true, phone: true },
        },
        items: {
          select: { id: true },
        },
      },
      orderBy: { billDate: 'asc' },
    }),
    prisma.payment.findMany({
      where: {
        isActive: true,
        amount: { gt: 0 },
        paymentDate: { gte: startUtc, lte: endUtc },
        ...(targetCustomerId ? { customerId: targetCustomerId } : {}),
      },
      include: {
        customer: {
          select: { name: true, phone: true },
        },
        bill: {
          select: {
            id: true,
            billNumber: true,
            totalAmount: true,
            settledAmount: true,
            status: true,
            notes: true,
          },
        },
      },
      orderBy: { paymentDate: 'asc' },
    }),
    prisma.customer.findMany({
      where: targetCustomerId ? { id: targetCustomerId } : undefined,
      include: {
        bills: {
          where: { isActive: true, totalAmount: { gt: 0 } },
          select: {
            id: true,
            billNumber: true,
            billDate: true,
            totalAmount: true,
            settledAmount: true,
            settledAt: true,
            paymentMethod: true,
            status: true,
            isActive: true,
            attachmentUrl: true,
            notes: true,
            _count: { select: { items: true } },
          },
          orderBy: { billDate: 'asc' },
        },
        payments: {
          where: { isActive: true, amount: { gt: 0 } },
          select: {
            id: true,
            billId: true,
            paymentDate: true,
            paymentMethod: true,
            amount: true,
            isActive: true,
            notes: true,
          },
          orderBy: { paymentDate: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    }),
    !targetCustomerId
      ? prisma
          .$queryRawUnsafe<
            Array<{
              id: string;
              entryType: string;
              category: string;
              amount: any;
              paymentMethod: string | null;
              partyName: string | null;
              notes: string | null;
              entryDate: Date;
            }>
          >(
            `SELECT "id", "entryType", "category", "amount", "paymentMethod", "partyName", "notes", "entryDate"
             FROM "CashbookEntry"
             WHERE "isActive" = true AND "entryDate" >= $1 AND "entryDate" <= $2
             ORDER BY "entryDate" DESC`,
            startUtc,
            endUtc
          )
          .catch(() => [])
      : Promise.resolve([]),
  ]);

  let totalBilledAmount = 0;
  let paidBillsCount = 0;
  let partialBillsCount = 0;
  let pendingBillsCount = 0;

  // Track customer-wise period totals
  const periodByCustomer = new Map<
    string,
    {
      billsCount: number;
      billedAmount: number;
      paymentsCount: number;
      paidAmount: number;
      cashPaid: number;
      onlinePaid: number;
    }
  >();
  const ensurePeriodBucket = (customerId: string) => {
    let bucket = periodByCustomer.get(customerId);
    if (!bucket) {
      bucket = {
        billsCount: 0,
        billedAmount: 0,
        paymentsCount: 0,
        paidAmount: 0,
        cashPaid: 0,
        onlinePaid: 0,
      };
      periodByCustomer.set(customerId, bucket);
    }
    return bucket;
  };

  // Sort bills customer-wise (Customer Name A-Z, then Bill Date asc)
  const sortedBills = [...bills].sort((a, b) => {
    const nameCmp = (a.customer?.name || '').localeCompare(b.customer?.name || '', 'en', {
      sensitivity: 'base',
    });
    if (nameCmp !== 0) return nameCmp;
    return new Date(a.billDate).getTime() - new Date(b.billDate).getTime();
  });

  const billRows = sortedBills.map((b) => {
    const total = Number(b.totalAmount || 0);
    const subtotal = b.subtotal !== null && b.subtotal !== undefined ? Number(b.subtotal) : total;
    const paid = b.paymentReceived !== null && b.paymentReceived !== undefined ? Number(b.paymentReceived) : 0;
    const settled = b.settledAmount !== null && b.settledAmount !== undefined ? Number(b.settledAmount) : 0;
    const pending = Math.max(0, total - settled);

    totalBilledAmount += total;
    if (b.status === 'PAID') paidBillsCount++;
    else if (b.status === 'PARTIAL') partialBillsCount++;
    else pendingBillsCount++;

    if (b.customerId) {
      const bucket = ensurePeriodBucket(b.customerId);
      bucket.billsCount += 1;
      bucket.billedAmount += total;
    }

    return [
      b.customer?.name || '',
      b.customer?.phone || '',
      b.billNumber,
      formatDateTimeIST(b.billDate),
      b.items.length,
      subtotal.toFixed(2),
      total.toFixed(2),
      paid.toFixed(2),
      pending.toFixed(2),
      b.status,
      b.paymentMethod || '',
      b.notes || '',
    ];
  });

  // Build billInfoMap to exclude redundant settlement payments
  const paymentBillInfoMap = new Map<string, { directSettled: number | null; status?: string }>();
  for (const p of payments) {
    if (p.bill && !paymentBillInfoMap.has(p.bill.id)) {
      paymentBillInfoMap.set(p.bill.id, {
        directSettled: extractExplicitBillSettledAmount(p.bill),
        status: p.bill.status,
      });
    }
  }
  const activeNonRedundantPayments = payments.filter(
    (p) => !isRedundantSettlementPayment(p, paymentBillInfoMap)
  );

  let totalPaymentsCollected = 0;
  let cashCollected = 0;
  let onlineCollected = 0;
  let otherCollected = 0;
  let totalPaymentsCount = 0;

  for (const p of activeNonRedundantPayments) {
    const amt = Number(p.amount || 0);
    totalPaymentsCollected += amt;
    totalPaymentsCount += 1;
    const method = (p.paymentMethod || '').toUpperCase();
    const bucket = ensurePeriodBucket(p.customerId);
    bucket.paymentsCount += 1;
    bucket.paidAmount += amt;

    if (method.includes('CASH')) {
      cashCollected += amt;
      bucket.cashPaid += amt;
    } else if (method.includes('ONLINE') || method.includes('UPI') || method.includes('BANK')) {
      onlineCollected += amt;
      bucket.onlinePaid += amt;
    } else {
      otherCollected += amt;
    }
  }

  // Also include direct bill settlements (settledAt within range) that have no standalone Payment row
  for (const b of bills) {
    const direct = extractExplicitBillSettledAmount(b) ?? 0;
    if (direct > 0 && b.customerId) {
      totalPaymentsCollected += direct;
      totalPaymentsCount += 1;
      const method = (b.paymentMethod || '').toUpperCase();
      const bucket = ensurePeriodBucket(b.customerId);
      bucket.paymentsCount += 1;
      bucket.paidAmount += direct;
      if (method.includes('CASH')) {
        cashCollected += direct;
        bucket.cashPaid += direct;
      } else if (method.includes('ONLINE') || method.includes('UPI') || method.includes('BANK')) {
        onlineCollected += direct;
        bucket.onlinePaid += direct;
      } else {
        otherCollected += direct;
      }
    }
  }

  // Build exact chronological detailed entries per customer from active bills & active non-redundant payments
  const detailedEntries: CustomerWiseDetailedRow[] = [];
  for (const cust of customers) {
    const custBillInfo = new Map<string, { directSettled: number | null; status?: string }>();
    for (const cb of cust.bills) {
      custBillInfo.set(cb.id, {
        directSettled: extractExplicitBillSettledAmount(cb),
        status: cb.status,
      });
    }

    const timeline: Array<{
      date: Date;
      order: number;
      entryType: 'BILL' | 'PAYMENT';
      refNumber: string;
      billId: string | null;
      attachmentUrl: string | null;
      itemsCount: number;
      billAmount: number;
      paidAmount: number;
      paymentMethod: string;
      notes: string;
    }> = [];

    for (const cb of cust.bills) {
      const direct = extractExplicitBillSettledAmount(cb) ?? 0;
      timeline.push({
        date: new Date(cb.billDate),
        order: 0,
        entryType: 'BILL',
        refNumber: cb.billNumber,
        billId: cb.id,
        attachmentUrl: cb.attachmentUrl || null,
        itemsCount: cb._count?.items ?? 0,
        billAmount: Number(cb.totalAmount || 0),
        paidAmount: direct,
        paymentMethod: cb.paymentMethod || '',
        notes: cb.notes || '',
      });
    }

    for (const cp of cust.payments) {
      if (isRedundantSettlementPayment(cp, custBillInfo)) continue;
      timeline.push({
        date: new Date(cp.paymentDate),
        order: 1,
        entryType: 'PAYMENT',
        refNumber: generateAutoBillNumber(cp.paymentDate, 'PAYMENT'),
        billId: null,
        attachmentUrl: null,
        itemsCount: 0,
        billAmount: 0,
        paidAmount: Number(cp.amount || 0),
        paymentMethod: cp.paymentMethod || 'CASH',
        notes: cp.notes || '',
      });
    }

    timeline.sort((a, b) => {
      const tDiff = a.date.getTime() - b.date.getTime();
      return tDiff !== 0 ? tDiff : a.order - b.order;
    });

    let runningDue = 0;
    for (const item of timeline) {
      const dueBefore = runningDue;
      runningDue += item.billAmount - item.paidAmount;
      if (item.date >= startUtc && item.date <= endUtc) {
        detailedEntries.push({
          customerId: cust.id,
          customerName: cust.name,
          customerPhone: cust.phone,
          isoDate: getISTDateParts(item.date).yyyyMmDd,
          timestamp: item.date.getTime(),
          dateTimeIST: formatDateTimeIST(item.date),
          entryType: item.entryType,
          refNumber: item.refNumber,
          billId: item.billId,
          attachmentUrl: item.attachmentUrl,
          itemsCount: item.itemsCount,
          billAmount: item.billAmount,
          paidAmount: item.paidAmount,
          dueAtThatTime: dueBefore,
          afterTotalDue: runningDue,
          paymentMethod: item.paymentMethod,
          notes: item.notes,
        });
      }
    }
  }

  const transactionRows = detailedEntries.map((row) => [
    row.customerName,
    row.customerPhone,
    row.dateTimeIST,
    row.entryType,
    row.refNumber,
    row.billAmount.toFixed(2),
    row.paidAmount.toFixed(2),
    row.dueAtThatTime.toFixed(2),
    row.afterTotalDue.toFixed(2),
    row.paymentMethod,
    row.notes,
  ]);

  let totalOutstandingDue = 0;
  let totalAdvanceCredit = 0;
  const dueCustomers: Array<{
    name: string;
    phone: string;
    totalDue: number;
    pendingBillsCount: number;
  }> = [];
  const customerWiseRows: CustomerWiseSummaryRow[] = [];

  const customerSummaryCsvRows = customers.map((cust) => {
    const ledger = computeCustomerLedgerTotals(cust.bills, cust.payments);
    const periodStats = periodByCustomer.get(cust.id) || {
      billsCount: 0,
      billedAmount: 0,
      paymentsCount: 0,
      paidAmount: 0,
      cashPaid: 0,
      onlinePaid: 0,
    };

    totalOutstandingDue += ledger.totalDue;
    totalAdvanceCredit += ledger.totalCredit;

    if (ledger.totalDue > 0) {
      dueCustomers.push({
        name: cust.name,
        phone: cust.phone,
        totalDue: ledger.totalDue,
        pendingBillsCount: ledger.pendingBillsCount,
      });
    }

    if (
      periodStats.billsCount > 0 ||
      periodStats.paymentsCount > 0 ||
      ledger.totalDue > 0 ||
      ledger.totalCredit > 0
    ) {
      customerWiseRows.push({
        customerId: cust.id,
        name: cust.name,
        phone: cust.phone,
        gstNumber: cust.gstNumber || '',
        periodBillsCount: periodStats.billsCount,
        periodBilledAmount: periodStats.billedAmount,
        periodPaymentsCount: periodStats.paymentsCount,
        periodPaidAmount: periodStats.paidAmount,
        periodCashPaid: periodStats.cashPaid,
        periodOnlinePaid: periodStats.onlinePaid,
        totalDue: ledger.totalDue,
        totalCredit: ledger.totalCredit,
        pendingBillsCount: ledger.pendingBillsCount,
      });
    }

    return [
      cust.name,
      cust.phone,
      cust.gstNumber || '',
      periodStats.billsCount,
      periodStats.billedAmount.toFixed(2),
      periodStats.paymentsCount,
      periodStats.paidAmount.toFixed(2),
      periodStats.cashPaid.toFixed(2),
      periodStats.onlinePaid.toFixed(2),
      cust.bills.length,
      ledger.pendingBillsCount,
      ledger.totalBilled.toFixed(2),
      ledger.totalPaid.toFixed(2),
      ledger.totalDue.toFixed(2),
      ledger.totalCredit.toFixed(2),
    ];
  });

  dueCustomers.sort((a, b) => b.totalDue - a.totalDue);

  let cashbookInAmount = 0;
  let cashbookOutAmount = 0;
  const cashbookEntries = cashbookRawRows.map((row) => {
    const amt = Number(row.amount || 0);
    const eType: 'IN' | 'OUT' = row.entryType === 'IN' ? 'IN' : 'OUT';
    if (eType === 'IN') cashbookInAmount += amt;
    else cashbookOutAmount += amt;
    const entryDateObj = new Date(row.entryDate);
    return {
      id: row.id,
      isoDate: getISTDateParts(entryDateObj).yyyyMmDd,
      timestamp: entryDateObj.getTime(),
      dateTimeIST: formatDateTimeIST(entryDateObj),
      entryType: eType,
      category: row.category || (eType === 'IN' ? 'Other Income' : 'Stock Purchase'),
      partyName: row.partyName?.trim() || (eType === 'IN' ? 'Other Income' : 'Shop / Supplier'),
      paymentMethod: row.paymentMethod || 'CASH',
      amount: amt,
      notes: row.notes || '',
    };
  });
  const netCashFlow = totalPaymentsCollected + cashbookInAmount - cashbookOutAmount;

  const cashbookCsvRows = cashbookEntries.map((cb) => [
    cb.partyName,
    '-',
    cb.dateTimeIST,
    cb.entryType === 'IN' ? 'MONEY_IN' : 'EXPENSE',
    cb.category,
    cb.entryType === 'OUT' ? cb.amount.toFixed(2) : '0.00',
    cb.entryType === 'IN' ? cb.amount.toFixed(2) : '0.00',
    '0.00',
    '0.00',
    cb.paymentMethod,
    cb.notes || '',
  ]);

  const generatedAtIST = formatDateTimeIST(new Date());

  const attachments: PeriodReportAttachment[] = [
    {
      filename: `customer-wise-summary-${fileTag}.csv`,
      content: toCsv(
        [
          'Customer Name',
          'Phone',
          'GST Number',
          'Period Bills',
          'Period Billed (INR)',
          'Period Payments',
          'Period Paid (INR)',
          'Period Cash Paid (INR)',
          'Period Online/UPI Paid (INR)',
          'All-Time Bills',
          'Pending Bills',
          'All-Time Billed (INR)',
          'All-Time Paid (INR)',
          'Current Balance Due (INR)',
          'Current Advance Credit / Jama (INR)',
        ],
        customerSummaryCsvRows
      ),
      contentType: 'text/csv; charset=utf-8',
    },
    {
      filename: `customer-wise-bills-${fileTag}.csv`,
      content: toCsv(
        [
          'Customer Name',
          'Phone',
          'Bill Number',
          'Bill Date (IST)',
          'Items Count',
          'Subtotal (INR)',
          'Total Amount (INR)',
          'Payment Received (INR)',
          'Pending Amount (INR)',
          'Status',
          'Payment Method',
          'Notes',
        ],
        billRows
      ),
      contentType: 'text/csv; charset=utf-8',
    },
    {
      filename: `customer-wise-detailed-${fileTag}.csv`,
      content: toCsv(
        [
          'Customer Name',
          'Phone',
          'Date & Time (IST)',
          'Type',
          'Ref / Bill #',
          'Bill Amount (INR)',
          'Paid Amount (INR)',
          'Due at That Time (INR)',
          'After Total Due (INR)',
          'Payment Method',
          'Notes',
        ],
        [...transactionRows, ...cashbookCsvRows]
      ),
      contentType: 'text/csv; charset=utf-8',
    },
  ];

  return {
    range,
    summary: {
      label,
      startDateStr,
      endDateStr,
      generatedAtIST,
      totalBillsCount: bills.length,
      paidBillsCount,
      partialBillsCount,
      pendingBillsCount,
      totalBilledAmount,
      totalPaymentsCollected,
      totalPaymentsCount: payments.length,
      cashCollected,
      onlineCollected,
      otherCollected,
      transactionsCount: transactionRows.length,
      customersWithDueCount: dueCustomers.length,
      totalOutstandingDue,
      totalAdvanceCredit,
      cashbookInAmount,
      cashbookOutAmount,
      netCashFlow,
      cashbookEntries,
      customerWiseRows,
      detailedEntries,
      topDueCustomers: dueCustomers.slice(0, 15),
    },
    attachments,
  };
}
