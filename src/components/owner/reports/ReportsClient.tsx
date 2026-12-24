'use client';

import { useState, useMemo, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  FileSpreadsheet,
  Send,
  Loader2,
  Search,
  Calendar,
  Printer,
  Users,
  ReceiptText,
  IndianRupee,
  Wallet,
  CheckCircle2,
  AlertCircle,
  Download,
  Plus,
  Minus,
  X,
  TrendingUp,
  ArrowUpRight,
  Banknote,
  Image as ImageIcon,
} from 'lucide-react';
import { toast } from 'sonner';
import { downloadAttachmentImage } from '@/lib/downloadAttachment';
import {
  getCustomerReportPreviewAction,
  sendCustomerReportEmailAction,
} from '@/lib/customerReportActions';
import {
  createCashbookEntryAction,
  toggleCashbookEntryActiveAction,
} from '@/lib/cashbookActions';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import type { PeriodReportSummary } from '@/lib/monthlyReport';

interface ReportCustomerOption {
  id: string;
  name: string;
  phone: string;
}

interface ReportsClientProps {
  customers: ReportCustomerOption[];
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

function formatDateGroupHeader(isoDate: string): {
  dayNum: string;
  dateLabel: string;
  weekday: string;
} {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) {
    return { dayNum: '--', dateLabel: isoDate, weekday: '' };
  }
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const dateLabel = dt.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const weekday = dt.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
  });
  return {
    dayNum: String(d).padStart(2, '0'),
    dateLabel,
    weekday,
  };
}

export default function ReportsClient({
  customers,
  defaultReportDates,
}: ReportsClientProps) {
  const shop = useShopSettings();
  const router = useRouter();
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('ALL');
  const [fromDate, setFromDate] = useState<string>(defaultReportDates.thisMonthFrom);
  const [toDate, setToDate] = useState<string>(defaultReportDates.today);
  const [isLoading, setIsLoading] = useState(false);
  const [isEmailing, setIsEmailing] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [activeTab, setActiveTab] = useState<'summary' | 'detailed'>('summary');
  const [detailTypeFilter, setDetailTypeFilter] = useState<
    'ALL' | 'BILL' | 'PAYMENT' | 'EXPENSE' | 'MONEY_IN'
  >('ALL');
  const [tableSearch, setTableSearch] = useState('');
  const [emailLang, setEmailLang] = useState<'en' | 'gu'>('en');
  const [summary, setSummary] = useState<PeriodReportSummary | null>(null);
  const [csvExport, setCsvExport] = useState<{
    summaryCsv: string;
    detailedCsv: string;
    fileTag: string;
  } | null>(null);

  // Money In / Purchase & Expense Modal inside Reports
  const [cashModalOpen, setCashModalOpen] = useState(false);
  const [cashType, setCashType] = useState<'IN' | 'OUT'>('OUT');
  const [cashCategory, setCashCategory] = useState('Stock Purchase');
  const [cashAmount, setCashAmount] = useState('');
  const [cashMethod, setCashMethod] = useState('CASH');
  const [cashParty, setCashParty] = useState('');
  const [cashNotes, setCashNotes] = useState('');
  const [cashDate, setCashDate] = useState(() => defaultReportDates.today);
  const [isSavingCash, setIsSavingCash] = useState(false);
  const isSavingCashRef = useRef(false);
  const [previewAttachment, setPreviewAttachment] = useState<{
    url: string;
    billNumber: string;
  } | null>(null);

  const openCashModal = (type: 'IN' | 'OUT') => {
    setCashType(type);
    setCashCategory(type === 'OUT' ? 'Stock Purchase' : 'Other Income');
    setCashAmount('');
    setCashMethod('CASH');
    setCashParty('');
    setCashNotes('');
    setCashDate(defaultReportDates.today);
    setCashModalOpen(true);
  };

  const handleSaveCashEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingCashRef.current) return;
    const amt = parseFloat(cashAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error('Please enter a valid amount > 0');
      return;
    }
    isSavingCashRef.current = true;
    setIsSavingCash(true);
    try {
      const entryIso = cashDate
        ? new Date(`${cashDate}T12:00:00+05:30`).toISOString()
        : new Date().toISOString();
      const res = await createCashbookEntryAction({
        entryType: cashType,
        category: cashCategory,
        amount: amt,
        paymentMethod: cashMethod,
        partyName: cashParty,
        notes: cashNotes,
        entryDate: entryIso,
      });
      if (!res.success) {
        toast.error(res.error || 'Failed to save entry');
        return;
      }
      toast.success(cashType === 'OUT' ? 'Purchase / Expense added!' : 'Money In recorded!');
      setCashModalOpen(false);
      await loadReport();
      router.refresh();
    } finally {
      isSavingCashRef.current = false;
      setIsSavingCash(false);
    }
  };

  const loadReport = async (
    fDate = fromDate,
    tDate = toDate
  ) => {
    if (!fDate || !tDate) return;
    setError('');
    setSuccessMsg('');
    setIsLoading(true);
    try {
      const res = await getCustomerReportPreviewAction(fDate, tDate, 'ALL');
      if (!res.success) {
        setError(res.error);
      } else {
        setSummary(res.summary);
        setCsvExport({
          summaryCsv: res.summaryCsv,
          detailedCsv: res.detailedCsv,
          fileTag: res.fileTag,
        });
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load report.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownloadCsv = (type: 'summary' | 'detailed') => {
    if (!csvExport) return;
    const content = type === 'summary' ? csvExport.summaryCsv : csvExport.detailedCsv;
    const filename =
      type === 'summary'
        ? `customer-wise-summary-${csvExport.fileTag}.csv`
        : `customer-wise-detailed-${csvExport.fileTag}.csv`;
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
      const res = await sendCustomerReportEmailAction(
        fromDate,
        toDate,
        selectedCustomerId,
        emailLang
      );
      if (!res.success) {
        setError(res.error);
      } else {
        setSuccessMsg(
          `Report (${res.summary.label}) emailed to ${res.sentTo} in ${emailLang === 'gu' ? 'Gujarati' : 'English'} successfully.`
        );
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to email report.');
    } finally {
      setIsEmailing(false);
    }
  };

  const applyQuickRange = (f: string, t: string) => {
    setFromDate(f);
    setToDate(t);
  };

  const isTodayActive =
    fromDate === defaultReportDates.today && toDate === defaultReportDates.today;
  const isThisMonthActive =
    fromDate === defaultReportDates.thisMonthFrom && toDate === defaultReportDates.today;
  const isLastMonthActive =
    fromDate === defaultReportDates.lastMonthFrom &&
    toDate === defaultReportDates.lastMonthTo;

  const filteredCustomerRows = useMemo(() => {
    if (!summary) return [];
    const q = tableSearch.trim().toLowerCase();
    return summary.customerWiseRows.filter((c) => {
      if (selectedCustomerId !== 'ALL' && c.customerId !== selectedCustomerId) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
      );
    });
  }, [summary, tableSearch, selectedCustomerId]);

  // Category-wise breakdown for Purchases / Expenses & Money In (shown inside Summary tab)
  const cashbookCategorySummary = useMemo(() => {
    if (!summary?.cashbookEntries) return { outCategories: [], inCategories: [] };
    const outMap = new Map<string, { category: string; count: number; total: number }>();
    const inMap = new Map<string, { category: string; count: number; total: number }>();
    for (const cb of summary.cashbookEntries) {
      const target = cb.entryType === 'OUT' ? outMap : inMap;
      const existing = target.get(cb.category) || {
        category: cb.category,
        count: 0,
        total: 0,
      };
      existing.count += 1;
      existing.total += cb.amount;
      target.set(cb.category, existing);
    }
    return {
      outCategories: Array.from(outMap.values()).sort((a, b) => b.total - a.total),
      inCategories: Array.from(inMap.values()).sort((a, b) => b.total - a.total),
    };
  }, [summary]);

  type UnifiedDetailItem =
    | {
        kind: 'BILL' | 'PAYMENT';
        key: string;
        isoDate: string;
        timestamp: number;
        dateTimeIST: string;
        title: string;
        subtitle: string;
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
    | {
        kind: 'EXPENSE' | 'MONEY_IN';
        key: string;
        id: string;
        isoDate: string;
        timestamp: number;
        dateTimeIST: string;
        title: string;
        subtitle: string;
        category: string;
        paymentMethod: string;
        amount: number;
        notes: string;
      };

  const unifiedDateGroups = useMemo(() => {
    if (!summary) return [];
    const q = tableSearch.trim().toLowerCase();
    const items: UnifiedDetailItem[] = [];

    for (const row of summary.detailedEntries) {
      if (selectedCustomerId !== 'ALL' && row.customerId !== selectedCustomerId) continue;
      const kind: 'BILL' | 'PAYMENT' = row.entryType === 'BILL' ? 'BILL' : 'PAYMENT';
      if (detailTypeFilter !== 'ALL' && detailTypeFilter !== kind) continue;
      if (q) {
        const hay = `${row.customerName} ${row.customerPhone} ${row.refNumber} ${row.entryType} ${row.paymentMethod} ${row.notes}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      items.push({
        kind,
        key: `cust-${row.customerId}-${row.refNumber}-${row.timestamp}`,
        isoDate: row.isoDate || '1970-01-01',
        timestamp: row.timestamp || 0,
        dateTimeIST: row.dateTimeIST,
        title: row.customerName,
        subtitle: row.customerPhone,
        refNumber: row.refNumber,
        billId: row.billId,
        attachmentUrl: row.attachmentUrl || null,
        itemsCount: row.itemsCount ?? 0,
        billAmount: row.billAmount,
        paidAmount: row.paidAmount,
        dueAtThatTime: row.dueAtThatTime,
        afterTotalDue: row.afterTotalDue,
        paymentMethod: row.paymentMethod,
        notes: row.notes,
      });
    }

    for (const cb of summary.cashbookEntries || []) {
      if (selectedCustomerId !== 'ALL') continue;
      const kind: 'EXPENSE' | 'MONEY_IN' = cb.entryType === 'OUT' ? 'EXPENSE' : 'MONEY_IN';
      if (detailTypeFilter !== 'ALL' && detailTypeFilter !== kind) continue;
      if (q) {
        const hay = `${cb.category} ${cb.partyName} ${cb.paymentMethod} ${cb.notes} ${kind}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      items.push({
        kind,
        key: `cb-${cb.id}`,
        id: cb.id,
        isoDate: cb.isoDate || '1970-01-01',
        timestamp: cb.timestamp || 0,
        dateTimeIST: cb.dateTimeIST,
        title: cb.partyName,
        subtitle: cb.category,
        category: cb.category,
        paymentMethod: cb.paymentMethod,
        amount: cb.amount,
        notes: cb.notes,
      });
    }

    items.sort((a, b) => b.timestamp - a.timestamp);

    const groupMap = new Map<
      string,
      {
        isoDate: string;
        dayNum: string;
        dateLabel: string;
        weekday: string;
        totalBilled: number;
        totalCashIn: number;
        totalExpense: number;
        items: UnifiedDetailItem[];
      }
    >();

    for (const item of items) {
      let grp = groupMap.get(item.isoDate);
      if (!grp) {
        const meta = formatDateGroupHeader(item.isoDate);
        grp = {
          isoDate: item.isoDate,
          dayNum: meta.dayNum,
          dateLabel: meta.dateLabel,
          weekday: meta.weekday,
          totalBilled: 0,
          totalCashIn: 0,
          totalExpense: 0,
          items: [],
        };
        groupMap.set(item.isoDate, grp);
      }
      if (item.kind === 'BILL') {
        grp.totalBilled += item.billAmount;
        grp.totalCashIn += item.paidAmount;
      } else if (item.kind === 'PAYMENT') {
        grp.totalCashIn += item.paidAmount;
      } else if (item.kind === 'MONEY_IN') {
        grp.totalCashIn += item.amount;
      } else if (item.kind === 'EXPENSE') {
        grp.totalExpense += item.amount;
      }
      grp.items.push(item);
    }

    return Array.from(groupMap.values()).sort((a, b) =>
      b.isoDate.localeCompare(a.isoDate)
    );
  }, [summary, tableSearch, detailTypeFilter, selectedCustomerId]);

  const selectedCustomerObj = useMemo(() => {
    if (!summary || selectedCustomerId === 'ALL') return null;
    const row = summary.customerWiseRows.find((c) => c.customerId === selectedCustomerId);
    if (row) return row;
    const opt = customers.find((c) => c.id === selectedCustomerId);
    return {
      customerId: selectedCustomerId,
      name: opt?.name || 'Customer',
      phone: opt?.phone || '',
      gstNumber: '',
      periodBillsCount: 0,
      periodBilledAmount: 0,
      periodPaymentsCount: 0,
      periodPaidAmount: 0,
      periodCashPaid: 0,
      periodOnlinePaid: 0,
      totalDue: 0,
      totalCredit: 0,
      pendingBillsCount: 0,
    };
  }, [summary, selectedCustomerId, customers]);

  const totalUnifiedCount = useMemo(() => {
    if (!summary) return 0;
    if (selectedCustomerId !== 'ALL') {
      return summary.detailedEntries.filter((r) => r.customerId === selectedCustomerId).length;
    }
    return summary.detailedEntries.length + (summary.cashbookEntries?.length || 0);
  }, [summary, selectedCustomerId]);

  useEffect(() => {
    void loadReport(defaultReportDates.thisMonthFrom, defaultReportDates.today);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="w-full space-y-3.5 sm:space-y-4 font-sans pb-8">
      {/* Top Actions */}
      <div className="flex justify-end print:hidden">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => openCashModal('OUT')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 px-3 py-2 text-xs font-bold text-white shadow-xs transition-all cursor-pointer"
          >
            <Minus className="h-3.5 w-3.5 stroke-[3] shrink-0" />
            <span className="truncate">Add Expense</span>
          </button>
          <button
            type="button"
            onClick={() => openCashModal('IN')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-2 text-xs font-bold text-white shadow-xs transition-all cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 stroke-[3] shrink-0" />
            <span className="truncate">Add Money In</span>
          </button>
          {summary && csvExport && (
            <>
              <button
                type="button"
                onClick={() => handleDownloadCsv('summary')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 px-3 py-2 text-xs font-bold text-blue-700 shadow-2xs transition-all cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>Summary CSV</span>
              </button>
              <button
                type="button"
                onClick={() => handleDownloadCsv('detailed')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-purple-200 bg-purple-50 hover:bg-purple-100 px-3 py-2 text-xs font-bold text-purple-700 shadow-2xs transition-all cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>Detailed CSV</span>
              </button>
            </>
          )}
          {summary && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 shadow-2xs transition-all cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5 text-slate-600 shrink-0" />
              <span>Print / PDF</span>
            </button>
          )}
          <div className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-0.5 shadow-2xs">
            <span className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Email:
            </span>
            <button
              type="button"
              onClick={() => setEmailLang('en')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                emailLang === 'en'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setEmailLang('gu')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                emailLang === 'gu'
                  ? 'bg-blue-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              ગુજ
            </button>
          </div>
          <button
            type="button"
            disabled={isEmailing || !fromDate || !toDate}
            onClick={handleSendEmail}
            className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            {isEmailing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            <span>{isEmailing ? 'Sending Email...' : 'Email Report'}</span>
          </button>
        </div>
      </div>

      {/* Print-Only Branded Header */}
      {summary && (
        <div className="hidden print:block border-b-2 border-slate-900 pb-3 mb-4">
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-xl font-black uppercase text-slate-950">
                {shop.shopNameEn} — Business Report
              </h1>
              <p className="text-xs text-slate-600 mt-0.5">
                {summary.label} ({summary.startDateStr} to {summary.endDateStr} IST)
              </p>
            </div>
            <div className="text-right text-xs text-slate-500">
              Generated: {summary.generatedAtIST} (IST)
            </div>
          </div>
        </div>
      )}

      {/* Date Range Filter Card + Separate Customer Filter Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 print:hidden">
        {/* Card 1: Date Range Only */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1 mr-1">
              <Calendar className="h-3.5 w-3.5" />
              Quick Range:
            </span>
            <button
              type="button"
              onClick={() => applyQuickRange(defaultReportDates.today, defaultReportDates.today)}
              className={`px-3 py-1 rounded-lg border text-[11px] font-bold transition-all cursor-pointer ${
                isTodayActive
                  ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                  : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() =>
                applyQuickRange(defaultReportDates.thisMonthFrom, defaultReportDates.today)
              }
              className={`px-3 py-1 rounded-lg border text-[11px] font-bold transition-all cursor-pointer ${
                isThisMonthActive
                  ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                  : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
              }`}
            >
              This Month
            </button>
            <button
              type="button"
              onClick={() =>
                applyQuickRange(
                  defaultReportDates.lastMonthFrom,
                  defaultReportDates.lastMonthTo
                )
              }
              className={`px-3 py-1 rounded-lg border text-[11px] font-bold transition-all cursor-pointer ${
                isLastMonthActive
                  ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                  : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
              }`}
            >
              Last Month
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
            <div className="sm:col-span-5">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                From Date (IST)
              </label>
              <input
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 sm:px-3 py-2 text-sm sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                To Date (IST)
              </label>
              <input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(e) => setToDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 sm:px-3 py-2 text-sm sm:text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </div>

            <div className="col-span-2 sm:col-span-2">
              <button
                type="button"
                disabled={isLoading || !fromDate || !toDate}
                onClick={() => loadReport()}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 px-3 py-2.5 sm:py-2 text-xs sm:text-sm font-bold text-white shadow-xs transition-all cursor-pointer disabled:opacity-50"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                <span>{isLoading ? 'Loading...' : 'View Report'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Card 2: Separate Optional Customer Filter */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 shadow-xs flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-blue-600" />
              Customer Filter <span className="text-slate-400 font-medium">(Optional)</span>
            </span>
            {selectedCustomerId !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedCustomerId('ALL')}
                className="text-[11px] font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                Reset to All
              </button>
            )}
          </div>

          <div>
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              aria-label="Optional Customer Filter"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm sm:text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="ALL">All Customers ({customers.length})</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.phone})
                </option>
              ))}
            </select>
            <p className="text-[10.5px] text-slate-400 mt-1.5">
              Choose All Customers or pick a specific customer anytime.
            </p>
          </div>
        </div>
      </div>

      {/* Status Messages */}
      {(error || successMsg) && (
        <div className="space-y-2 print:hidden">

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-semibold text-red-700 flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {successMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}
        </div>
      )}

      {/* Report Content */}
      {isLoading && !summary ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="h-7 w-7 animate-spin text-blue-600" />
          <p className="text-xs sm:text-sm font-semibold">Loading report data...</p>
        </div>
      ) : !summary ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs sm:text-sm text-slate-500">
          Select a date range above and click <strong>View Report</strong> to load the report.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Active Customer Filter Banner (when a particular customer is chosen) */}
          {selectedCustomerObj && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-blue-950">
                <Users className="w-4 h-4 text-blue-600 shrink-0" />
                <span>
                  Customer Report: <span className="font-black">{selectedCustomerObj.name}</span>
                  {selectedCustomerObj.phone ? ` (${selectedCustomerObj.phone})` : ''}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomerId('ALL')}
                className="inline-flex items-center gap-1 rounded-lg bg-white border border-blue-200 hover:bg-blue-100 px-2.5 py-1 text-[11px] font-bold text-blue-700 cursor-pointer print:hidden"
              >
                <X className="w-3 h-3" />
                <span>Show All Customers</span>
              </button>
            </div>
          )}

          {/* KPI Financial Summary Cards (3-col for single customer, 6-col for All Customers) */}
          {selectedCustomerObj ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                <div className="flex items-center justify-between gap-1.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 truncate">
                    Customer Billed
                  </p>
                  <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                    <ReceiptText className="w-3.5 h-3.5" />
                  </span>
                </div>
                <p className="text-base sm:text-lg font-black text-slate-900 font-mono mt-1.5 truncate">
                  {formatINR(selectedCustomerObj.periodBilledAmount)}
                </p>
                <p className="text-[10.5px] text-slate-500 mt-1 font-medium truncate">
                  {selectedCustomerObj.periodBillsCount} Bills in period
                </p>
              </div>

              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/55 p-3.5 shadow-2xs">
                <div className="flex items-center justify-between gap-1.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 truncate">
                    Customer Received ({selectedCustomerObj.periodPaymentsCount})
                  </p>
                  <span className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Banknote className="w-3.5 h-3.5" />
                  </span>
                </div>
                <p className="text-base sm:text-lg font-black text-emerald-700 font-mono mt-1.5 truncate">
                  {formatINR(selectedCustomerObj.periodPaidAmount)}
                </p>
                <p className="text-[10.5px] text-emerald-700/90 mt-1 font-medium truncate">
                  Cash: {formatINR(selectedCustomerObj.periodCashPaid)} • Online:{' '}
                  {formatINR(selectedCustomerObj.periodOnlinePaid)}
                </p>
              </div>

              <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-3.5 shadow-2xs">
                <div className="flex items-center justify-between gap-1.5">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700 truncate">
                    Current Balance
                  </p>
                  <span className="w-6 h-6 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                    <IndianRupee className="w-3.5 h-3.5" />
                  </span>
                </div>
                <p
                  className={`text-base sm:text-lg font-black font-mono mt-1.5 truncate ${
                    selectedCustomerObj.totalDue > 0
                      ? 'text-rose-600'
                      : selectedCustomerObj.totalCredit > 0
                        ? 'text-emerald-700'
                        : 'text-slate-700'
                  }`}
                >
                  {selectedCustomerObj.totalDue > 0
                    ? `Due ${formatINR(selectedCustomerObj.totalDue)}`
                    : selectedCustomerObj.totalCredit > 0
                      ? `Credit ${formatINR(selectedCustomerObj.totalCredit)}`
                      : 'Settled'}
                </p>
                <p className="text-[10.5px] text-rose-700/90 mt-1 font-medium truncate">
                  {selectedCustomerObj.pendingBillsCount} pending bills
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 sm:gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 truncate">
                  Total Billed
                </p>
                <span className="w-6 h-6 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                  <ReceiptText className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-base sm:text-lg font-black text-slate-900 font-mono mt-1.5 truncate">
                {formatINR(summary.totalBilledAmount)}
              </p>
              <p className="text-[10.5px] text-slate-500 mt-1 font-medium truncate">
                {summary.totalBillsCount} Bills ({summary.paidBillsCount} Paid •{' '}
                {summary.pendingBillsCount} Pending)
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/55 p-3.5 shadow-2xs">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 truncate">
                  Cust Received ({summary.totalPaymentsCount})
                </p>
                <span className="w-6 h-6 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                  <Banknote className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-base sm:text-lg font-black text-emerald-700 font-mono mt-1.5 truncate">
                {formatINR(summary.totalPaymentsCollected)}
              </p>
              <p className="text-[10.5px] text-emerald-700/90 mt-1 font-medium truncate">
                Cash: {formatINR(summary.cashCollected)} • Online:{' '}
                {formatINR(summary.onlineCollected)}
              </p>
            </div>

            <div className="rounded-2xl border border-teal-200 bg-teal-50/55 p-3.5 shadow-2xs">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-teal-800 truncate">
                  Other Money In
                </p>
                <span className="w-6 h-6 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                  <Plus className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-base sm:text-lg font-black text-teal-800 font-mono mt-1.5 truncate">
                {formatINR(summary.cashbookInAmount || 0)}
              </p>
              <p className="text-[10.5px] text-teal-700/80 mt-1 font-medium truncate">
                {(summary.cashbookEntries || []).filter((c) => c.entryType === 'IN').length} extra receipts
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5 shadow-2xs">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-amber-900 truncate">
                  Purchases &amp; Exp
                </p>
                <span className="w-6 h-6 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-base sm:text-lg font-black text-rose-700 font-mono mt-1.5 truncate">
                {formatINR(summary.cashbookOutAmount || 0)}
              </p>
              <p className="text-[10.5px] text-amber-800 mt-1 font-medium truncate">
                {(summary.cashbookEntries || []).filter((c) => c.entryType === 'OUT').length} expense entries
              </p>
            </div>

            <div className="rounded-2xl border border-blue-200 bg-blue-50/60 p-3.5 shadow-2xs">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-blue-900 truncate">
                  Net Cash Flow
                </p>
                <span className="w-6 h-6 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                  <TrendingUp className="w-3.5 h-3.5" />
                </span>
              </div>
              <p
                className={`text-base sm:text-lg font-black font-mono mt-1.5 truncate ${
                  (summary.netCashFlow ?? 0) >= 0 ? 'text-blue-800' : 'text-rose-700'
                }`}
              >
                {(summary.netCashFlow ?? 0) < 0
                  ? `−${formatINR(Math.abs(summary.netCashFlow ?? 0))}`
                  : formatINR(summary.netCashFlow ?? 0)}
              </p>
              <p className="text-[10.5px] text-blue-700/80 mt-1 font-medium truncate">
                All In − Expenses
              </p>
            </div>

            <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-3.5 shadow-2xs">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-rose-700 truncate">
                  Pending Due
                </p>
                <span className="w-6 h-6 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <IndianRupee className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="text-base sm:text-lg font-black text-rose-600 font-mono mt-1.5 truncate">
                {formatINR(summary.totalOutstandingDue)}
              </p>
              <p className="text-[10.5px] text-rose-700/90 mt-1 font-medium truncate">
                {summary.customersWithDueCount} due • Adv {formatINR(summary.totalAdvanceCredit)}
              </p>
            </div>
          </div>
          )}

          {/* 2 Main Sections: Summary & Detailed */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/90 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-wrap print:hidden">
                <button
                  type="button"
                  onClick={() => setActiveTab('summary')}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                    activeTab === 'summary'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Summary ({filteredCustomerRows.length}{' '}
                  {filteredCustomerRows.length === 1 ? 'Customer' : 'Customers'})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('detailed')}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                    activeTab === 'detailed'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Detailed Date-Wise ({totalUnifiedCount})
                </button>
              </div>

              <div className="flex items-center gap-2 print:hidden">
                <div className="relative flex-1 sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={tableSearch}
                    onChange={(e) => setTableSearch(e.target.value)}
                    placeholder={
                      activeTab === 'summary'
                        ? 'Filter customer name or phone...'
                        : 'Search customer, ref #, category...'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-sm sm:text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <span className="hidden md:inline-block text-[11px] font-bold text-slate-500 whitespace-nowrap">
                  {summary.label}
                </span>
              </div>
            </div>

            {/* =================================================================
                SECTION 1: SUMMARY (Purchases/Expenses & Receipts + Customer-Wise)
               ================================================================= */}
            {activeTab === 'summary' && (
              <div className="divide-y divide-slate-200">
                {/* Part A: Purchases, Expenses & Other Receipts Breakdown (All Customers mode) */}
                {selectedCustomerId === 'ALL' && (
                <div className="p-3.5 sm:p-4 bg-slate-50/50 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs sm:text-sm font-extrabold text-slate-900">
                        Purchases, Expenses &amp; Cash Receipts Summary
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Period cashbook totals alongside customer collections
                      </p>
                    </div>
                    <div className="flex items-center gap-2 print:hidden">
                      <button
                        type="button"
                        onClick={() => openCashModal('OUT')}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 text-[11px] font-bold text-rose-700 cursor-pointer"
                      >
                        <Minus className="w-3 h-3 stroke-[3]" />
                        <span>Add Expense</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openCashModal('IN')}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-700 cursor-pointer"
                      >
                        <Plus className="w-3 h-3 stroke-[3]" />
                        <span>Add Money In</span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* Expenses & Purchases Box */}
                    <div className="rounded-xl border border-rose-200/80 bg-white p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-rose-800">
                          Purchases &amp; Expenses (Out)
                        </span>
                        <span className="font-mono text-sm font-black text-rose-700">
                          −{formatINR(summary.cashbookOutAmount || 0)}
                        </span>
                      </div>
                      {cashbookCategorySummary.outCategories.length === 0 ? (
                        <p className="text-xs text-slate-400 py-1">
                          No purchases or expenses in this period.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5">
                          {cashbookCategorySummary.outCategories.map((cat) => (
                            <span
                              key={cat.category}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-100 text-[11px] font-semibold text-rose-900"
                            >
                              <span>{cat.category}</span>
                              <span className="text-rose-400">({cat.count})</span>
                              <span className="font-mono font-bold text-rose-700">
                                {formatINR(cat.total)}
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Receipts & Money In Box */}
                    <div className="rounded-xl border border-emerald-200/80 bg-white p-3 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                          Total Cash &amp; Online Received (In)
                        </span>
                        <span className="font-mono text-sm font-black text-emerald-700">
                          +{formatINR(summary.totalPaymentsCollected + (summary.cashbookInAmount || 0))}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-100 text-[11px] font-semibold text-emerald-900">
                          <span>Customer Cash</span>
                          <span className="font-mono font-bold text-emerald-700">
                            {formatINR(summary.cashCollected)}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-100 text-[11px] font-semibold text-emerald-900">
                          <span>Customer Online</span>
                          <span className="font-mono font-bold text-emerald-700">
                            {formatINR(summary.onlineCollected)}
                          </span>
                        </span>
                        {cashbookCategorySummary.inCategories.map((cat) => (
                          <span
                            key={cat.category}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 border border-teal-100 text-[11px] font-semibold text-teal-900"
                          >
                            <span>{cat.category}</span>
                            <span className="text-teal-500">({cat.count})</span>
                            <span className="font-mono font-bold text-teal-700">
                              {formatINR(cat.total)}
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
                )}

                {/* Part B: Customer-Wise Summary */}
                {filteredCustomerRows.length === 0 ? (
                  <div className="p-8 text-center text-xs sm:text-sm text-slate-500">
                    No customer activity or open balances found for this period.
                  </div>
                ) : (
                  <>
                    {/* Mobile Cards */}
                    <div className="sm:hidden p-3 space-y-2.5 bg-slate-50/40">
                      {filteredCustomerRows.map((c) => (
                        <div
                          key={c.customerId}
                          className="rounded-xl border border-slate-200 bg-white p-3 space-y-2 shadow-2xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-bold text-sm text-slate-900">{c.name}</p>
                              <p className="text-[11px] text-slate-500">{c.phone}</p>
                            </div>
                            {c.totalDue > 0 ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-bold font-mono">
                                Due {formatINR(c.totalDue)}
                              </span>
                            ) : c.totalCredit > 0 ? (
                              <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-bold font-mono">
                                Credit {formatINR(c.totalCredit)}
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-semibold">
                                Settled
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-[11px] border border-slate-200 bg-slate-50/80 rounded-xl p-2">
                            <div>
                              <span className="text-slate-400 block text-[9.5px] font-bold uppercase">Bills</span>
                              <span className="font-bold text-slate-800">
                                {c.periodBillsCount}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block text-[9.5px] font-bold uppercase">Billed</span>
                              <span className="font-bold font-mono text-slate-900">
                                {formatINR(c.periodBilledAmount)}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="text-slate-400 block text-[9.5px] font-bold uppercase">Paid</span>
                              <span className="font-bold font-mono text-emerald-700">
                                {formatINR(c.periodPaidAmount)}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Table */}
                    <div className="hidden sm:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/80 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                            <th className="px-4 py-2.5">Customer</th>
                            <th className="px-4 py-2.5 text-center">Bills</th>
                            <th className="px-4 py-2.5 text-right">Billed Amt</th>
                            <th className="px-4 py-2.5 text-right">Paid Amt</th>
                            <th className="px-4 py-2.5 text-right">Current Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                          {filteredCustomerRows.map((c) => (
                            <tr key={c.customerId} className="hover:bg-slate-50/80">
                              <td className="px-4 py-2.5">
                                <p className="font-bold text-slate-900">{c.name}</p>
                                <p className="text-[11px] text-slate-500">{c.phone}</p>
                              </td>
                              <td className="px-4 py-2.5 text-center font-semibold text-slate-700">
                                {c.periodBillsCount}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono font-semibold text-slate-900">
                                {formatINR(c.periodBilledAmount)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono font-semibold text-emerald-700">
                                <div>{formatINR(c.periodPaidAmount)}</div>
                                {c.periodPaidAmount > 0 && (
                                  <div className="text-[10px] text-slate-400 font-sans font-normal">
                                    Cash {formatINR(c.periodCashPaid)} • Online{' '}
                                    {formatINR(c.periodOnlinePaid)}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-2.5 text-right">
                                {c.totalDue > 0 ? (
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-mono text-xs font-bold">
                                    Due {formatINR(c.totalDue)}
                                  </span>
                                ) : c.totalCredit > 0 ? (
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-mono text-xs font-bold">
                                    Credit {formatINR(c.totalCredit)}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 text-xs font-semibold">
                                    Settled
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* =================================================================
                SECTION 2: DETAILED (Date-Wise Unified Timeline: Bills, Payments, Expenses, Money In)
               ================================================================= */}
            {activeTab === 'detailed' && (
              <div className="p-3 sm:p-4 space-y-3 bg-slate-50/40">
                {/* Type Filter Pills */}
                <div className="flex items-center gap-1.5 flex-wrap print:hidden">
                  {(
                    [
                      { key: 'ALL', label: 'All Activity' },
                      { key: 'BILL', label: 'Bills' },
                      { key: 'PAYMENT', label: 'Payments' },
                      ...(selectedCustomerId === 'ALL'
                        ? ([
                            { key: 'EXPENSE', label: 'Purchases & Exp' },
                            { key: 'MONEY_IN', label: 'Money In' },
                          ] as const)
                        : []),
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setDetailTypeFilter(f.key)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                        detailTypeFilter === f.key
                          ? 'bg-slate-900 text-white shadow-2xs'
                          : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {unifiedDateGroups.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs sm:text-sm text-slate-500">
                    No bills, payments, expenses, or receipts found for this filter.
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {unifiedDateGroups.map((group) => (
                      <div
                        key={group.isoDate}
                        className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs"
                      >
                        {/* Date Group Header */}
                        <div className="px-3.5 py-2.5 bg-slate-50/95 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="w-8 h-8 rounded-xl bg-blue-600 text-white font-black text-sm flex items-center justify-center shadow-2xs shrink-0">
                              {group.dayNum}
                            </span>
                            <div>
                              <p className="text-xs sm:text-sm font-extrabold text-slate-900">
                                {group.dateLabel}
                              </p>
                              <p className="text-[10.5px] font-semibold text-slate-500">
                                {group.weekday} • {group.items.length}{' '}
                                {group.items.length === 1 ? 'entry' : 'entries'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                            {group.totalBilled > 0 && (
                              <span className="px-2 py-0.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 font-bold font-mono">
                                Sales {formatINR(group.totalBilled)}
                              </span>
                            )}
                            {group.totalCashIn > 0 && (
                              <span className="px-2 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-bold font-mono">
                                In +{formatINR(group.totalCashIn)}
                              </span>
                            )}
                            {group.totalExpense > 0 && (
                              <span className="px-2 py-0.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-bold font-mono">
                                Exp −{formatINR(group.totalExpense)}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Date Group Entries */}
                        <div className="divide-y divide-slate-100">
                          {group.items.map((item) => {
                            if (item.kind === 'BILL' || item.kind === 'PAYMENT') {
                              const isBill = item.kind === 'BILL';
                              const isInvoice =
                                isBill &&
                                ((item.itemsCount ?? 0) === 0 ||
                                  item.refNumber.startsWith('KSA_INVOICE_') || item.refNumber.startsWith('BILL_INVOICE_'));
                              return (
                                <div
                                  key={item.key}
                                  className={`p-3 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-l-4 ${
                                    isInvoice
                                      ? 'border-l-purple-500'
                                      : isBill
                                        ? 'border-l-rose-500'
                                        : 'border-l-emerald-500'
                                  }`}
                                >
                                  <div className="min-w-0 space-y-0.5">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span
                                        className={`px-2 py-0.5 rounded text-[10px] font-black uppercase text-white ${
                                          isInvoice
                                            ? 'bg-purple-600'
                                            : isBill
                                              ? 'bg-rose-600'
                                              : 'bg-emerald-600'
                                        }`}
                                      >
                                        {isInvoice ? 'INVOICE' : item.kind}
                                      </span>
                                      <span className="font-bold text-xs sm:text-sm text-slate-900">
                                        {item.title}
                                      </span>
                                      <span className="font-mono text-[11px] font-semibold text-slate-500">
                                        #{item.refNumber}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-500">
                                      {item.dateTimeIST}
                                      {item.paymentMethod ? ` • ${item.paymentMethod}` : ''}
                                      {item.notes ? ` • ${item.notes}` : ''}
                                    </p>
                                  </div>

                                  <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 shrink-0">
                                    <div className="flex items-center gap-3 text-xs">
                                      {item.billAmount > 0 && (
                                        <div className="text-left sm:text-right">
                                          <span className="block text-[9.5px] font-bold uppercase text-slate-400">
                                            Bill Amt
                                          </span>
                                          <span className="font-mono font-bold text-slate-900">
                                            {formatINR(item.billAmount)}
                                          </span>
                                        </div>
                                      )}
                                      {item.paidAmount > 0 && (
                                        <div className="text-left sm:text-right">
                                          <span className="block text-[9.5px] font-bold uppercase text-slate-400">
                                            Paid
                                          </span>
                                          <span className="font-mono font-bold text-emerald-700">
                                            {formatINR(item.paidAmount)}
                                          </span>
                                        </div>
                                      )}
                                      <div className="text-left sm:text-right">
                                        <span className="block text-[9.5px] font-bold uppercase text-slate-400">
                                          After Due
                                        </span>
                                        <span
                                          className={`font-mono font-bold ${
                                            item.afterTotalDue > 0
                                              ? 'text-rose-600'
                                              : 'text-emerald-700'
                                          }`}
                                        >
                                          {formatINR(item.afterTotalDue)}
                                        </span>
                                      </div>
                                    </div>

                                    {isBill && item.billId && (item.itemsCount ?? 0) > 0 && (
                                      <a
                                        href={`/api/bills/${encodeURIComponent(item.billId)}/print?lang=${emailLang}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold transition-colors whitespace-nowrap print:hidden"
                                      >
                                        <Download className="w-3 h-3" />
                                        <span>PDF</span>
                                      </a>
                                    )}
                                    {isBill && item.attachmentUrl && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPreviewAttachment({
                                            url: item.attachmentUrl!,
                                            billNumber: item.refNumber,
                                          })
                                        }
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer print:hidden"
                                      >
                                        <ImageIcon className="w-3 h-3" />
                                        <span>Photo</span>
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            }

                            if (item.kind !== 'EXPENSE' && item.kind !== 'MONEY_IN') return null;
                            const isExpense = item.kind === 'EXPENSE';
                            return (
                              <div
                                key={item.key}
                                className={`p-3 sm:px-4 sm:py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-l-4 ${
                                  isExpense
                                    ? 'border-l-amber-500 bg-amber-50/20'
                                    : 'border-l-teal-500 bg-teal-50/20'
                                }`}
                              >
                                <div className="min-w-0 space-y-0.5">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-black uppercase text-white ${
                                        isExpense ? 'bg-amber-600' : 'bg-teal-600'
                                      }`}
                                    >
                                      {isExpense ? 'EXPENSE' : 'MONEY IN'}
                                    </span>
                                    <span className="font-bold text-xs sm:text-sm text-slate-900">
                                      {item.category}
                                    </span>
                                    <span className="text-xs font-semibold text-slate-600">
                                      • {item.title}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-500">
                                    {item.dateTimeIST} • {item.paymentMethod}
                                    {item.notes ? ` • ${item.notes}` : ''}
                                  </p>
                                </div>

                                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                                  <span
                                    className={`font-mono text-sm font-black ${
                                      isExpense ? 'text-rose-700' : 'text-emerald-700'
                                    }`}
                                  >
                                    {isExpense ? '−' : '+'}
                                    {formatINR(item.amount)}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const r = await toggleCashbookEntryActiveAction(item.id, false);
                                      if (r.success) {
                                        toast.success('Entry deactivated');
                                        await loadReport();
                                        router.refresh();
                                      }
                                    }}
                                    className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold cursor-pointer print:hidden"
                                  >
                                    Remove
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Money In / Purchase & Expense Modal */}
      {cashModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
            <div
              className={`flex items-center justify-between px-5 py-4 border-b border-slate-100 ${
                cashType === 'OUT' ? 'bg-rose-50/70' : 'bg-emerald-50/70'
              }`}
            >
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {cashType === 'OUT' ? 'Add Purchase / Expense (Money Out)' : 'Add Money In'}
                </h3>
                <p className="text-xs text-slate-600">
                  {cashType === 'OUT'
                    ? 'Record money spent on stock purchase or shop expense'
                    : 'Record other cash or online money received'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCashModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCashEntry} className="p-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    required
                    value={cashAmount}
                    onChange={(e) => setCashAmount(e.target.value)}
                    placeholder="e.g. 5000"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-sm font-black font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                    Date (IST)
                  </label>
                  <input
                    type="date"
                    value={cashDate}
                    onChange={(e) => setCashDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-xs font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                  Category
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(cashType === 'OUT'
                    ? ['Stock Purchase', 'Supplier Payment', 'Transport', 'Labour', 'Shop Expense', 'Other']
                    : ['Other Income', 'Cash Deposit', 'Other']
                  ).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCashCategory(cat)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                        cashCategory === cat
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={cashMethod}
                    onChange={(e) => setCashMethod(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-xs font-bold"
                  >
                    <option value="CASH">CASH</option>
                    <option value="UPI">UPI</option>
                    <option value="BANK">BANK</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                    Party / Supplier
                  </label>
                  <input
                    type="text"
                    value={cashParty}
                    onChange={(e) => setCashParty(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={cashNotes}
                  onChange={(e) => setCashNotes(e.target.value)}
                  placeholder="Optional details..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base sm:text-xs"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCashModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingCash}
                  className={`px-5 py-2 rounded-xl text-xs font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                    cashType === 'OUT' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {isSavingCash && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{isSavingCash ? 'Saving...' : 'Save Entry'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invoice Photo Lightbox Modal (Preview + Direct Download) */}
      {previewAttachment && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="fixed inset-0" onClick={() => setPreviewAttachment(null)} />
          <div className="relative z-10 w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
              <p className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                #{previewAttachment.billNumber}
              </p>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => void downloadAttachmentImage(previewAttachment.url, previewAttachment.billNumber)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewAttachment(null)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200 cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-3 bg-slate-100 overflow-auto flex items-center justify-center">
              <img
                src={previewAttachment.url}
                alt={previewAttachment.billNumber}
                className="max-h-[72vh] w-auto rounded-xl object-contain shadow-sm"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
