'use server';

import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import {
  generateISTPeriodReport,
  getCustomISTDateRange,
} from '@/lib/monthlyReport';
import {
  isGmailSenderConfigured,
  sendOwnerPeriodReportEmail,
} from '@/lib/ownerMailer';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';
import type { PeriodReportSummary } from '@/lib/monthlyReport';

export async function getCustomerReportPreviewAction(
  fromDate: string,
  toDate: string,
  customerId?: string
) {
  await requireAdmin();

  if (isDummyMode()) {
    const store = getDummyStore();
    const targetCustId = customerId && customerId !== 'ALL' ? customerId : null;
    const custs = targetCustId
      ? store.customers.filter((c) => c.id === targetCustId)
      : store.customers;
    const bills = targetCustId
      ? store.bills.filter((b) => b.customer.id === targetCustId)
      : store.bills;

    const totalBilledAmount = bills.reduce((s, b) => s + b.totalAmount, 0);
    const totalPaymentsCollected = bills.reduce((s, b) => s + b.paymentReceived, 0);
    const cashCollected = bills
      .filter((b) => b.paymentMethod === 'CASH')
      .reduce((s, b) => s + b.paymentReceived, 0);
    const onlineCollected = bills
      .filter((b) => b.paymentMethod === 'UPI' || b.paymentMethod === 'BANK_TRANSFER')
      .reduce((s, b) => s + b.paymentReceived, 0);

    const customerWiseRows = custs.map((c) => {
      const cb = bills.filter((b) => b.customer.id === c.id);
      const billed = cb.reduce((s, b) => s + b.totalAmount, 0);
      const paid = cb.reduce((s, b) => s + b.paymentReceived, 0);
      const cash = cb.filter((b) => b.paymentMethod === 'CASH').reduce((s, b) => s + b.paymentReceived, 0);
      const online = cb
        .filter((b) => b.paymentMethod === 'UPI' || b.paymentMethod === 'BANK_TRANSFER')
        .reduce((s, b) => s + b.paymentReceived, 0);
      return {
        customerId: c.id,
        name: c.name,
        phone: c.phone,
        gstNumber: c.gstNumber || '',
        periodBillsCount: cb.length,
        periodBilledAmount: billed,
        periodPaymentsCount: cb.filter((b) => b.paymentReceived > 0).length,
        periodPaidAmount: paid,
        periodCashPaid: cash,
        periodOnlinePaid: online,
        totalDue: c.totalDue,
        totalCredit: c.totalJama,
        pendingBillsCount: c.pendingBillsCount,
      };
    });

    const detailedEntries = bills.map((b) => ({
      customerId: b.customer.id,
      customerName: b.customer.name,
      customerPhone: b.customer.phone,
      isoDate: b.billDate,
      timestamp: new Date(b.billDate).getTime(),
      dateTimeIST: new Date(b.billDate).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
      entryType: 'BILL',
      refNumber: b.billNumber,
      billId: b.id,
      attachmentUrl: b.attachmentUrl,
      itemsCount: b.itemCount,
      billAmount: b.totalAmount,
      paidAmount: b.paymentReceived,
      dueAtThatTime: Math.max(0, b.finalBalance),
      afterTotalDue: Math.max(0, b.finalBalance),
      paymentMethod: b.paymentMethod,
      notes: b.notes || '',
    }));

    const summary: PeriodReportSummary = {
      label: `${fromDate} to ${toDate}`,
      startDateStr: fromDate,
      endDateStr: toDate,
      generatedAtIST: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
      totalBillsCount: bills.length,
      paidBillsCount: bills.filter((b) => b.status === 'PAID').length,
      partialBillsCount: bills.filter((b) => b.status === 'PARTIAL').length,
      pendingBillsCount: bills.filter((b) => b.status === 'PENDING').length,
      totalBilledAmount,
      totalPaymentsCollected,
      totalPaymentsCount: bills.filter((b) => b.paymentReceived > 0).length,
      cashCollected,
      onlineCollected,
      otherCollected: Math.max(0, totalPaymentsCollected - cashCollected - onlineCollected),
      transactionsCount: detailedEntries.length,
      customersWithDueCount: custs.filter((c) => c.totalDue > 0).length,
      totalOutstandingDue: custs.reduce((s, c) => s + c.totalDue, 0),
      totalAdvanceCredit: custs.reduce((s, c) => s + c.totalJama, 0),
      cashbookInAmount: 0,
      cashbookOutAmount: 0,
      netCashFlow: totalPaymentsCollected,
      cashbookEntries: [],
      customerWiseRows,
      detailedEntries,
      topDueCustomers: custs
        .filter((c) => c.totalDue > 0)
        .map((c) => ({
          name: c.name,
          phone: c.phone,
          totalDue: c.totalDue,
          pendingBillsCount: c.pendingBillsCount,
        })),
    };

    const summaryCsv = [
      'Customer,Phone,Bills,Billed,Paid,Due,Credit',
      ...customerWiseRows.map(
        (r) => `"${r.name}","${r.phone}",${r.periodBillsCount},${r.periodBilledAmount},${r.periodPaidAmount},${r.totalDue},${r.totalCredit}`
      ),
    ].join('\n');

    const detailedCsv = [
      'Date,Customer,Bill#,Billed,Paid,Due,Method',
      ...detailedEntries.map(
        (e) => `"${e.dateTimeIST}","${e.customerName}","${e.refNumber}",${e.billAmount},${e.paidAmount},${e.afterTotalDue},"${e.paymentMethod}"`
      ),
    ].join('\n');

    return {
      success: true as const,
      summary,
      summaryCsv,
      detailedCsv,
      fileTag: `${fromDate}_to_${toDate}`,
    };
  }

  try {
    const range = getCustomISTDateRange(fromDate, toDate);
    const report = await generateISTPeriodReport(range, customerId);

    const summaryCsv =
      report.attachments.find((a) => a.filename.startsWith('customer-wise-summary'))?.content || '';
    const detailedCsv =
      report.attachments.find((a) => a.filename.startsWith('customer-wise-detailed'))?.content || '';

    return {
      success: true as const,
      summary: report.summary,
      summaryCsv,
      detailedCsv,
      fileTag: report.range.fileTag,
    };
  } catch (err: unknown) {
    return {
      success: false as const,
      error: err instanceof Error ? err.message : 'Failed to generate customer report.',
    };
  }
}

export async function sendCustomerReportEmailAction(
  fromDate: string,
  toDate: string,
  customerId?: string,
  lang: 'en' | 'gu' = 'en'
) {
  const currentUser = await requireAdmin();
  const toEmail = currentUser.email?.trim();

  if (!toEmail) {
    return {
      success: false as const,
      error: 'No email address is linked to your owner account.',
    };
  }

  if (!isGmailSenderConfigured()) {
    return {
      success: false as const,
      error: 'Email sender is not configured. Set SMTP_USER and SMTP_PASS in .env.',
    };
  }

  try {
    const range = getCustomISTDateRange(fromDate, toDate);
    const report = await generateISTPeriodReport(range, customerId);

    await sendOwnerPeriodReportEmail({
      to: toEmail,
      ownerName: currentUser.username,
      report,
      isManual: true,
      lang: lang === 'gu' ? 'gu' : 'en',
    });

    await prisma.activityLog.create({
      data: {
        userEmail: toEmail,
        action: 'CUSTOMER_REPORT_EMAILED',
        details: {
          customerId: customerId || 'ALL',
          fromDate: range.startDateStr,
          toDate: range.endDateStr,
          totalBills: report.summary.totalBillsCount,
          detailedEntries: report.summary.detailedEntries.length,
        },
      },
    });

    return {
      success: true as const,
      sentTo: toEmail,
      summary: report.summary,
    };
  } catch (err: unknown) {
    return {
      success: false as const,
      error: err instanceof Error ? err.message : 'Failed to send customer report email.',
    };
  }
}
