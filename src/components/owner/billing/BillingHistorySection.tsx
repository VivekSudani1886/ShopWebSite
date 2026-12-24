'use client';

import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  Search,
  Download,
  Eye,
  FileText,
  X,
  RefreshCw,
  Pencil,
  RotateCcw,
  Ban,
  Loader2,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Trash2,
} from 'lucide-react';
import { downloadAttachmentImage } from '@/lib/downloadAttachment';
import { getBillingHistory } from '@/lib/billingActions';
import { bulkDeleteEntries, deleteBill, deletePayment, toggleBillActiveAction, togglePaymentActiveAction } from '@/lib/customerActions';
import DeleteConfirmModal from '@/components/owner/DeleteConfirmModal';
import IncreaseDueModal from '@/components/owner/customers/IncreaseDueModal';
import EditPaymentModal from '@/components/owner/customers/EditPaymentModal';
import DirectTickButton from '@/components/owner/customers/DirectTickButton';
import {
  downloadInvoiceImage,
  formatKolkataDateTime,
  formatProductForLanguage,
  formatVariantForLanguage,
  BillLanguage,
  ensureEnglishDigits,
} from '@/lib/invoicePdfGenerator';
import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { getCustomerDisplayName } from '@/lib/customerDisplay';
import { buildInvoicePayload } from '@/lib/invoicePayloadBuilder';
import InvoiceDownloadModal from '@/components/common/InvoiceDownloadModal';
import { toast } from 'sonner';
import { getShortWeekday } from '@/lib/dateFormat';

function formatHistoryDateParts(dateInput: string, isGu = false): { date: string; time: string; day: string } {
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return { date: '-', time: '', day: '' };
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(d);
  const time = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
    .format(d)
    .toUpperCase();
  const day = getShortWeekday(d, isGu);
  return { date, time, day };
}

interface HistoryBillItem {
  entryType?: 'BILL' | 'PAYMENT';
  isInvoice?: boolean;
  paymentId?: string;
  id: string;
  billNumber: string;
  billDate: string;
  customer: {
    id: string;
    name: string;
    nameGu?: string | null;
    phone: string;
    address: string | null;
    addressGu?: string | null;
  };
  totalAmount: number;
  subtotal: number;
  previousBalance: number;
  paymentReceived: number;
  finalBalance: number | null;
  runningBalance?: number | null;
  settledAmount?: number | null;
  paymentMethod: string;
  status: string;
  isActive?: boolean;
  settledAt?: string | null;
  notes?: string | null;
  attachmentUrl?: string | null;
  itemCount: number;
  items: Array<{
    id: string;
    productId?: string | null;
    productName: string;
    productNameGu?: string | null;
    variantName?: string | null;
    variantNameGu?: string | null;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    isPreviousPurchase?: boolean;
    sourceDate?: string | null;
  }>;
}

interface BillingHistorySectionProps {
  initialBills: HistoryBillItem[];
  isInitialLoading?: boolean;
}

export default function BillingHistorySection({
  initialBills,
  isInitialLoading = false,
}: BillingHistorySectionProps) {
  const { lang } = useLanguage();
  const shop = useShopSettings();
  const router = useRouter();
  const isGu = lang === 'gu';
  const [modalLang, setModalLang] = useState<BillLanguage>(lang === 'gu' ? 'gu' : 'en');
  const displayLang: BillLanguage = modalLang;
  const [allBills, setAllBills] = useState<HistoryBillItem[]>(initialBills);
  const [prevInitialBills, setPrevInitialBills] = useState<HistoryBillItem[]>(initialBills);
  if (initialBills !== prevInitialBills) {
    setPrevInitialBills(initialBills);
    setAllBills(initialBills);
  }
  const [displayLimit, setDisplayLimit] = useState(50);

  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState('all');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [activeFilter, setActiveFilter] = useState<'ACTIVE' | 'INACTIVE' | 'ALL'>('ALL');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedBill, setSelectedBill] = useState<HistoryBillItem | null>(null);
  const [editingManualBill, setEditingManualBill] = useState<HistoryBillItem | null>(null);
  const [editingPaymentItem, setEditingPaymentItem] = useState<HistoryBillItem | null>(null);

  const handleEditBill = (bill: HistoryBillItem) => {
    if (bill.entryType === 'PAYMENT') {
      setEditingPaymentItem(bill);
      return;
    }
    if (!bill.items || bill.items.length === 0) {
      setEditingManualBill(bill);
    } else {
      router.push(`/owner/billing?editBillId=${bill.id}`);
    }
  };

  const [downloadTargetBill, setDownloadTargetBill] = useState<HistoryBillItem | null>(null);
  const [downloadingBillId, setDownloadingBillId] = useState<string | null>(null);
  const [togglingBillId, setTogglingBillId] = useState<string | null>(null);
  const [showInactiveSection, setShowInactiveSection] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<{ url: string; billNumber: string } | null>(null);

  // Instant 0ms client-side filtering (0 server requests while typing or toggling pills)
  const bills = useMemo(() => {
    const q = search.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfYesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const startOfYesterday = startOfYesterdayDate.getTime();
    const startOfWeekDate = new Date(now);
    startOfWeekDate.setDate(now.getDate() - now.getDay());
    startOfWeekDate.setHours(0, 0, 0, 0);
    const startOfWeek = startOfWeekDate.getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    return allBills.filter((b) => {
      const billIsActive = b.isActive !== false;
      if (activeFilter === 'ACTIVE' && !billIsActive) return false;
      if (activeFilter === 'INACTIVE' && billIsActive) return false;
      if (statusFilter === 'PAYMENT') {
        if (b.entryType !== 'PAYMENT') return false;
      } else if (statusFilter !== 'ALL' && b.status !== statusFilter) {
        return false;
      }

      if (dateRange !== 'all') {
        const billTime = new Date(b.billDate).getTime();
        if (dateRange === 'today' && billTime < startOfToday) return false;
        if (dateRange === 'yesterday' && (billTime < startOfYesterday || billTime >= startOfToday)) {
          return false;
        }
        if (dateRange === 'this_week' && billTime < startOfWeek) return false;
        if (dateRange === 'this_month' && billTime < startOfMonth) return false;
      }

      if (q) {
        const matchBillNo = b.billNumber.toLowerCase().includes(q);
        const matchName = b.customer.name.toLowerCase().includes(q);
        const matchNameGu = (b.customer.nameGu || '').toLowerCase().includes(q);
        const matchPhone = b.customer.phone.includes(q);
        const matchItem = b.items.some(
          (it) =>
            it.productName.toLowerCase().includes(q) ||
            (it.productNameGu || '').toLowerCase().includes(q)
        );
        if (!matchBillNo && !matchName && !matchNameGu && !matchPhone && !matchItem) {
          return false;
        }
      }

      return true;
    });
  }, [allBills, search, dateRange, statusFilter, activeFilter]);

  const activeBills = useMemo(() => bills.filter((b) => b.isActive !== false), [bills]);
  const inactiveBills = useMemo(() => bills.filter((b) => b.isActive === false), [bills]);

  const handleServerRefresh = async (
    forcedSearch = search,
    forcedDate = dateRange,
    forcedStatus = statusFilter,
    forcedActive: 'ACTIVE' | 'INACTIVE' | 'ALL' = activeFilter,
    forcedLimit = displayLimit
  ) => {
    if (isLoading) return;
    setIsLoading(true);
    try {
      const data = await getBillingHistory({
        search: forcedSearch,
        dateRange: forcedDate,
        status: forcedStatus,
        activeFilter: forcedActive,
        limit: forcedLimit,
      });
      setAllBills(data as HistoryBillItem[]);
    } catch {
      toast.error('Failed to load billing history');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDirectDownloadImage = async (bill: HistoryBillItem) => {
    if (downloadingBillId) return;
    setDownloadingBillId(bill.id);
    const activeLang: BillLanguage = isGu ? 'gu' : 'en';
    const layoutMode = (bill.items?.length || 0) > 10 ? 'double' : 'single';
    try {
      const payload = buildInvoicePayload(bill, bill.customer, {
        language: activeLang,
        layoutMode,
        settledAt: bill.settledAt,
        notes: bill.notes,
      });
      const copiedPhone = await downloadInvoiceImage({ ...payload, shop });
      toast.success(
        copiedPhone
          ? `Saved Bill Image (${isGu ? 'ગુજરાતી' : 'English'}) & copied ${copiedPhone}!`
          : `Saved Bill #${bill.billNumber} Image (${isGu ? 'ગુજરાતી' : 'English'})`
      );
    } catch (err) {
      console.error('Error downloading bill image:', err);
      toast.error(isGu ? 'બિલ ઇમેજ ડાઉનલોડ નિષ્ફળ ગઈ' : 'Failed to download bill image');
    } finally {
      setDownloadingBillId(null);
    }
  };

  const handleToggleBillActive = async (bill: HistoryBillItem) => {
    if (togglingBillId === bill.id) return;
    const nextActive = bill.isActive === false;
    setTogglingBillId(bill.id);
    try {
      const res =
        bill.entryType === 'PAYMENT'
          ? await togglePaymentActiveAction(bill.paymentId || bill.id.replace(/^pay-/, ''), nextActive)
          : await toggleBillActiveAction(bill.id, nextActive);
      if (!res.success) {
        toast.error(res.error || 'Failed to update status.');
        return;
      }
      // Move the row and stop the button animation together right when the update succeeds
      setAllBills((prev) =>
        prev.map((b) => (b.id === bill.id ? { ...b, isActive: nextActive } : b))
      );
      const label = bill.entryType === 'PAYMENT' ? 'Payment' : 'Bill';
      toast.success(nextActive ? `${label} restored to Active!` : `${label} marked Inactive!`);
      void handleServerRefresh(search, dateRange, statusFilter, activeFilter);
    } catch {
      toast.error('Failed to update status.');
    } finally {
      setTogglingBillId(null);
    }
  };

  const [deleteTarget, setDeleteTarget] = useState<HistoryBillItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [selectedEntryIds, setSelectedEntryIds] = useState<Set<string>>(new Set());
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const handleConfirmBulkDelete = async () => {
    if (selectedEntryIds.size === 0 || isBulkDeleting) return;
    const selectedItems = allBills.filter((b) => selectedEntryIds.has(b.id));
    if (selectedItems.length === 0) {
      setShowBulkDeleteConfirm(false);
      setSelectedEntryIds(new Set());
      return;
    }
    setIsBulkDeleting(true);
    try {
      const payload = selectedItems.map((b) => ({
        id: b.entryType === 'PAYMENT' ? (b.paymentId || b.id.replace(/^pay-/, '')) : b.id,
        entryType: (b.entryType === 'PAYMENT' ? 'PAYMENT' : 'BILL') as 'BILL' | 'PAYMENT',
      }));
      const res = await bulkDeleteEntries(payload);
      if (!res.success) {
        toast.error(res.error || 'Failed to delete selected entries.');
        return;
      }
      setAllBills((prev) => prev.filter((b) => !selectedEntryIds.has(b.id)));
      setSelectedEntryIds(new Set());
      setShowBulkDeleteConfirm(false);
      toast.success(
        isGu
          ? `${payload.length} એન્ટ્રી કાયમ માટે ડિલીટ થઈ!`
          : `${payload.length} entries permanently deleted!`
      );
      void handleServerRefresh(search, dateRange, statusFilter, activeFilter);
    } catch {
      toast.error('Failed to delete selected entries.');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    const target = deleteTarget;
    setIsDeleting(true);
    try {
      const res =
        target.entryType === 'PAYMENT'
          ? await deletePayment(target.paymentId || target.id.replace(/^pay-/, ''))
          : await deleteBill(target.id);
      if (!res.success) {
        toast.error(res.error || 'Failed to delete entry.');
        return;
      }
      setAllBills((prev) => prev.filter((b) => b.id !== target.id));
      setDeleteTarget(null);
      const label = target.entryType === 'PAYMENT' ? 'Payment' : 'Bill';
      toast.success(isGu ? `${label} કાયમ માટે ડિલીટ થયું!` : `${label} permanently deleted!`);
      void handleServerRefresh(search, dateRange, statusFilter, activeFilter);
    } catch {
      toast.error('Failed to delete entry.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Search & Filter Controls (Compact 2-line sticky panel on mobile) */}
      <div className="sticky top-14 z-20 md:static bg-white/95 backdrop-blur-xs p-1.5 sm:p-3.5 rounded-xl sm:rounded-2xl border border-slate-200/90 shadow-sm md:shadow-2xs space-y-1.5 sm:space-y-2">
        <div className="flex items-center gap-1 sm:gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!search.trim()) return;
              handleServerRefresh(search, dateRange, statusFilter);
            }}
            className="relative flex-1 min-w-0"
          >
            <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              placeholder={isGu ? 'શોધો...' : 'Search...'}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-7 pr-6 py-1 sm:py-2 text-xs rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 font-medium placeholder:text-slate-400"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-full hover:bg-slate-100 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </form>

          <select
            value={activeFilter}
            onChange={(e) => {
              const next = e.target.value as 'ACTIVE' | 'INACTIVE' | 'ALL';
              setActiveFilter(next);
              void handleServerRefresh(search, dateRange, statusFilter, next);
            }}
            className="w-[74px] sm:w-auto shrink-0 px-1.5 sm:px-3 py-1 sm:py-2 text-[11px] sm:text-xs rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-bold focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="ALL">{isGu ? 'બધા' : 'All Bills'}</option>
            <option value="ACTIVE">{isGu ? 'સક્રિય' : 'Active'}</option>
            <option value="INACTIVE">{isGu ? 'નિષ્ક્રિય' : 'Inactive'}</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-[82px] sm:w-auto shrink-0 px-1.5 sm:px-3 py-1 sm:py-2 text-[11px] sm:text-xs rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-bold focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="ALL">{isGu ? 'પેમેન્ટ' : 'Payment'}</option>
            <option value="PAYMENT">{isGu ? 'મળેલ' : 'Received'}</option>
            <option value="PAID">{isGu ? 'ચૂકવેલ' : 'Paid'}</option>
            <option value="PARTIAL">{isGu ? 'અંશતઃ' : 'Partial'}</option>
            <option value="PENDING">{isGu ? 'બાકી' : 'Due'}</option>
          </select>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => handleServerRefresh(search, dateRange, statusFilter, activeFilter)}
            className="shrink-0 p-1.5 sm:px-3 sm:py-2 text-xs rounded-lg sm:rounded-xl border border-slate-200 bg-slate-50 text-slate-700 font-bold hover:bg-slate-100 disabled:opacity-60 flex items-center justify-center gap-1 cursor-pointer"
            title="Refresh from server"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">
              {isLoading ? (isGu ? 'લોડ થાય છે...' : 'Loading...') : isGu ? 'રિફ્રેશ' : 'Refresh'}
            </span>
          </button>
        </div>

        {/* Date Filter Pills (Single compact row on mobile) */}
        <div className="grid grid-cols-5 sm:flex sm:items-center gap-1 sm:gap-1.5 text-xs">
          {[
            { id: 'all', label: isGu ? 'બધી' : 'All' },
            { id: 'today', label: isGu ? 'આજે' : 'Today' },
            { id: 'yesterday', label: isGu ? 'ગઈકાલે' : 'Yest.' },
            { id: 'this_week', label: isGu ? 'અઠવાડિયું' : 'Week' },
            { id: 'this_month', label: isGu ? 'મહિનો' : 'Month' },
          ].map((pill) => (
            <button
              key={pill.id}
              type="button"
              onClick={() => setDateRange(pill.id)}
              className={`px-1 sm:px-2.5 py-1 rounded-lg font-bold text-[10.5px] sm:text-xs text-center whitespace-nowrap truncate transition-colors cursor-pointer ${dateRange === pill.id ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
            >
              {pill.label}
            </button>
          ))}
        </div>
      </div>

      {/* Bulk Delete Action Bar */}
      {selectedEntryIds.size > 0 && (
        <div className="sticky top-[calc(3.5rem+0.25rem)] z-20 flex items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 shadow-sm">
          <span className="text-xs font-extrabold text-rose-900">
            {isGu ? `${selectedEntryIds.size} પસંદ કરેલ` : `${selectedEntryIds.size} selected`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedEntryIds(new Set())}
              className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              {isGu ? 'રદ કરો' : 'Clear'}
            </button>
            <button
              type="button"
              onClick={() => setShowBulkDeleteConfirm(true)}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold shadow-xs cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isGu ? `ડિલીટ (${selectedEntryIds.size})` : `Delete Selected (${selectedEntryIds.size})`}</span>
            </button>
          </div>
        </div>
      )}

      {/* Bills List: Active Bills + Separate Inactive Bills Section */}
      {(() => {
        const renderBillsTableAndCards = (list: HistoryBillItem[]) => {
          const srNoById = new Map(list.map((b, idx) => [b.id, idx + 1]));
          const listIds = list.map((b) => b.id);
          const allListSelected = listIds.length > 0 && listIds.every((id) => selectedEntryIds.has(id));
          const toggleSelectAllInList = (checked: boolean) => {
            setSelectedEntryIds((prev) => {
              const next = new Set(prev);
              if (checked) {
                listIds.forEach((id) => next.add(id));
              } else {
                listIds.forEach((id) => next.delete(id));
              }
              return next;
            });
          };
          const toggleSelectOne = (id: string, checked: boolean) => {
            setSelectedEntryIds((prev) => {
              const next = new Set(prev);
              if (checked) next.add(id);
              else next.delete(id);
              return next;
            });
          };

          return (
            <>
              {/* Mobile View (< md): Distinct separated cards — ZERO horizontal scrolling */}
              <div className="md:hidden p-2 space-y-2.5 bg-blue-50/20">
                {list.length > 0 && (
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-2xs">
                    <label className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={allListSelected}
                        onChange={(e) => toggleSelectAllInList(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                      />
                      <span>{isGu ? 'બધું પસંદ કરો' : 'Select All'} ({list.length})</span>
                    </label>
                    {selectedEntryIds.size > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowBulkDeleteConfirm(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-extrabold cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{isGu ? 'ડિલીટ' : 'Delete'} ({selectedEntryIds.size})</span>
                      </button>
                    )}
                  </div>
                )}
                {Array.from(
                  list
                    .reduce((groups, bill) => {
                      const dateKey = formatHistoryDateParts(bill.billDate, isGu).date;
                      const rows = groups.get(dateKey) || [];
                      rows.push(bill);
                      groups.set(dateKey, rows);
                      return groups;
                    }, new Map<string, HistoryBillItem[]>())
                    .entries()
                ).map(([dateKey, dateBills]) => {
                  const dateParts = formatHistoryDateParts(dateBills[0].billDate);
                  const fullWeekday = new Intl.DateTimeFormat(isGu ? 'gu-IN' : 'en-IN', {
                    timeZone: 'Asia/Kolkata',
                    weekday: 'long',
                  }).format(new Date(dateBills[0].billDate));
                  return (
                    <section key={dateKey} className="overflow-hidden rounded-2xl border-2 border-blue-400 bg-white shadow-sm">
                      <div className="flex items-center justify-between gap-2 border-b border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-slate-800">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-300 bg-white text-sm font-black text-blue-700 shadow-2xs">
                            {dateParts.date.split('/')[0]}
                          </span>
                          <div className="flex min-w-0 items-baseline gap-1.5">
                            <span className="font-mono text-xs font-black tabular-nums text-slate-900">{dateParts.date}</span>
                            <span className="truncate text-[10.5px] font-semibold text-slate-600">· {fullWeekday}</span>
                          </div>
                        </div>
                        <span className="rounded-md border border-blue-300 bg-white px-2 py-0.5 text-[10px] font-extrabold text-blue-700">
                          {dateBills.length} {dateBills.length === 1 ? 'entry' : 'entries'}
                        </span>
                      </div>
                      <div className="space-y-1.5 p-1.5 bg-blue-50/30">
                        {dateBills.map((bill) => {
                          const statusColors =
                            {
                              PAID: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                              PARTIAL: 'bg-amber-50 text-amber-800 border-amber-200',
                              PENDING: 'bg-red-50 text-red-700 border-red-200',
                            }[bill.status] || 'bg-slate-50 text-slate-700 border-slate-200';
                          const isPayment = bill.entryType === 'PAYMENT';
                          const billDateParts = formatHistoryDateParts(bill.billDate, isGu);
                          const billBalance = isPayment ? 0 : Math.max(0, bill.totalAmount - bill.paymentReceived);

                          return (
                            <div
                              key={bill.id}
                              className={`rounded-xl p-2 space-y-1.5 shadow-2xs ${isPayment
                                ? 'border-2 border-emerald-400 bg-emerald-50/75'
                                : bill.items.length === 0 || bill.billNumber.toUpperCase().includes('INVOICE')
                                  ? 'border-2 border-purple-400 bg-purple-50/25'
                                  : 'border-2 border-red-400 bg-white'
                                }`}
                            >
                              {/* 1. Checkbox + Sr. No. + Customer Name + Phone inline & Status Badges */}
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0 flex-1 flex items-center gap-2 flex-wrap">
                                  <input
                                    type="checkbox"
                                    checked={selectedEntryIds.has(bill.id)}
                                    onChange={(e) => toggleSelectOne(bill.id, e.target.checked)}
                                    className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer shrink-0"
                                  />
                                  <span
                                    className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-black shrink-0 ${isPayment
                                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                        : bill.items.length === 0 || bill.billNumber.toUpperCase().includes('INVOICE')
                                          ? 'bg-purple-50 text-purple-700 border-purple-200'
                                          : 'bg-red-50 text-red-700 border-red-200'
                                      }`}
                                  >
                                    #{srNoById.get(bill.id) ?? 0}
                                  </span>
                                  <span className="font-extrabold text-slate-900 text-sm leading-tight truncate">
                                    {getCustomerDisplayName(bill.customer, lang === 'gu' ? 'gu' : 'en')}
                                  </span>
                                  <span className="text-[11px] font-semibold text-slate-600 font-mono shrink-0">
                                    • {ensureEnglishDigits(bill.customer.phone)}
                                  </span>
                                </div>
                              </div>

                              {/* 2. Date & Time + Items (Row 2) and Tag + Bill Name (Row 3) */}
                              <div className="space-y-1.5 pt-1 border-t border-slate-200/70">
                                <div className="flex items-center justify-between gap-2">
                                  <p className="text-[11px] font-bold text-slate-800 font-mono truncate">
                                    {billDateParts.date}, {billDateParts.time} • {billDateParts.day}
                                  </p>
                                  {(() => {
                                    if (isPayment) {
                                      return (
                                        <span className="text-[10px] font-extrabold text-emerald-900 bg-white border border-emerald-300 px-1.5 py-0.5 rounded shrink-0">
                                          {bill.paymentMethod || 'CASH'}
                                        </span>
                                      );
                                    }
                                    const prevCount = bill.items.filter((it) => it.isPreviousPurchase).length;
                                    const totalCount = bill.itemCount || bill.items.length;
                                    const currentCount = Math.max(0, totalCount - prevCount);
                                    if (totalCount === 0) return null;
                                    if (prevCount === 0) {
                                      return (
                                        <span className="text-[10px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded shrink-0">
                                          {totalCount} {isGu ? 'આઇટમ્સ' : 'items'}
                                        </span>
                                      );
                                    }
                                    return (
                                      <span
                                        className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded shrink-0"
                                        title={`${currentCount} Current + ${prevCount} Earlier = ${totalCount} Total`}
                                      >
                                        <span>{currentCount}</span>
                                        <span className="text-slate-400">+</span>
                                        <span className="bg-amber-100 text-amber-800 border border-amber-300 px-1 rounded font-black">
                                          {prevCount}
                                        </span>
                                        <span className="text-slate-500">({totalCount})</span>
                                      </span>
                                    );
                                  })()}
                                </div>

                                <div className="flex items-center gap-1.5 min-w-0">
                                  {isPayment ? (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[9px] font-black uppercase shrink-0">
                                      PAY
                                    </span>
                                  ) : (
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-white text-[9px] font-black uppercase shrink-0 ${bill.isInvoice ? 'bg-violet-700' : 'bg-red-600'
                                        }`}
                                    >
                                      {bill.isInvoice ? 'INVOICE' : 'BILL'}
                                    </span>
                                  )}
                                  <span className="font-mono font-extrabold text-xs text-slate-900 break-all leading-tight">
                                    {bill.billNumber}
                                  </span>
                                </div>
                              </div>

                              {/* 3. Two Separate Summary Boxes: Box 1 (Red Border) & Box 2 (Green Border) */}
                              <div className="space-y-1.5">
                                <div className="grid grid-cols-3 gap-1 rounded-lg p-1.5 border-2 border-red-300 bg-red-50/40 text-center shadow-2xs">
                                  {(() => {
                                    const prevBal = Number(bill.previousBalance || 0);
                                    const finalPayable = prevBal + Number(bill.totalAmount || 0);
                                    return (
                                      <>
                                        <div>
                                          <span className="block text-[9px] font-bold uppercase text-slate-500 leading-none">
                                            {isGu ? 'બિલ રકમ' : 'Bill Amt'}
                                          </span>
                                          <span className="font-mono font-black text-blue-700 text-xs tabular-nums mt-0.5 block">
                                            {isPayment ? '—' : `₹${bill.totalAmount.toLocaleString('en-IN')}`}
                                          </span>
                                        </div>
                                        <div className="border-x border-slate-200/80 px-1">
                                          <span className="block text-[9px] font-bold uppercase text-slate-500 leading-none">
                                            {isGu ? 'અગાઉનું' : 'Prev Due/Adv'}
                                          </span>
                                          <span
                                            className={`font-mono font-black text-xs tabular-nums mt-0.5 block ${prevBal > 0
                                              ? 'text-rose-600'
                                              : prevBal < 0
                                                ? 'text-emerald-700'
                                                : 'text-slate-500'
                                              }`}
                                          >
                                            {prevBal > 0
                                              ? `+₹${prevBal.toLocaleString('en-IN')}`
                                              : prevBal < 0
                                                ? `-₹${Math.abs(prevBal).toLocaleString('en-IN')} Adv`
                                                : 'N/A'}
                                          </span>
                                        </div>
                                        <div>
                                          <span className="block text-[9px] font-bold uppercase text-slate-500 leading-none">
                                            {isGu ? 'કુલ ચૂકવવાના પૈસા' : 'Final Payable'}
                                          </span>
                                          <span
                                            className={`font-mono font-black text-xs tabular-nums mt-0.5 block ${finalPayable > 0
                                              ? 'text-rose-600'
                                              : 'text-emerald-700'
                                              }`}
                                          >
                                            {finalPayable < 0
                                              ? `-₹${Math.abs(finalPayable).toLocaleString('en-IN')} Cr`
                                              : `₹${finalPayable.toLocaleString('en-IN')}`}
                                          </span>
                                        </div>
                                      </>
                                    );
                                  })()}
                                </div>

                                <div className="grid grid-cols-3 gap-1 rounded-lg p-1.5 border-2 border-emerald-400 bg-emerald-50/30 text-center shadow-2xs">
                                  <div>
                                    <span className="block text-[9px] font-bold uppercase text-slate-500 leading-none">
                                      {isGu ? 'ચુકવણી' : 'Payment'}
                                    </span>
                                    {!isPayment && bill.paymentReceived <= 0 ? (
                                      <span className="font-semibold text-slate-500 text-[11px] mt-0.5 block">
                                        {isGu ? 'ચૂકવેલ નથી' : 'Not Paid'}
                                      </span>
                                    ) : (
                                      <span className="font-mono font-black text-emerald-800 text-xs tabular-nums mt-0.5 block">
                                        ₹{bill.paymentReceived.toLocaleString('en-IN')}
                                      </span>
                                    )}
                                  </div>
                                  <div className="border-x border-slate-200 px-1">
                                    <span className="block text-[9px] font-bold uppercase text-slate-500 leading-none">
                                      {isGu ? 'ચુકવણી તારીખ' : 'Paid At'}
                                    </span>
                                    {(isPayment || bill.paymentReceived > 0) && bill.settledAt ? (
                                      (() => {
                                        const p = formatHistoryDateParts(bill.settledAt, isGu);
                                        return (
                                          <span className="font-mono text-[10px] font-bold text-emerald-700 mt-0.5 block leading-tight">
                                            {p.date}
                                            <span className="block text-[9px] text-emerald-600">{p.time}</span>
                                          </span>
                                        );
                                      })()
                                    ) : (
                                      <span className="font-mono text-xs font-bold text-slate-400 mt-0.5 block">-</span>
                                    )}
                                  </div>
                                  <div>
                                    <span className="block text-[9px] font-bold uppercase text-slate-500 leading-none">
                                      {isGu ? 'ચોખ્ખી બાકી' : 'Net Balance'}
                                    </span>
                                    {bill.isActive === false ? (
                                      <span className="font-semibold text-slate-400 text-[11px] mt-0.5 block">
                                        {isGu ? 'નિષ્ક્રિય' : 'Inactive'}
                                      </span>
                                    ) : (
                                      (() => {
                                        const netBal =
                                          bill.runningBalance !== undefined && bill.runningBalance !== null
                                            ? bill.runningBalance
                                            : isPayment
                                              ? null
                                              : billBalance;
                                        if (netBal === null) {
                                          return <span className="font-mono text-xs text-slate-400 mt-0.5 block">—</span>;
                                        }
                                        return (
                                          <span
                                            className={`font-mono font-black text-xs tabular-nums mt-0.5 block ${netBal > 0 ? 'text-rose-600' : 'text-emerald-700'
                                              }`}
                                          >
                                            {netBal > 0
                                              ? `₹${netBal.toLocaleString('en-IN')} ${isGu ? 'બાકી' : 'Due'}`
                                              : netBal < 0
                                                ? `₹${Math.abs(netBal).toLocaleString('en-IN')} ${isGu ? 'જમા' : 'Cr'}`
                                                : isGu
                                                  ? '✓ સંપૂર્ણ ચૂકવેલ છે'
                                                  : '✓ Fully Paid'}
                                          </span>
                                        );
                                      })()
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* 4. Action Buttons (Aligned Together, Zero Clipping) */}
                              <div className="flex items-center justify-center gap-1 flex-wrap pt-0.5">
                                {!isPayment && bill.isActive !== false && bill.customer?.id && (() => {
                                  const netDue =
                                    bill.runningBalance !== undefined && bill.runningBalance !== null
                                      ? bill.runningBalance
                                      : Math.max(0, (bill.previousBalance || 0) + bill.totalAmount - bill.paymentReceived);
                                  if (netDue <= 0 && billBalance <= 0) return null;
                                  return (
                                    <DirectTickButton
                                      billId={bill.id}
                                      billNumber={bill.billNumber}
                                      customerId={bill.customer.id}
                                      actualAmount={billBalance > 0 ? billBalance : bill.totalAmount}
                                      remainingDue={billBalance > 0 ? billBalance : bill.totalAmount}
                                      totalPayable={netDue > 0 ? netDue : billBalance}
                                      customerName={getCustomerDisplayName(bill.customer, lang === 'gu' ? 'gu' : 'en')}
                                      isCompact={true}
                                      onPaymentSuccess={() => handleServerRefresh(search, dateRange, statusFilter, activeFilter)}
                                    />
                                  );
                                })()}
                                <button
                                  type="button"
                                  onClick={() => handleEditBill(bill)}
                                  title="Edit Bill"
                                  className="h-7 px-1.5 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10.5px] font-bold flex items-center gap-0.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                                >
                                  <Pencil className="w-3 h-3" />
                                  <span>{isGu ? 'સુધારો' : 'Edit'}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedBill(bill)}
                                  title="View Bill Details"
                                  className="h-7 px-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-[10.5px] font-bold flex items-center gap-0.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>{isGu ? 'જુઓ' : 'View'}</span>
                                </button>
                                {bill.items.length > 0 && (
                                  <div className="inline-flex items-center rounded-lg border border-blue-200 bg-blue-50 divide-x divide-blue-200 shrink-0">
                                    <button
                                      type="button"
                                      disabled={downloadingBillId === bill.id}
                                      onClick={() => void handleDirectDownloadImage(bill)}
                                      title={isGu ? 'ગુજરાતી બિલ ઇમેજ ડાઉનલોડ કરો' : 'Download English Bill Image'}
                                      className="h-7 px-1.5 text-blue-700 hover:bg-blue-600 hover:text-white text-[10.5px] font-extrabold flex items-center gap-0.5 transition-colors cursor-pointer rounded-l-lg whitespace-nowrap disabled:opacity-60"
                                    >
                                      {downloadingBillId === bill.id ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Download className="w-3 h-3" />
                                      )}
                                      <span>{isGu ? 'બિલ' : 'Bill'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDownloadTargetBill(bill)}
                                      title={isGu ? 'PDF / અન્ય ભાષા વિકલ્પો' : 'PDF / Other Language Options'}
                                      className="h-7 px-1 text-blue-700 hover:bg-blue-600 hover:text-white transition-colors cursor-pointer rounded-r-lg"
                                    >
                                      <span className="text-[10px] leading-none">▾</span>
                                    </button>
                                  </div>
                                )}
                                {!isPayment && bill.items.length === 0 && !bill.attachmentUrl && (
                                  <button
                                    type="button"
                                    onClick={() => handleEditBill(bill)}
                                    title="Add Bill Image"
                                    className="h-7 px-1.5 rounded-lg bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800 text-[10.5px] font-bold flex items-center gap-0.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                                  >
                                    <ImageIcon className="w-3 h-3" />
                                    <span>{isGu ? '+ ફોટો' : '+ Img'}</span>
                                  </button>
                                )}
                                {bill.attachmentUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewAttachment({
                                        url: bill.attachmentUrl!,
                                        billNumber: bill.billNumber,
                                      })
                                    }
                                    title={isGu ? 'બિલ જુઓ / ડાઉનલોડ કરો' : 'View / Download Bill'}
                                    className="h-7 px-1.5 rounded-lg bg-purple-600 border border-purple-700 hover:bg-purple-700 text-white shadow-xs text-[10.5px] font-extrabold flex items-center gap-0.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                                  >
                                    <ImageIcon className="w-3 h-3" />
                                    <span>{isGu ? 'બિલ જુઓ' : 'View Bill'}</span>
                                  </button>
                                )}
                                {(() => {
                                  const isInactive = bill.isActive === false;
                                  const isToggling = togglingBillId === bill.id;
                                  const showGreen = isToggling ? !isInactive : isInactive;
                                  return (
                                    <button
                                      type="button"
                                      disabled={isToggling}
                                      onClick={() => void handleToggleBillActive(bill)}
                                      title={isInactive ? 'Restore Bill' : 'Deactivate Bill'}
                                      className={`h-7 px-1.5 rounded-lg border text-[10.5px] font-bold flex items-center gap-0.5 transition-all duration-200 cursor-pointer disabled:cursor-wait shrink-0 whitespace-nowrap ${showGreen
                                        ? 'border-emerald-300 bg-emerald-100 text-emerald-700'
                                        : 'border-rose-200 bg-rose-50 text-rose-700'
                                        }`}
                                    >
                                      {isToggling && <Loader2 className="w-3 h-3 animate-spin" />}
                                      <span>
                                        {isToggling
                                          ? isInactive
                                            ? isGu
                                              ? 'સક્રિય...'
                                              : 'Restoring...'
                                            : isGu
                                              ? 'નિષ્ક્રિય...'
                                              : 'Deactivating...'
                                          : isInactive
                                            ? isGu
                                              ? 'સક્રિય કરો'
                                              : 'Restore'
                                            : isGu
                                              ? 'નિષ્ક્રિય'
                                              : 'Deactive'}
                                      </span>
                                    </button>
                                  );
                                })()}
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(bill)}
                                  title={isGu ? 'કાયમ માટે ડિલીટ કરો' : 'Delete Permanently'}
                                  className="h-7 w-7 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center justify-center transition-colors cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  );
                })}
              </div>

              {/* Desktop View (md+): Standard Full Table (100% width, zero horizontal scroll) */}
              <div className="hidden md:block overflow-hidden">
                <table className="w-full table-fixed text-left text-[10.5px] border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                      <th className="py-2.5 px-1 w-[4.5%] text-center">
                        <div className="inline-flex items-center justify-center gap-2">
                          <input
                            type="checkbox"
                            checked={allListSelected}
                            onChange={(e) => toggleSelectAllInList(e.target.checked)}
                            title={isGu ? 'બધું પસંદ કરો' : 'Select All'}
                            className="w-3.5 h-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                          />
                          <span>{isGu ? 'ક્રમ' : '#'}</span>
                        </div>
                      </th>
                      <th className="py-2.5 px-1.5 w-[7%]">{isGu ? 'તારીખ અને સમય' : 'Date & Time'}</th>
                      <th className="py-2.5 px-1 w-[5%] text-center">{isGu ? 'પ્રકાર' : 'Bill Type'}</th>
                      <th className="py-2.5 px-1.5 w-[10%]">{isGu ? 'બિલ વિગત' : 'Bill Info'}</th>
                      <th className="py-2.5 px-1.5 w-[8%]">{isGu ? 'ગ્રાહક' : 'Customer'}</th>
                      <th className="py-2.5 px-1 w-[5%] text-center">{isGu ? 'વસ્તુઓ' : 'Items'}</th>
                      <th className="py-2.5 px-1 w-[5.5%] text-right">{isGu ? 'બિલ રકમ' : 'Bill Amt'}</th>
                      <th className="py-2.5 px-1 w-[6%] text-right">{isGu ? 'અગાઉનું' : 'Prev Due/Adv'}</th>
                      <th className="py-2.5 px-1 w-[6%] text-right leading-tight">{isGu ? 'કુલ ચૂકવવાના પૈસા' : 'Payable'}</th>
                      <th className="py-2.5 px-1 w-[5.5%] text-right">{isGu ? 'ચૂકવેલ' : 'Paid'}</th>
                      <th className="py-2.5 px-1 w-[6.5%] text-center">{isGu ? 'ચોખ્ખી બાકી' : 'Net Balance'}</th>
                      <th className="py-2.5 px-1 w-[6%] text-center">{isGu ? 'પેમેન્ટ' : 'Payment'}</th>
                      <th className="py-2.5 px-1 w-[6.5%] text-center">{isGu ? 'બિલ ફોટો' : 'Bill Img'}</th>
                      <th className="py-2.5 px-1 w-[5%] text-center">{isGu ? 'સ્થિતિ' : 'Status'}</th>
                      <th className="py-2.5 pl-1 pr-2 w-[13.5%] text-right">{isGu ? 'ક્રિયા' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {(() => {
                      let lastDateKey: string | null = null;
                      let isGreyGroup = false;
                      return list.map((bill) => {
                        const dObj = new Date(bill.billDate);
                        const dKey = Number.isNaN(dObj.getTime())
                          ? ''
                          : dObj.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
                        const isNewDate = lastDateKey !== null && dKey !== lastDateKey;
                        if (lastDateKey === null || dKey !== lastDateKey) {
                          if (lastDateKey !== null) isGreyGroup = !isGreyGroup;
                          lastDateKey = dKey;
                        }
                        const rowBgClass = isGreyGroup
                          ? 'bg-slate-200/65 hover:bg-slate-200/85'
                          : 'bg-white hover:bg-slate-50/80';
                        const dateSepClass = isNewDate ? 'border-t-2 border-t-slate-300' : '';

                        const statusColors =
                          {
                            PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                            PARTIAL: 'bg-amber-50 text-amber-700 border-amber-200',
                            PENDING: 'bg-red-50 text-red-700 border-red-200',
                          }[bill.status] || 'bg-slate-50 text-slate-700 border-slate-200';

                        return (
                          <tr key={bill.id} className={`transition-colors ${rowBgClass} ${dateSepClass}`}>
                            <td className="py-2 px-1 text-center">
                              <div className="inline-flex items-center justify-center gap-2">
                                <input
                                  type="checkbox"
                                  checked={selectedEntryIds.has(bill.id)}
                                  onChange={(e) => toggleSelectOne(bill.id, e.target.checked)}
                                  className="w-3.5 h-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                                />
                                <span className="font-mono font-bold text-[10px] text-slate-600">
                                  {srNoById.get(bill.id) ?? 0}
                                </span>
                              </div>
                            </td>
                            <td className="py-2 px-1.5">
                              {(() => {
                                const p = formatHistoryDateParts(bill.billDate, isGu);
                                return (
                                  <div className="font-mono leading-tight">
                                    <span className="block text-[10.5px] font-bold text-slate-900">{p.date}</span>
                                    <span className="block text-[9.5px] font-semibold text-slate-500">
                                      {p.day}, {p.time}
                                    </span>
                                  </div>
                                );
                              })()}
                            </td>

                            <td className="py-2 px-1 text-center">
                              {bill.entryType === 'PAYMENT' ? (
                                <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[9px] font-black uppercase">
                                  PAY
                                </span>
                              ) : (
                                <span
                                  className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${bill.isInvoice ? 'bg-violet-700 text-white' : 'bg-red-600 text-white'
                                    }`}
                                >
                                  {bill.isInvoice ? 'INVOICE' : 'BILL'}
                                </span>
                              )}
                            </td>

                            <td className="py-2 px-1.5 min-w-0">
                              <p className="font-extrabold text-slate-900 text-[10px] break-all leading-tight min-w-0">
                                {bill.billNumber}
                              </p>
                            </td>

                            <td className="py-2 px-1.5 min-w-0">
                              <p className="font-bold text-slate-900 truncate">
                                {getCustomerDisplayName(bill.customer, lang === 'gu' ? 'gu' : 'en')}
                              </p>
                              <p className="text-[10px] text-slate-500 font-mono truncate">
                                {ensureEnglishDigits(bill.customer.phone)}
                              </p>
                            </td>

                            <td className="py-2 px-1 text-center">
                              {(() => {
                                if (bill.entryType === 'PAYMENT') {
                                  return (
                                    <span className="text-[10.5px] font-semibold text-slate-400">
                                      N/A
                                    </span>
                                  );
                                }
                                const prevCount = bill.items.filter((it) => it.isPreviousPurchase).length;
                                const totalCount = bill.itemCount || bill.items.length;
                                const currentCount = Math.max(0, totalCount - prevCount);
                                if (totalCount === 0) {
                                  return <span className="text-[10.5px] font-semibold text-slate-400">N/A</span>;
                                }
                                if (prevCount === 0) {
                                  return (
                                    <span className="font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                                      {totalCount} {isGu ? 'આઇટમ્સ' : 'items'}
                                    </span>
                                  );
                                }
                                return (
                                  <span
                                    className="inline-flex items-center gap-0.5 font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded"
                                    title={`${currentCount} Current + ${prevCount} Earlier = ${totalCount} Total`}
                                  >
                                    <span>{currentCount}</span>
                                    <span className="text-slate-400">+</span>
                                    <span className="bg-amber-100 text-amber-800 border border-amber-300 px-1 rounded font-black">
                                      {prevCount}
                                    </span>
                                    <span className="text-slate-500 font-semibold">({totalCount})</span>
                                  </span>
                                );
                              })()}
                            </td>

                            <td className="py-2 px-1 text-right whitespace-nowrap">
                              {bill.entryType === 'PAYMENT' ? (
                                <span className="text-slate-300 text-xs">—</span>
                              ) : (
                                <span className="font-black text-blue-600 text-xs font-mono">
                                  ₹{bill.totalAmount.toLocaleString('en-IN')}
                                </span>
                              )}
                            </td>

                            <td className="py-2 px-1 text-right whitespace-nowrap font-mono">
                              {(bill.previousBalance || 0) > 0 ? (
                                <span className="font-bold text-red-600 text-[10.5px]">
                                  +₹{(bill.previousBalance || 0).toLocaleString('en-IN')}
                                </span>
                              ) : (bill.previousBalance || 0) < 0 ? (
                                <span className="font-bold text-emerald-700 text-[10.5px]">
                                  -₹{Math.abs(bill.previousBalance || 0).toLocaleString('en-IN')} Cr
                                </span>
                              ) : (
                                <span className="text-slate-400 text-[10.5px]">N/A</span>
                              )}
                            </td>

                            <td className="py-2 px-1 text-right whitespace-nowrap font-mono">
                              {(() => {
                                const payable = (bill.previousBalance || 0) + bill.totalAmount;
                                return (
                                  <span
                                    className={`font-black text-xs ${payable > 0 ? 'text-red-600' : payable < 0 ? 'text-emerald-700' : 'text-slate-400'
                                      }`}
                                  >
                                    {payable < 0
                                      ? `-₹${Math.abs(payable).toLocaleString('en-IN')} Cr`
                                      : `₹${payable.toLocaleString('en-IN')}`}
                                  </span>
                                );
                              })()}
                            </td>

                            <td className="py-2 px-1 text-right whitespace-nowrap">
                              {bill.entryType !== 'PAYMENT' && bill.paymentReceived <= 0 ? (
                                <span className="text-[10.5px] font-semibold text-slate-400">
                                  {isGu ? 'ચૂકવેલ નથી' : 'Not Paid'}
                                </span>
                              ) : (
                                <span className="font-bold text-emerald-700 text-xs font-mono">
                                  ₹{bill.paymentReceived.toLocaleString('en-IN')}
                                </span>
                              )}
                            </td>

                            <td className="py-2 px-1 text-center whitespace-nowrap font-mono">
                              {bill.isActive === false ? (
                                <span className="text-slate-400 text-[10px]">—</span>
                              ) : (
                                (() => {
                                  const netBal =
                                    bill.runningBalance !== undefined && bill.runningBalance !== null
                                      ? bill.runningBalance
                                      : bill.entryType === 'PAYMENT'
                                        ? null
                                        : bill.finalBalance;
                                  if (netBal === null || netBal === undefined) {
                                    return <span className="text-slate-300 text-xs">—</span>;
                                  }
                                  return netBal > 0 ? (
                                    <span className="inline-block text-red-700 bg-red-50 px-1.5 py-0.5 rounded border border-red-200 text-[10px] font-bold">
                                      ₹{netBal.toLocaleString('en-IN')} {isGu ? 'બાકી' : 'Due'}
                                    </span>
                                  ) : netBal < 0 ? (
                                    <span className="inline-block text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 text-[10px] font-bold">
                                      ₹{Math.abs(netBal).toLocaleString('en-IN')} Cr
                                    </span>
                                  ) : (
                                    <span className="inline-block text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 text-[10px] font-bold">
                                      {isGu ? '✓ ક્લિયર' : '✓ Clear'}
                                    </span>
                                  );
                                })()
                              )}
                            </td>

                            <td className="py-2 px-1 text-center">
                              {bill.entryType === 'PAYMENT' ? (
                                <span className="inline-block text-[9.5px] font-black uppercase px-1.5 py-0.5 rounded border bg-emerald-100 text-emerald-800 border-emerald-300">
                                  {isGu ? 'મળેલ' : 'RECEIVED'}
                                </span>
                              ) : bill.status !== 'PENDING' && !(bill.status === 'PAID' && (bill.finalBalance ?? 0) > 0) ? (
                                <span className={`inline-block text-[9.5px] font-black uppercase px-1.5 py-0.5 rounded border ${statusColors}`}>
                                  {bill.status === 'PAID' ? (isGu ? '✓ સંપૂર્ણ ચૂકવેલ છે' : '✓ FULLY PAID') : bill.status}
                                </span>
                              ) : (
                                <span className="text-slate-300 text-xs">—</span>
                              )}
                              {bill.entryType !== 'PAYMENT' && bill.settledAt && (bill.status === 'PARTIAL' || (bill.status === 'PAID' && (bill.finalBalance ?? 0) <= 0) || (bill.paymentReceived ?? 0) > 0 || (bill.settledAmount ?? 0) > 0) && (
                                <span className={`block text-[8.5px] font-bold mt-0.5 leading-tight ${bill.status === 'PARTIAL' ? 'text-amber-700' : 'text-emerald-700'}`}>
                                  {(() => {
                                    const p = formatHistoryDateParts(bill.settledAt, isGu);
                                    return `${p.date}, ${p.time}`;
                                  })()}
                                </span>
                              )}
                            </td>

                            <td className="py-2 px-1 text-center whitespace-nowrap">
                              {bill.entryType !== 'PAYMENT' && bill.items.length > 0 ? (
                                <div className="inline-flex items-center rounded-lg border border-red-200 bg-red-50 divide-x divide-red-200">
                                  <button
                                    type="button"
                                    disabled={downloadingBillId === bill.id}
                                    onClick={() => void handleDirectDownloadImage(bill)}
                                    title={isGu ? 'ગુજરાતી બિલ ઇમેજ ડાઉનલોડ કરો' : 'Download English Bill Image'}
                                    className="inline-flex items-center gap-1 px-1.5 py-1 text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer rounded-l-lg disabled:opacity-60 text-[10px] font-bold"
                                  >
                                    {downloadingBillId === bill.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Download className="w-3 h-3" />
                                    )}
                                    <span>{isGu ? 'બિલ' : 'Bill'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDownloadTargetBill(bill)}
                                    title={isGu ? 'PDF / અન્ય ભાષા વિકલ્પો' : 'PDF / Other Language Options'}
                                    className="px-1 py-1 text-red-700 hover:bg-red-600 hover:text-white transition-colors cursor-pointer rounded-r-lg"
                                  >
                                    <span className="text-[10px] leading-none">▾</span>
                                  </button>
                                </div>
                              ) : bill.entryType !== 'PAYMENT' && bill.items.length === 0 ? (
                                bill.attachmentUrl ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewAttachment({
                                        url: bill.attachmentUrl!,
                                        billNumber: bill.billNumber,
                                      })
                                    }
                                    title={isGu ? 'બિલ જુઓ / ડાઉનલોડ કરો' : 'View / Download Bill'}
                                    className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg bg-purple-600 border border-purple-700 hover:bg-purple-700 text-white shadow-xs text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    <ImageIcon className="w-3 h-3" />
                                    <span>{isGu ? 'બિલ જુઓ' : 'View Bill'}</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => handleEditBill(bill)}
                                    title="Add Bill Photo"
                                    className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg bg-amber-50 border border-amber-200 hover:bg-amber-100 text-amber-800 text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    <ImageIcon className="w-3 h-3" />
                                    <span>{isGu ? '+ ફોટો' : '+ Img'}</span>
                                  </button>
                                )
                              ) : (
                                <span className="text-slate-300 text-xs">—</span>
                              )}
                            </td>

                            <td className="py-2 px-1 text-center">
                              <span
                                className={`inline-block text-[9.5px] font-black uppercase px-1.5 py-0.5 rounded-full border ${bill.isActive === false
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}
                              >
                                {bill.isActive === false ? (isGu ? 'નિષ્ક્રિય' : 'Inactive') : isGu ? 'સક્રિય' : 'Active'}
                              </span>
                            </td>

                            <td className="py-2 pl-1 pr-2 text-right">
                              <div className="inline-flex items-center justify-end gap-0.5 flex-wrap">
                                {bill.entryType !== 'PAYMENT' && bill.isActive !== false && bill.customer?.id && (() => {
                                  const billDue = Math.max(0, bill.totalAmount - bill.paymentReceived);
                                  const netDue =
                                    bill.runningBalance !== undefined && bill.runningBalance !== null
                                      ? bill.runningBalance
                                      : Math.max(0, (bill.previousBalance || 0) + bill.totalAmount - bill.paymentReceived);
                                  if (netDue <= 0 && billDue <= 0) return null;
                                  return (
                                    <DirectTickButton
                                      billId={bill.id}
                                      billNumber={bill.billNumber}
                                      customerId={bill.customer.id}
                                      actualAmount={billDue > 0 ? billDue : bill.totalAmount}
                                      remainingDue={billDue > 0 ? billDue : bill.totalAmount}
                                      totalPayable={netDue > 0 ? netDue : billDue}
                                      customerName={getCustomerDisplayName(bill.customer, lang === 'gu' ? 'gu' : 'en')}
                                      isCompact={true}
                                      onPaymentSuccess={() => handleServerRefresh(search, dateRange, statusFilter, activeFilter)}
                                    />
                                  );
                                })()}
                                <button
                                  type="button"
                                  onClick={() => handleEditBill(bill)}
                                  title="Edit Bill"
                                  className="p-1 rounded-lg bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-700 transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedBill(bill)}
                                  title="View Bill Details"
                                  className="p-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                {(() => {
                                  const isInactive = bill.isActive === false;
                                  const isToggling = togglingBillId === bill.id;
                                  const showGreen = isToggling ? !isInactive : isInactive;
                                  return (
                                    <button
                                      type="button"
                                      disabled={isToggling}
                                      onClick={() => void handleToggleBillActive(bill)}
                                      title={isInactive ? 'Restore Bill (Active)' : 'Deactivate Bill'}
                                      className={`p-1 rounded-lg border transition-all duration-200 cursor-pointer disabled:cursor-wait ${showGreen
                                        ? 'bg-emerald-100 border-emerald-300 hover:bg-emerald-100 text-emerald-700'
                                        : 'bg-rose-50 border-rose-200 hover:bg-rose-100 text-rose-700'
                                        }`}
                                    >
                                      {isToggling ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : isInactive ? (
                                        <RotateCcw className="w-3.5 h-3.5" />
                                      ) : (
                                        <Ban className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  );
                                })()}
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(bill)}
                                  title={isGu ? 'કાયમ માટે ડિલીટ કરો' : 'Delete Permanently'}
                                  className="p-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
            </>
          );
        };

        if (isInitialLoading && allBills.length === 0) {
          return (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-12 text-center text-slate-400">
              <RefreshCw className="w-8 h-8 mx-auto mb-2 text-blue-500 animate-spin" />
              <p className="font-bold text-slate-700 text-sm">
                {isGu ? 'બિલ હિસ્ટ્રી લોડ થાય છે...' : 'Loading billing history...'}
              </p>
            </div>
          );
        }

        if (bills.length === 0) {
          return (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-12 text-center text-slate-400">
              <FileText className="w-10 h-10 mx-auto mb-2 text-slate-300" />
              <p className="font-bold text-slate-700 text-sm">
                {isGu ? 'કોઈ બિલ મળ્યું નથી' : 'No bills found'}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {isGu ? 'સર્ચ અથવા તારીખ ફિલ્ટર સાફ કરીને જુઓ' : 'Try clearing your search or date filter'}
              </p>
            </div>
          );
        }

        return (
          <div className="space-y-4">
            {activeBills.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
                {renderBillsTableAndCards(activeBills)}
              </div>
            )}

            {inactiveBills.length > 0 && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50/30 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowInactiveSection((v) => !v)}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-extrabold text-rose-800 hover:bg-rose-50/60 cursor-pointer"
                >
                  <span>
                    {isGu ? `નિષ્ક્રિય બિલ (${inactiveBills.length})` : `Inactive Bills (${inactiveBills.length})`}
                  </span>
                  {showInactiveSection ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showInactiveSection && (
                  <div className="border-t border-rose-200 bg-white">
                    {renderBillsTableAndCards(inactiveBills)}
                  </div>
                )}
              </div>
            )}

            {allBills.length >= displayLimit && displayLimit < 500 && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    const nextLimit = Math.min(displayLimit + 50, 500);
                    setDisplayLimit(nextLimit);
                    void handleServerRefresh(search, dateRange, statusFilter, activeFilter, nextLimit);
                  }}
                  className="px-4 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-extrabold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>{isGu ? 'વધુ બિલ લોડ કરો (+50)' : 'Load More History (+50)'}</span>
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* Bill Attachment Preview Modal */}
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

      {/* Bill Details Modal */}
      {selectedBill && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="fixed inset-0" onClick={() => setSelectedBill(null)} />
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-10 max-h-[85vh] flex flex-col">
            <div className="bg-slate-50 border-b border-slate-200 text-slate-900 px-5 py-3.5 flex items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-sm sm:text-base text-slate-900">
                  Bill Details: {selectedBill.billNumber}
                </h3>
                <p className="text-[11px] text-slate-500">{formatKolkataDateTime(selectedBill.billDate)}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setModalLang('en')}
                    className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${modalLang === 'en' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                      }`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalLang('gu')}
                    className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${modalLang === 'gu' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                      }`}
                  >
                    ગુજ
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedBill(null)}
                  className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-4 overflow-y-auto space-y-4 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl">
                <p className="text-[10px] uppercase font-bold text-slate-400">Customer</p>
                <p className="font-extrabold text-sm text-slate-900">
                  {displayLang === 'gu' && selectedBill.customer.nameGu?.trim()
                    ? selectedBill.customer.nameGu.trim()
                    : selectedBill.customer.name}
                </p>
                <p className="text-slate-600 font-mono">
                  {ensureEnglishDigits(selectedBill.customer.phone)}
                  {(displayLang === 'gu' && selectedBill.customer.addressGu?.trim()
                    ? selectedBill.customer.addressGu.trim()
                    : selectedBill.customer.address)
                    ? ` • ${displayLang === 'gu' && selectedBill.customer.addressGu?.trim()
                      ? selectedBill.customer.addressGu.trim()
                      : selectedBill.customer.address
                    }`
                    : ''}
                </p>
              </div>

              <div>
                <p className="text-[10px] uppercase font-bold text-slate-400 mb-2">
                  Items ({selectedBill.items.length})
                </p>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {selectedBill.items.map((item) => {
                    const displayProd = formatProductForLanguage(
                      item.productName,
                      displayLang,
                      item.productNameGu
                    );
                    const displayVar = formatVariantForLanguage(
                      item.variantName,
                      null,
                      displayLang,
                      item.variantNameGu
                    );
                    return (
                      <div
                        key={item.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 bg-white text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-slate-900 break-words">{displayProd}</p>
                          <p className="text-[10px] text-slate-500 break-words">
                            {displayVar} • {item.quantity} × ₹{item.unitPrice}
                          </p>
                        </div>
                        <span className="font-extrabold text-slate-900 shrink-0">
                          ₹{item.totalPrice.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl space-y-1.5 font-bold">
                <div className="flex justify-between text-slate-600">
                  <span>Current Bill Total:</span>
                  <span className="text-slate-900">
                    ₹{selectedBill.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Payment Received:</span>
                  <span>
                    - ₹{selectedBill.paymentReceived.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                {selectedBill.finalBalance !== null && (
                  <div className="flex justify-between text-blue-900 border-t border-slate-200 pt-1.5">
                    <span>Final Account Balance:</span>
                    <span>
                      {selectedBill.finalBalance > 0
                        ? `₹${selectedBill.finalBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (Due)`
                        : selectedBill.finalBalance < 0
                          ? `₹${Math.abs(selectedBill.finalBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })} (Credit)`
                          : '₹0.00 (Settled)'}
                    </span>
                  </div>
                )}
                {selectedBill.status === 'PAID' && selectedBill.settledAt && (
                  <div className="flex justify-between text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-2 font-bold text-xs mt-1">
                    <span>{isGu ? 'ચૂકવેલ તારીખ & સમય:' : 'Settled On:'}</span>
                    <span className="font-mono">
                      {formatKolkataDateTime(selectedBill.settledAt, isGu ? 'gu' : 'en')}
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="p-3 bg-slate-100 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedBill(null)}
                className="py-1.5 px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold"
              >
                Close
              </button>
              {selectedBill.items.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDownloadTargetBill(selectedBill)}
                  className="py-1.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reusable Download Variations Modal */}
      <InvoiceDownloadModal
        isOpen={Boolean(downloadTargetBill)}
        onClose={() => setDownloadTargetBill(null)}
        invoiceData={
          downloadTargetBill
            ? buildInvoicePayload(downloadTargetBill, downloadTargetBill.customer, {
              settledAt: downloadTargetBill.settledAt,
              notes: downloadTargetBill.notes,
            })
            : null
        }
        billNumber={downloadTargetBill?.billNumber}
        customerName={downloadTargetBill?.customer.name}
      />

      {/* Edit Manual Bill Modal (for bills created via Add Bill / Invoice) */}
      {editingManualBill && (
        <IncreaseDueModal
          isOpen={!!editingManualBill}
          onClose={() => {
            setEditingManualBill(null);
            void handleServerRefresh(search, dateRange, statusFilter, activeFilter);
          }}
          customerId={editingManualBill.customer.id}
          customerName={getCustomerDisplayName(editingManualBill.customer, lang === 'gu' ? 'gu' : 'en')}
          currentTotalDue={0}
          editBill={{
            id: editingManualBill.id,
            billNumber: editingManualBill.billNumber,
            totalAmount: editingManualBill.totalAmount,
            billDate: editingManualBill.billDate,
            notes: editingManualBill.notes || null,
            attachmentUrl: editingManualBill.attachmentUrl || null,
          }}
        />
      )}

      {/* Edit Payment Modal (for Payment rows in History) */}
      {editingPaymentItem && (
        <EditPaymentModal
          isOpen={!!editingPaymentItem}
          onClose={() => {
            setEditingPaymentItem(null);
            void handleServerRefresh(search, dateRange, statusFilter, activeFilter);
          }}
          payment={{
            id: editingPaymentItem.paymentId || editingPaymentItem.id.replace(/^pay-/, ''),
            amount: editingPaymentItem.paymentReceived,
            paymentDate: editingPaymentItem.billDate,
            notes: editingPaymentItem.notes || null,
          }}
          customerName={getCustomerDisplayName(editingPaymentItem.customer, lang === 'gu' ? 'gu' : 'en')}
        />
      )}

      <DeleteConfirmModal
        isOpen={!!deleteTarget}
        title={
          deleteTarget?.entryType === 'PAYMENT'
            ? isGu
              ? 'ચુકવણી કાયમ માટે ડિલીટ કરવી છે?'
              : 'Delete Payment Permanently?'
            : isGu
              ? 'બિલ કાયમ માટે ડિલીટ કરવું છે?'
              : 'Delete Bill Permanently?'
        }
        itemLabel={deleteTarget?.billNumber}
        description={
          isGu
            ? 'આ એન્ટ્રી કાયમ માટે ડિલીટ થઈ જશે અને ગ્રાહકની બાકી રકમ ફરીથી ગણાશે. આ ક્રિયા પાછી લઈ શકાશે નહીં.'
            : 'This will permanently delete the record and recalculate the customer balance. This action cannot be undone.'
        }
        isDeleting={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />

      <DeleteConfirmModal
        isOpen={showBulkDeleteConfirm}
        title={
          isGu
            ? `પસંદ કરેલ ${selectedEntryIds.size} એન્ટ્રી ડિલીટ કરવી છે?`
            : `Delete ${selectedEntryIds.size} Selected Entries?`
        }
        itemLabel={`${selectedEntryIds.size} ${isGu ? 'એન્ટ્રી' : 'items'}`}
        description={
          isGu
            ? 'પસંદ કરેલ તમામ બિલ/ચુકવણી કાયમ માટે ડિલીટ થઈ જશે અને ગ્રાહકની બાકી રકમ ફરીથી ગણાશે.'
            : 'All selected bills/payments will be permanently deleted and customer balances will be recalculated.'
        }
        isDeleting={isBulkDeleting}
        onCancel={() => setShowBulkDeleteConfirm(false)}
        onConfirm={() => void handleConfirmBulkDelete()}
      />
    </div>
  );
}