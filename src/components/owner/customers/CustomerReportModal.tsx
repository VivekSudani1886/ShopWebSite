'use client';

import { useState } from 'react';
import {
  X,
  FileSpreadsheet,
  Download,
  Send,
  Loader2,
  Search,
  Calendar,
} from 'lucide-react';
import {
  getCustomerReportPreviewAction,
  sendCustomerReportEmailAction,
} from '@/lib/customerReportActions';
import { openPrintableReportPdf } from '@/lib/customerReportPdf';
import type { PeriodReportSummary } from '@/lib/monthlyReport';
import type { CustomerSummary } from './CustomerListClient';

interface CustomerReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  customers: CustomerSummary[];
  defaultReportDates: {
    lastMonthFrom: string;
    lastMonthTo: string;
    thisMonthFrom: string;
    today: string;
  };
}

function formatINR(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  const hasFraction = Math.abs(rounded - Math.trunc(rounded)) > 0.001;
  return `₹${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export default function CustomerReportModal({
  isOpen,
  onClose,
  customers,
  defaultReportDates,
}: CustomerReportModalProps) {
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('ALL');
  const [fromDate, setFromDate] = useState<string>(defaultReportDates.lastMonthFrom);
  const [toDate, setToDate] = useState<string>(defaultReportDates.lastMonthTo);
  const [isLoading, setIsLoading] = useState(false);
  const [isEmailing, setIsEmailing] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [reportData, setReportData] = useState<{
    summary: PeriodReportSummary;
    detailedCsv: string;
    summaryCsv: string;
    fileTag: string;
  } | null>(null);

  if (!isOpen) return null;

  const handleLoadReport = async () => {
    setError('');
    setSuccessMsg('');
    setIsLoading(true);
    try {
      const res = await getCustomerReportPreviewAction(fromDate, toDate, selectedCustomerId);
      if (!res.success) {
        setError(res.error);
      } else {
        setReportData({
          summary: res.summary,
          detailedCsv: res.detailedCsv,
          summaryCsv: res.summaryCsv,
          fileTag: res.fileTag,
        });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load report.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownloadPdf = (type: 'detailed' | 'summary') => {
    if (!reportData) return;
    const s = reportData.summary;
    const summaryCards = [
      { label: 'Total Billed', value: formatINR(s.totalBilledAmount), tone: 'blue' as const },
      { label: 'Received', value: formatINR(s.totalPaymentsCollected), tone: 'green' as const },
      { label: 'Pending Due', value: formatINR(s.totalOutstandingDue), tone: 'red' as const },
      { label: 'Advance / Jama', value: formatINR(s.totalAdvanceCredit), tone: 'green' as const },
    ];

    if (type === 'summary') {
      openPrintableReportPdf({
        title: 'Customer Summary Report',
        subtitle: `${s.label} (${s.startDateStr} to ${s.endDateStr} IST)`,
        filename: `KSA_Customer_Summary_${reportData.fileTag}`,
        summaryCards,
        columns: ['Customer', 'Phone', 'Bills', 'Billed Amt', 'Paid Amt', 'Net Balance'],
        numericCols: [2, 3, 4, 5],
        rows: s.customerWiseRows.map((c) => [
          c.name,
          c.phone,
          String(c.periodBillsCount),
          formatINR(c.periodBilledAmount),
          formatINR(c.periodPaidAmount),
          c.totalDue > 0
            ? `Due ${formatINR(c.totalDue)}`
            : c.totalCredit > 0
              ? `Adv ${formatINR(c.totalCredit)}`
              : '₹0',
        ]),
      });
      return;
    }

    openPrintableReportPdf({
      title: 'Customer Detailed Report',
      subtitle: `${s.label} (${s.startDateStr} to ${s.endDateStr} IST)`,
      filename: `KSA_Customer_Detailed_${reportData.fileTag}`,
      summaryCards,
      columns: ['Date (IST)', 'Customer', 'Ref #', 'Type', 'Bill Amt', 'Paid', 'Net Balance'],
      numericCols: [4, 5, 6],
      rowDateKeys: s.detailedEntries.map((r) => (r.dateTimeIST || '').split(',')[0].trim()),
      rows: s.detailedEntries.map((r) => {
        const isInvoice =
          r.entryType === 'BILL' &&
          ((r.itemsCount ?? 0) === 0 || r.refNumber.startsWith('KSA_INVOICE_'));
        return [
          r.dateTimeIST,
          r.customerName,
          r.refNumber,
          isInvoice ? 'INVOICE' : r.entryType,
          r.billAmount > 0 ? formatINR(r.billAmount) : '—',
          r.paidAmount > 0 ? formatINR(r.paidAmount) : '—',
          r.afterTotalDue > 0
            ? `Due ${formatINR(r.afterTotalDue)}`
            : r.afterTotalDue < 0
              ? `Adv ${formatINR(Math.abs(r.afterTotalDue))}`
              : '₹0',
        ];
      }),
    });
  };

  const handleDownloadCsv = (type: 'detailed' | 'summary') => {
    if (!reportData) return;
    const content = type === 'detailed' ? reportData.detailedCsv : reportData.summaryCsv;
    const filename =
      type === 'detailed'
        ? `customer-wise-detailed-${reportData.fileTag}.csv`
        : `customer-wise-summary-${reportData.fileTag}.csv`;
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleSendEmail = async () => {
    setError('');
    setSuccessMsg('');
    setIsEmailing(true);
    try {
      const res = await sendCustomerReportEmailAction(fromDate, toDate, selectedCustomerId);
      if (!res.success) {
        setError(res.error);
      } else {
        setSuccessMsg(
          `Report (${res.summary.label}) emailed to ${res.sentTo} with 3 CSV attachments.`
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to email report.');
    } finally {
      setIsEmailing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-5xl max-h-[92vh] rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-6 py-3.5 border-b border-slate-200 bg-slate-50/90 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200">
              <FileSpreadsheet className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900">
                Customer-Wise Detailed Report (IST)
              </h2>
              <p className="text-[11px] text-slate-500">
                Bill amount, Ref #, Due at that time, Paid, and After Total Due
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Filter Controls */}
        <div className="p-4 sm:px-6 border-b border-slate-200 bg-white space-y-3 shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1 mr-1">
                <Calendar className="h-3.5 w-3.5" />
                Quick Range:
              </span>
              <button
                type="button"
                onClick={() => {
                  setFromDate(defaultReportDates.lastMonthFrom);
                  setToDate(defaultReportDates.lastMonthTo);
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
              >
                Last Month
              </button>
              <button
                type="button"
                onClick={() => {
                  setFromDate(defaultReportDates.thisMonthFrom);
                  setToDate(defaultReportDates.today);
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
              >
                This Month
              </button>
              <button
                type="button"
                onClick={() => {
                  setFromDate(defaultReportDates.today);
                  setToDate(defaultReportDates.today);
                }}
                className="px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
              >
                Today
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-4">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                Customer
              </label>
              <select
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              >
                <option value="ALL">All Customers ({customers.length})</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.phone})
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                From Date (IST)
              </label>
              <input
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                To Date (IST)
              </label>
              <input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="sm:col-span-2">
              <button
                type="button"
                disabled={isLoading || !fromDate || !toDate}
                onClick={handleLoadReport}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-3 py-2 text-xs sm:text-sm font-bold text-white shadow-xs transition-all cursor-pointer disabled:opacity-50"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                <span>{isLoading ? 'Loading...' : 'View'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {reportData && (
                <>
                  <button
                    type="button"
                    onClick={() => handleDownloadPdf('detailed')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-3 py-1.5 text-xs font-bold text-white shadow-2xs cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Detailed PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadPdf('summary')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white shadow-2xs cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Summary PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadCsv('detailed')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-blue-600" />
                    <span>Detailed CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadCsv('summary')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Summary CSV</span>
                  </button>
                </>
              )}
            </div>

            <button
              type="button"
              disabled={isEmailing || !fromDate || !toDate}
              onClick={handleSendEmail}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-all cursor-pointer disabled:opacity-50"
            >
              {isEmailing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>{isEmailing ? 'Sending Email...' : 'Email Report to Me'}</span>
            </button>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-800">
              {successMsg}
            </div>
          )}
        </div>

        {/* Report Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:px-6 space-y-4 bg-slate-50/50">
          {!reportData ? (
            <div className="py-12 text-center text-xs sm:text-sm text-slate-500">
              Select a customer &amp; date range above and click <strong>View</strong> to inspect the detailed customer-wise report, or click <strong>Email Report to Me</strong>.
            </div>
          ) : (
            <>
              {/* Top Period Summary */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    Billed ({reportData.summary.totalBillsCount} Bills)
                  </p>
                  <p className="text-sm sm:text-base font-extrabold text-slate-900 font-mono mt-0.5">
                    {formatINR(reportData.summary.totalBilledAmount)}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                  <p className="text-[10px] font-bold uppercase text-emerald-700">
                    Collected ({reportData.summary.totalPaymentsCount})
                  </p>
                  <p className="text-sm sm:text-base font-extrabold text-emerald-700 font-mono mt-0.5">
                    {formatINR(reportData.summary.totalPaymentsCollected)}
                  </p>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50/70 p-3">
                  <p className="text-[10px] font-bold uppercase text-red-700">Total Pending Due</p>
                  <p className="text-sm sm:text-base font-extrabold text-red-600 font-mono mt-0.5">
                    {formatINR(reportData.summary.totalOutstandingDue)}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Advance Credit</p>
                  <p className="text-sm sm:text-base font-extrabold text-slate-900 font-mono mt-0.5">
                    {formatINR(reportData.summary.totalAdvanceCredit)}
                  </p>
                </div>
              </div>

              {/* Customer-Wise Detailed Table */}
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-3.5 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    Detailed Entries ({reportData.summary.detailedEntries.length})
                  </h3>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {reportData.summary.label}
                  </span>
                </div>

                {reportData.summary.detailedEntries.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No bills or transactions found for this customer/date range.
                  </div>
                ) : (
                  <>
                    {/* Mobile Cards (< sm): Zero horizontal scroll */}
                    <div className="sm:hidden divide-y divide-slate-100">
                      {reportData.summary.detailedEntries.map((row, idx) => (
                        <div key={`${row.customerId}-${row.refNumber}-${idx}`} className="p-3 space-y-2 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 truncate">{row.customerName}</p>
                              <p className="text-[10.5px] text-slate-500">{row.dateTimeIST}</p>
                            </div>
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold shrink-0">
                              {row.entryType}
                              {row.paymentMethod ? ` • ${row.paymentMethod}` : ''}
                            </span>
                          </div>
                          <p className="font-mono text-[11px] font-semibold text-slate-800 break-all">
                            {row.refNumber}
                          </p>
                          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-50 border border-slate-100 p-2 text-[11px]">
                            <div>
                              <span className="text-slate-400 block">Bill Amt</span>
                              <span className="font-mono font-bold text-slate-900">
                                {row.billAmount > 0 ? formatINR(row.billAmount) : '—'}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-slate-400 block">Due Before</span>
                              <span className="font-mono font-semibold text-slate-600">
                                {formatINR(row.dueAtThatTime)}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block">Paid</span>
                              <span className="font-mono font-bold text-emerald-700">
                                {row.paidAmount > 0 ? formatINR(row.paidAmount) : '—'}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-slate-400 block">After Total Due</span>
                              <span
                                className={`font-mono font-extrabold ${
                                  row.afterTotalDue > 0 ? 'text-red-600' : 'text-emerald-700'
                                }`}
                              >
                                {formatINR(row.afterTotalDue)}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table (>= sm) */}
                    <div className="hidden sm:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/80 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                            <th className="px-3 py-2">Customer &amp; Date (IST)</th>
                            <th className="px-3 py-2">Ref # / Type</th>
                            <th className="px-3 py-2 text-right">Bill Amt</th>
                            <th className="px-3 py-2 text-right">Due Before</th>
                            <th className="px-3 py-2 text-right">Paid</th>
                            <th className="px-3 py-2 text-right">After Total Due</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {reportData.summary.detailedEntries.map((row, idx) => (
                            <tr key={`${row.customerId}-${row.refNumber}-${idx}`} className="hover:bg-slate-50/80">
                              <td className="px-3 py-2">
                                <p className="font-bold text-slate-900">{row.customerName}</p>
                                <p className="text-[10.5px] text-slate-500">{row.dateTimeIST}</p>
                              </td>
                              <td className="px-3 py-2">
                                <p className="font-mono font-semibold text-slate-800">{row.refNumber}</p>
                                <p className="text-[10.5px] text-slate-500">
                                  {row.entryType}
                                  {row.paymentMethod ? ` • ${row.paymentMethod}` : ''}
                                </p>
                              </td>
                              <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900">
                                {row.billAmount > 0 ? formatINR(row.billAmount) : '—'}
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-slate-600">
                                {formatINR(row.dueAtThatTime)}
                              </td>
                              <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-700">
                                {row.paidAmount > 0 ? formatINR(row.paidAmount) : '—'}
                              </td>
                              <td
                                className={`px-3 py-2 text-right font-mono font-bold ${
                                  row.afterTotalDue > 0 ? 'text-red-600' : 'text-emerald-700'
                                }`}
                              >
                                {formatINR(row.afterTotalDue)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
