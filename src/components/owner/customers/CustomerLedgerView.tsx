'use client';

import { useState, useMemo } from 'react';
import {
  ReceiptText,
  Trash2,
  Search,
  History,
  Loader2,
  Edit2,
  BookOpen,
  ArrowUpDown,
  Calendar,
  FileText,
  Eye,
  Download,
  Columns2,
  X,
  Ban,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
} from 'lucide-react';
import { downloadAttachmentImage } from '@/lib/downloadAttachment';
import DirectTickButton from './DirectTickButton';
import IncreaseDueModal from './IncreaseDueModal';
import EditPaymentModal from './EditPaymentModal';
import TransactionDetailModal from './TransactionDetailModal';
import { bulkDeleteEntries, deleteBill, deletePayment, toggleBillActiveAction, togglePaymentActiveAction } from '@/lib/customerActions';
import { extractExplicitBillSettledAmount, isRedundantSettlementPayment, parseBillSettlement } from '@/lib/ledgerUtils';
import { downloadInvoiceImage, BillLanguage } from '@/lib/invoicePdfGenerator';
import { buildInvoicePayload } from '@/lib/invoicePayloadBuilder';
import { openPrintableReportPdf } from '@/lib/customerReportPdf';
import InvoiceDownloadModal from '@/components/common/InvoiceDownloadModal';
import { formatDateTime, formatLedgerDate, formatLedgerTime } from '@/lib/dateFormat';
import { generateAutoBillNumber } from '@/lib/utils';
import { useLanguage } from '@/components/LanguageProvider';
import { toast } from 'sonner';
import { useRouter } from 'next/navigation';

export interface BillItem {
  id: string;
  isInvoice?: boolean;
  billNumber: string;
  billDate: string | Date;
  totalAmount: number;
  subtotal?: number | null;
  previousBalance?: number | null;
  paymentReceived?: number | null;
  finalBalance?: number | null;
  paymentMethod?: string | null;
  settledAmount?: number | null;
  settledAt?: string | Date | null;
  status: 'PENDING' | 'PARTIAL' | 'PAID' | 'OVERPAID';
  isActive?: boolean;
  attachmentUrl?: string | null;
  notes: string | null;
  createdAt: string | Date;
  updatedAt?: string | Date | null;
  paidAmount: number;
  remainingDue: number;
  items?: {
    id?: string;
    productName: string;
    productNameGu?: string | null;
    rawProductName?: string;
    variantName?: string | null;
    variantNameGu?: string | null;
    rawVariantName?: string;
    pcs?: string | number | null;
    mrp?: string | number | null;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
  }[];
  payments: {
    id: string;
    amount: number;
    paymentDate: string | Date;
    notes: string | null;
  }[];
}

export interface PaymentItem {
  id: string;
  amount: number;
  paymentDate: string | Date;
  createdAt?: string | Date;
  updatedAt?: string | Date | null;
  notes: string | null;
  isActive?: boolean;
  billNumber?: string | null;
  billId?: string | null;
}

interface CustomerLedgerViewProps {
  customerId: string;
  customerName: string;
  customer?: {
    name: string;
    nameGu?: string | null;
    phone?: string | null;
    address?: string | null;
    addressGu?: string | null;
    gstNumber?: string | null;
  };
  bills: BillItem[];
  payments: PaymentItem[];
}

function getEffectiveUpdatedDate(
  createdAt?: Date | string | null,
  updatedAt?: Date | string | null,
  settledAt?: Date | string | null
): Date | null {
  if (!updatedAt) return null;
  const updatedTime = new Date(updatedAt).getTime();
  if (isNaN(updatedTime)) return null;

  if (createdAt) {
    const createdTime = new Date(createdAt).getTime();
    if (!isNaN(createdTime) && Math.abs(updatedTime - createdTime) < 3000) {
      return null;
    }
  }

  if (settledAt) {
    const settledTime = new Date(settledAt).getTime();
    if (!isNaN(settledTime) && Math.abs(updatedTime - settledTime) < 3000) {
      return null;
    }
  }

  return new Date(updatedTime);
}



export interface StatementRow {
  id: string;
  date: Date;                  // Bill or Payment date (BILL_Date & Time)
  transactionDate: Date;       // System entry date (Transaction_Date & Time)
  settledAtDate?: Date | null; // Date & time when bill was settled or partially settled (Settled / Partial Settled On)
  updatedAtDate?: Date | null; // Modified / Recorded date & time (Updated On - LAST COLUMN in UI)
  type: 'BILL' | 'PAYMENT';
  refNumber: string;
  notes: string | null;
  debit: number;   // Bill Amount (Increases Due)
  credit: number;  // Payment Received or Settled Bill (Decreases Due)
  prevBalance: number;
  finalPayable: number;
  runningBalance: number;
  billId?: string;
  paymentId?: string;
  isBillActive?: boolean;
  isPaymentActive?: boolean;
  billStatus?: 'PENDING' | 'PARTIAL' | 'PAID' | 'OVERPAID';
  remainingDue?: number;
  paidAmount?: number;
  paidDate?: Date | null;
  billObj?: BillItem;
  paymentObj?: PaymentItem;
}

export default function CustomerLedgerView({
  customerId,
  customerName,
  customer,
  bills,
  payments,
}: CustomerLedgerViewProps) {
  const router = useRouter();
  const { lang } = useLanguage();
  const isGu = lang === 'gu';
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'this_week' | 'this_month' | 'custom'>('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc'); // Newest first default
  const [selectedDetailRow, setSelectedDetailRow] = useState<StatementRow | null>(null);
  const [editingBill, setEditingBill] = useState<BillItem | null>(null);
  const [editingPayment, setEditingPayment] = useState<PaymentItem | null>(null);

  const handleEditBill = (b: BillItem) => {
    if (!b.items || b.items.length === 0) {
      setEditingBill(b);
    } else {
      router.push(`/owner/billing?editBillId=${b.id}`);
    }
  };
  const [deletingBillId, setDeletingBillId] = useState<string | null>(null);
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | null>(null);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [showInactiveSection, setShowInactiveSection] = useState(false);
  const [previewAttachment, setPreviewAttachment] = useState<{ url: string; billNumber: string } | null>(null);
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<{
    type: 'bill' | 'payment';
    id: string;
    label: string;
  } | null>(null);
  const [downloadModalRow, setDownloadModalRow] = useState<StatementRow | null>(null);

  const handleToggleBillActive = async (billId: string, currentlyInactive: boolean) => {
    const key = `bill:${billId}`;
    if (togglingKey) return;
    setTogglingKey(key);
    try {
      const nextActive = currentlyInactive;
      const res = await toggleBillActiveAction(billId, nextActive);
      if (res.success) {
        toast.success(nextActive ? 'Bill restored to Active!' : 'Bill marked Inactive!');
        router.refresh();
      } else {
        toast.error(res.error || 'Failed to update bill status.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update bill status.');
    } finally {
      setTogglingKey(null);
    }
  };

  const handleTogglePaymentActive = async (paymentId: string, currentlyInactive: boolean) => {
    const key = `pay:${paymentId}`;
    if (togglingKey) return;
    setTogglingKey(key);
    try {
      const nextActive = currentlyInactive;
      const res = await togglePaymentActiveAction(paymentId, nextActive);
      if (res.success) {
        toast.success(nextActive ? 'Payment restored to Active!' : 'Payment marked Inactive!');
        router.refresh();
      } else {
        toast.error(res.error || 'Failed to update payment status.');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Failed to update payment status.');
    } finally {
      setTogglingKey(null);
    }
  };

  const handleDownloadPdfForRow = async (
    row: StatementRow,
    lang: BillLanguage = isGu ? 'gu' : 'en'
  ) => {
    if (!row.billObj) return;
    const effectiveBillObj = {
      ...row.billObj,
      previousBalance: row.prevBalance,
      finalBalance: row.runningBalance,
    };
    const layoutMode = (row.billObj.items?.length || 0) > 10 ? 'double' : 'single';
    const payload = buildInvoicePayload(effectiveBillObj, customer || { name: customerName }, {
      language: lang,
      layoutMode,
      settledAt: row.runningBalance <= 0 ? row.settledAtDate : null,
      notes: row.notes,
    });

    try {
      const copiedPhone = await downloadInvoiceImage(payload);
      toast.success(
        copiedPhone
          ? `Saved Bill Image (${lang === 'gu' ? 'ગુજરાતી' : 'English'}) & copied ${copiedPhone}!`
          : `Saved Bill #${row.refNumber} Image (${lang === 'gu' ? 'ગુજરાતી' : 'English'})`
      );
    } catch (err) {
      console.error('Error downloading invoice image:', err);
      toast.error(isGu ? 'બિલ ઇમેજ ડાઉનલોડ નિષ્ફળ ગઈ' : 'Failed to download invoice image');
    }
  };



  // Build unified chronological Bank Statement
  const statementRows: StatementRow[] = useMemo(() => {
    const entries: {
      id: string;
      date: Date;
      transactionDate: Date;
      settledAtDate?: Date | null;
      updatedAtDate?: Date | null;
      type: 'BILL' | 'PAYMENT';
      refNumber: string;
      notes: string | null;
      debit: number;
      credit: number;
      billId?: string;
      paymentId?: string;
      billStatus?: 'PENDING' | 'PARTIAL' | 'PAID' | 'OVERPAID';
      isBillActive?: boolean;
      isPaymentActive?: boolean;
      remainingDue?: number;
      paidAmount?: number;
      paidDate?: Date | null;
      billObj?: BillItem;
      paymentObj?: PaymentItem;
    }[] = [];

    const billInfoMap = new Map<string, { directSettled: number | null; status: string }>();
    bills.forEach((b) => {
      billInfoMap.set(b.id, {
        directSettled: extractExplicitBillSettledAmount(b),
        status: b.status,
      });
    });

    // Add bills (only real bills > 0)
    bills.filter((b) => b.totalAmount > 0).forEach((b) => {
      const { settledAmount, settledAt, cleanNote } = parseBillSettlement(
        b.notes,
        b.totalAmount,
        b.status,
        b.settledAt || b.updatedAt
      );

      const standaloneBillPayments = (b.payments || []).filter(
        (p) => Number(p.amount) > 0 && !isRedundantSettlementPayment({ ...p, billId: b.id }, billInfoMap)
      );
      const standaloneLinkedPaid = standaloneBillPayments.reduce(
        (sum, p) => sum + Number(p.amount),
        0
      );

      // Direct credit on the Bill row comes strictly from settledAmount (never double-count standalone Payment rows)
      const explicitSettled =
        b.settledAmount !== undefined && b.settledAmount !== null
          ? Number(b.settledAmount)
          : settledAmount !== null && b.status !== 'PAID'
            ? Number(settledAmount)
            : null;

      let directSettled = explicitSettled;
      if (directSettled === null && b.status === 'PAID' && standaloneLinkedPaid === 0) {
        directSettled = b.totalAmount;
      }

      const creditAmount = directSettled ?? 0;
      const totalEffectivePaid = creditAmount + standaloneLinkedPaid;
      const finalSettledAt = b.settledAt ? new Date(b.settledAt) : settledAt;

      const remainingDue = Math.max(0, b.totalAmount - totalEffectivePaid);
      const isOverpaid = totalEffectivePaid > b.totalAmount && b.totalAmount > 0;
      const effectiveStatus: 'PENDING' | 'PARTIAL' | 'PAID' | 'OVERPAID' = isOverpaid
        ? 'OVERPAID'
        : totalEffectivePaid >= b.totalAmount && b.totalAmount > 0
          ? 'PAID'
          : totalEffectivePaid > 0
            ? 'PARTIAL'
            : 'PENDING';

      // Settled date is only present if bill is actually settled / partial
      const settledAtDate = effectiveStatus !== 'PENDING' ? finalSettledAt : null;

      // Updated date is only present if bill was modified via Edit Bill (not just settled)
      const updatedAtDate = getEffectiveUpdatedDate(b.createdAt, b.updatedAt, settledAtDate);

      entries.push({
        id: `bill-${b.id}`,
        date: new Date(b.billDate),
        transactionDate: b.createdAt ? new Date(b.createdAt) : new Date(b.billDate),
        settledAtDate,
        updatedAtDate,
        type: 'BILL',
        refNumber: b.billNumber,
        notes: cleanNote,
        debit: b.totalAmount,
        credit: creditAmount,
        billId: b.id,
        billStatus: effectiveStatus,
        isBillActive: b.isActive !== false,
        remainingDue,
        paidAmount: creditAmount,
        paidDate: effectiveStatus === 'PAID' ? (settledAtDate || updatedAtDate) : null,
        billObj: b,
      });
    });

    // Add real standalone payments (excluding legacy 'Cleared bill:' and duplicate 'Paid at billing' entries)
    payments
      .filter((p) => p.amount > 0 && !isRedundantSettlementPayment(p, billInfoMap))
      .forEach((p) => {
        const updatedAtDate = getEffectiveUpdatedDate(p.createdAt, p.updatedAt);
        entries.push({
          id: `pay-${p.id}`,
          date: new Date(p.paymentDate),
          transactionDate: p.createdAt ? new Date(p.createdAt) : new Date(p.paymentDate),
          settledAtDate: null,
          updatedAtDate,
          type: 'PAYMENT',
          refNumber: generateAutoBillNumber(p.paymentDate, 'PAYMENT'),
          notes: p.notes ? p.notes : null,
          debit: 0,
          credit: p.amount,
          paymentId: p.id,
          isPaymentActive: p.isActive !== false,
          paymentObj: p,
        });
      });

    // Sort chronologically ascending to compute running balance accurately
    entries.sort((a, b) => a.date.getTime() - b.date.getTime() || a.transactionDate.getTime() - b.transactionDate.getTime());

    let balance = 0;
    const computed = entries.map((entry) => {
      const isInactiveBill = entry.type === 'BILL' && (entry as any).isBillActive === false;
      const isInactivePayment = entry.type === 'PAYMENT' && (entry as any).isPaymentActive === false;
      const prevBalance = balance;
      const finalPayable = prevBalance + entry.debit;
      if (!isInactiveBill && !isInactivePayment) {
        balance += entry.debit - entry.credit;
      }
      return {
        ...entry,
        prevBalance,
        finalPayable,
        runningBalance: balance,
      };
    });

    // Return according to sortOrder
    if (sortOrder === 'desc') {
      return computed.reverse();
    }
    return computed;
  }, [bills, payments, sortOrder]);

  // Filtered Statement by Date & Search
  const filteredStatement = useMemo(() => {
    return statementRows.filter((r) => {
      const rowDate = new Date(r.date);

      // Date Filtering
      if (dateFilter === 'today') {
        const today = new Date();
        const isSameDay =
          rowDate.getDate() === today.getDate() &&
          rowDate.getMonth() === today.getMonth() &&
          rowDate.getFullYear() === today.getFullYear();
        if (!isSameDay) return false;
      } else if (dateFilter === 'this_week') {
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        if (rowDate < sevenDaysAgo) return false;
      } else if (dateFilter === 'this_month') {
        const now = new Date();
        if (rowDate.getMonth() !== now.getMonth() || rowDate.getFullYear() !== now.getFullYear()) {
          return false;
        }
      } else if (dateFilter === 'custom') {
        const rowTime = rowDate.getTime();
        if (customStartDate) {
          const startTime = new Date(customStartDate + 'T00:00:00').getTime();
          if (rowTime < startTime) return false;
        }
        if (customEndDate) {
          const endTime = new Date(customEndDate + 'T23:59:59').getTime();
          if (rowTime > endTime) return false;
        }
      }

      // Search query filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchRef = r.refNumber.toLowerCase().includes(q);
        const matchNotes = r.notes ? r.notes.toLowerCase().includes(q) : false;
        const matchDebit = r.debit.toString().includes(q);
        const matchCredit = r.credit.toString().includes(q);
        if (!matchRef && !matchNotes && !matchDebit && !matchCredit) return false;
      }

      return true;
    });
  }, [statementRows, dateFilter, customStartDate, customEndDate, searchQuery]);

  // Aggregate Statement Matrix
  const totalDebit = useMemo(() => {
    return filteredStatement.reduce(
      (sum, r) => sum + (r.type === 'BILL' && r.isBillActive === false ? 0 : r.debit),
      0
    );
  }, [filteredStatement]);

  const totalCredit = useMemo(() => {
    return filteredStatement.reduce(
      (sum, r) =>
        sum +
        ((r.type === 'BILL' && r.isBillActive === false) ||
          (r.type === 'PAYMENT' && r.isPaymentActive === false)
          ? 0
          : r.credit),
      0
    );
  }, [filteredStatement]);

  const netStatementBalance = totalDebit - totalCredit;

  const periodPdfLabel =
    dateFilter === 'this_month'
      ? 'This Month'
      : dateFilter === 'today'
        ? 'Today'
        : dateFilter === 'this_week'
          ? 'This Week'
          : dateFilter === 'custom'
            ? 'Custom Range'
            : 'All Time';

  const handleDownloadPeriodPdf = () => {
    const activeRows = filteredStatement.filter(
      (r) =>
        !(r.type === 'BILL' && r.isBillActive === false) &&
        !(r.type === 'PAYMENT' && r.isPaymentActive === false)
    );
    const fmt = (n: number) => {
      const rounded = Math.round(n * 100) / 100;
      const hasFraction = Math.abs(rounded - Math.trunc(rounded)) > 0.001;
      return `₹${rounded.toLocaleString('en-IN', {
        minimumFractionDigits: hasFraction ? 2 : 0,
        maximumFractionDigits: 2,
      })}`;
    };

    const custName = customer?.name || 'Customer';
    const custPhone = customer?.phone || '';
    const custAddress = customer?.address || '';

    const overallNet = statementRows.reduce((acc, r) => {
      if (r.type === 'BILL' && r.isBillActive === false) return acc;
      if (r.type === 'PAYMENT' && r.isPaymentActive === false) return acc;
      return acc + r.debit - r.credit;
    }, 0);
    const actualDue = overallNet > 0 ? overallNet : 0;
    const actualAdv = overallNet < 0 ? Math.abs(overallNet) : 0;
    const actualNetValue =
      actualDue > 0
        ? `Due ${fmt(actualDue)}`
        : actualAdv > 0
          ? `Adv ${fmt(actualAdv)}`
          : '₹0';
    const periodNetSub =
      netStatementBalance > 0
        ? `Period: Due ${fmt(netStatementBalance)}`
        : netStatementBalance < 0
          ? `Period: Adv ${fmt(Math.abs(netStatementBalance))}`
          : 'Period: ₹0';

    const rowDateKeys = activeRows.map((r) => formatLedgerDate(r.date));

    openPrintableReportPdf({
      title: `${periodPdfLabel} Details`,
      filename: `KSA_${custName.replace(/\s+/g, '_')}_${periodPdfLabel.replace(/\s+/g, '_')}`,
      customerInfo: {
        name: custName,
        phone: custPhone,
        address: custAddress,
      },
      summaryCards: [
        { label: `${periodPdfLabel} Billed`, value: fmt(totalDebit), tone: 'blue' },
        { label: `${periodPdfLabel} Paid`, value: fmt(totalCredit), tone: 'green' },
        {
          label: 'Net Balance',
          value: actualNetValue,
          subtext: periodNetSub,
          tone: actualDue > 0 ? 'red' : actualAdv > 0 ? 'green' : 'neutral',
        },
        { label: 'Total Entries', value: String(activeRows.length), tone: 'amber' },
      ],
      columns: ['Date & Time (IST)', 'Ref #', 'Type', 'Billed', 'Paid', 'Net Balance', 'Notes'],
      numericCols: [3, 4, 5],
      rowDateKeys,
      rows: activeRows.map((r) => {
        const isInvoice =
          r.type === 'BILL' &&
          ((r.billObj?.items?.length || 0) === 0 || r.refNumber.startsWith('KSA_INVOICE_'));
        return [
          `${formatLedgerDate(r.date)}, ${new Date(r.date).toLocaleTimeString('en-IN', {
            timeZone: 'Asia/Kolkata',
            hour: '2-digit',
            minute: '2-digit',
            hour12: true,
          })}`,
          r.refNumber,
          isInvoice ? 'INVOICE' : r.type,
          r.debit > 0 ? fmt(r.debit) : '—',
          r.credit > 0 ? fmt(r.credit) : '—',
          r.runningBalance > 0
            ? `Due ${fmt(r.runningBalance)}`
            : r.runningBalance < 0
              ? `Adv ${fmt(Math.abs(r.runningBalance))}`
              : '₹0',
          r.notes || '—',
        ];
      }),
      footerRow: [
        'Total',
        `${activeRows.length} Entries`,
        '',
        fmt(totalDebit),
        fmt(totalCredit),
        actualNetValue,
        '',
      ],
    });
  };

  const activeStatementRows = useMemo(
    () =>
      filteredStatement.filter(
        (r) =>
          !(r.type === 'BILL' && r.isBillActive === false) &&
          !(r.type === 'PAYMENT' && r.isPaymentActive === false)
      ),
    [filteredStatement]
  );

  const inactiveStatementRows = useMemo(
    () =>
      filteredStatement.filter(
        (r) =>
          (r.type === 'BILL' && r.isBillActive === false) ||
          (r.type === 'PAYMENT' && r.isPaymentActive === false)
      ),
    [filteredStatement]
  );

  const [selectedRowIds, setSelectedRowIds] = useState<Set<string>>(new Set());
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const handleConfirmBulkDelete = async () => {
    if (selectedRowIds.size === 0 || isBulkDeleting) return;
    const selectedRows = filteredStatement.filter((r) => selectedRowIds.has(r.id));
    if (selectedRows.length === 0) {
      setShowBulkDeleteConfirm(false);
      setSelectedRowIds(new Set());
      return;
    }
    setIsBulkDeleting(true);
    try {
      const payload = selectedRows
        .map((r) => ({
          id: r.type === 'BILL' ? r.billId : r.paymentId,
          entryType: (r.type === 'BILL' ? 'BILL' : 'PAYMENT') as 'BILL' | 'PAYMENT',
        }))
        .filter((x): x is { id: string; entryType: 'BILL' | 'PAYMENT' } => Boolean(x.id));
      const res = await bulkDeleteEntries(payload);
      if (res.success) {
        toast.success(
          isGu
            ? `${payload.length} એન્ટ્રી કાયમ માટે ડિલીટ થઈ!`
            : `${payload.length} entries permanently deleted!`
        );
        setSelectedRowIds(new Set());
        setShowBulkDeleteConfirm(false);
        router.refresh();
      } else {
        toast.error(res.error || 'Failed to delete selected entries');
      }
    } catch (err: any) {
      toast.error(err?.message || 'Error deleting selected entries');
    } finally {
      setIsBulkDeleting(false);
    }
  };

  const handleDeleteBill = (billId: string, billNumber: string) => {
    setConfirmDeleteTarget({ type: 'bill', id: billId, label: billNumber });
  };

  const handleDeletePayment = (paymentId: string) => {
    setConfirmDeleteTarget({ type: 'payment', id: paymentId, label: 'Payment' });
  };

  const executeConfirmedDelete = async () => {
    if (!confirmDeleteTarget) return;
    const target = confirmDeleteTarget;

    if (target.type === 'bill') {
      setDeletingBillId(target.id);
      try {
        const res = await deleteBill(target.id);
        if (res.success) {
          toast.success(`Bill "${target.label}" deleted`);
          setConfirmDeleteTarget(null);
          router.refresh();
        } else {
          toast.error(res.error || 'Failed to delete bill');
        }
      } catch (err: any) {
        toast.error(err.message || 'Error deleting bill');
      } finally {
        setDeletingBillId(null);
      }
      return;
    }

    setDeletingPaymentId(target.id);
    try {
      const res = await deletePayment(target.id);
      if (res.success) {
        toast.success('Payment deleted');
        setConfirmDeleteTarget(null);
        router.refresh();
      } else {
        toast.error(res.error || 'Failed to delete payment');
      }
    } catch (err: any) {
      toast.error(err.message || 'Error deleting payment');
    } finally {
      setDeletingPaymentId(null);
    }
  };

  return (
    <div className="space-y-4 font-sans">
      {/* Date Filter & Search Navigation Bar */}
      <div className="space-y-2 pb-2 border-b border-slate-200">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          {/* Date Filter Pills (all 5 fit cleanly in 1 row on mobile & desktop) */}
          <div className="grid grid-cols-5 sm:flex items-center gap-0.5 sm:gap-1 bg-slate-100 p-1 rounded-xl shrink-0">
            {[
              { id: 'all', label: isGu ? 'બધા' : 'All' },
              { id: 'today', label: isGu ? 'આજ' : 'Today' },
              { id: 'this_week', label: isGu ? 'અઠવાડિયું' : 'Week' },
              { id: 'this_month', label: isGu ? 'મહિનો' : 'Month' },
              { id: 'custom', label: isGu ? 'તારીખ' : 'Custom' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDateFilter(tab.id as any)}
                className={`flex items-center justify-center gap-1 px-1.5 sm:px-2.5 py-1 rounded-lg text-[10.5px] sm:text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${dateFilter === tab.id
                  ? 'bg-white text-blue-600 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
                  }`}
              >
                <Calendar className={`h-3 w-3 shrink-0 ${tab.id === 'custom' ? '' : 'hidden sm:inline'}`} />
                <span className="truncate">{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Search & Sort Controls */}
          <div className="flex items-center gap-1.5 w-full lg:w-auto">
            <div className="relative flex-1 sm:w-64">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isGu ? 'વિગત / નોંધ શોધો...' : 'Search statement / notes...'}
                className={`w-full rounded-xl border border-slate-300 bg-white pl-8 pr-2.5 py-1.5 text-slate-900 shadow-2xs focus:border-blue-600 focus:outline-none focus:ring-1 focus:ring-blue-600 ${isGu ? 'text-xs sm:text-sm font-semibold placeholder:text-slate-600' : 'text-xs font-medium placeholder:text-slate-400'
                  }`}
              />
            </div>

            <button
              type="button"
              onClick={() => setSortOrder(sortOrder === 'desc' ? 'asc' : 'desc')}
              title="Toggle Date Sorting"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white text-[11px] sm:text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shrink-0 shadow-2xs cursor-pointer"
            >
              <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" />
              <span>
                {sortOrder === 'desc'
                  ? isGu ? 'નવું' : 'Newest'
                  : isGu ? 'જૂનું' : 'Oldest'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPeriodPdf}
              title={`Download ${periodPdfLabel} Details PDF`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-[11px] sm:text-xs font-bold text-white transition-colors shrink-0 shadow-xs cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>
                {dateFilter === 'all'
                  ? isGu ? 'PDF' : 'PDF'
                  : `${periodPdfLabel} PDF`}
              </span>
            </button>
          </div>
        </div>

        {/* Custom Date Range Pickers (Visible when 'custom' is selected) */}
        {dateFilter === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 p-3 bg-blue-50/60 rounded-xl border border-blue-100 text-xs animate-in fade-in duration-150">
            <span className="font-semibold text-slate-700">{isGu ? 'શરૂઆત:' : 'From Date:'}</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-base sm:text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            <span className="font-semibold text-slate-700 ml-2">{isGu ? 'અંત:' : 'To Date:'}</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-base sm:text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
            />
            {(customStartDate || customEndDate) && (
              <button
                type="button"
                onClick={() => {
                  setCustomStartDate('');
                  setCustomEndDate('');
                }}
                className="ml-auto text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
              >
                {isGu ? 'તારીખ સાફ કરો' : 'Clear Dates'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bulk Delete Action Bar */}
      {selectedRowIds.size > 0 && (
        <div className="sticky top-[calc(3.5rem+0.25rem)] z-20 flex items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 shadow-sm">
          <span className="text-xs font-extrabold text-rose-900">
            {isGu ? `${selectedRowIds.size} પસંદ કરેલ` : `${selectedRowIds.size} selected`}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedRowIds(new Set())}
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
              <span>{isGu ? `ડિલીટ (${selectedRowIds.size})` : `Delete Selected (${selectedRowIds.size})`}</span>
            </button>
          </div>
        </div>
      )}

      {/* PASSBOOK / BANK STATEMENT (ACTIVE) */}
      {(() => {
        const renderStatementTableAndCards = (rows: StatementRow[], showMatrixFooter: boolean) => {
          const srNoById = new Map(rows.map((r, idx) => [r.id, idx + 1]));
          const rowIds = rows.map((r) => r.id);
          const allRowsSelected = rowIds.length > 0 && rowIds.every((id) => selectedRowIds.has(id));
          const toggleSelectAllRows = (checked: boolean) => {
            setSelectedRowIds((prev) => {
              const next = new Set(prev);
              if (checked) rowIds.forEach((id) => next.add(id));
              else rowIds.forEach((id) => next.delete(id));
              return next;
            });
          };
          const toggleSelectOneRow = (id: string, checked: boolean) => {
            setSelectedRowIds((prev) => {
              const next = new Set(prev);
              if (checked) next.add(id);
              else next.delete(id);
              return next;
            });
          };

          return (
          <>
            {/* Desktop & Tablet Bank Statement Table (100% width, No horizontal scroll, Perfect alignment) */}
            <div className="hidden md:block rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
              <table className="w-full table-fixed text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] lg:text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                    <th className="py-2.5 px-1 text-center w-[4%]">
                      <div className="inline-flex items-center justify-center gap-2">
                        <input
                          type="checkbox"
                          checked={allRowsSelected}
                          onChange={(e) => toggleSelectAllRows(e.target.checked)}
                          title={isGu ? 'બધું પસંદ કરો' : 'Select All'}
                          className="w-3.5 h-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                        />
                        <span>{isGu ? 'ક્રમ' : '#'}</span>
                      </div>
                    </th>
                    {/* 2. Date & Time (Bill / Payment Date) */}
                    <th className="py-2.5 pl-1.5 pr-1 text-left w-[7.5%]">
                      <div>{isGu ? 'તારીખ / સમય' : 'Date & Time'}</div>
                    </th>

                    {/* 3. Bill Type */}
                    <th className="py-2.5 px-1 text-center w-[5%]">{isGu ? 'પ્રકાર' : 'Bill Type'}</th>

                    {/* 4. Bill / Ref No. + Inline Note */}
                    <th className="py-2.5 px-1.5 text-left w-[11.5%]">{isGu ? 'બિલ / રેફ. નં.' : 'Bill / Ref No.'}</th>

                    {/* 5. Items / Type */}
                    <th className="py-2.5 px-1 text-center w-[5.5%]">{isGu ? 'આઇટમ' : 'Items'}</th>

                    {/* 6. Debit (+) */}
                    <th className="py-2.5 px-1 text-right w-[6%]">
                      <div>{isGu ? 'બિલ રકમ' : 'Bill Amt'}</div>
                    </th>

                    {/* 7. Prev Due / Adv */}
                    <th className="py-2.5 px-1 text-right w-[6%]">
                      <div>{isGu ? 'અગાઉનું' : 'Prev Due/Adv'}</div>
                    </th>

                    {/* 8. Final Payable */}
                    <th className="py-2.5 px-1 text-right w-[6%]">
                      <div>{isGu ? 'કુલ ચૂકવવાના પૈસા' : 'Payable'}</div>
                    </th>

                    {/* 9. Credit (-) */}
                    <th className="py-2.5 px-1 text-right w-[6%]">
                      <div>{isGu ? 'ચૂકવેલ' : 'Paid'}</div>
                    </th>

                    {/* 10. Net Balance */}
                    <th className="py-2.5 px-1 text-center w-[7%]">{isGu ? 'ચોખ્ખી બાકી' : 'Net Balance'}</th>

                    {/* 11. Payment (Status + Paid At) */}
                    <th className="py-2.5 px-1 text-center w-[7.5%]">{isGu ? 'પેમેન્ટ' : 'Payment'}</th>

                    {/* 12. Bill Img */}
                    <th className="py-2.5 px-1 text-center w-[6.5%]">{isGu ? 'બિલ ફોટો' : 'Bill Img'}</th>

                    {/* 13. Status (Active / Inactive) */}
                    <th className="py-2.5 px-1 text-center w-[5.5%]">{isGu ? 'સ્થિતિ' : 'Status'}</th>

                    {/* 14. Actions Column */}
                    <th className="py-2.5 pl-1 pr-2 text-center w-[16%]">
                      <div>{isGu ? 'કામગીરી' : 'Actions'}</div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80">
                  {(() => {
                    let lastDateKey: string | null = null;
                    let isGreyGroup = false;
                    return rows.map((row, rowIdx) => {
                      const dObj = new Date(row.date);
                      const dKey = Number.isNaN(dObj.getTime())
                        ? ''
                        : dObj.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
                      const isNewDate = lastDateKey !== null && dKey !== lastDateKey;
                      if (lastDateKey === null || dKey !== lastDateKey) {
                        if (lastDateKey !== null) isGreyGroup = !isGreyGroup;
                        lastDateKey = dKey;
                      }

                      const isBill = row.type === 'BILL';
                      const isInactiveRow =
                        (isBill && row.isBillActive === false) ||
                        (!isBill && row.isPaymentActive === false);
                      const rowBgClass = isInactiveRow
                        ? 'opacity-60 bg-slate-100'
                        : isGreyGroup
                          ? 'bg-slate-200/65 hover:bg-slate-200/85'
                          : 'bg-white hover:bg-slate-50/80';
                      const dateSepClass = isNewDate ? 'border-t-2 border-t-slate-300' : '';

                      return (
                        <tr
                          key={row.id}
                          className={`transition-colors group ${rowBgClass} ${dateSepClass}`}
                        >
                          <td className="py-2.5 px-1 text-center">
                            <div className="inline-flex items-center justify-center gap-2">
                              <input
                                type="checkbox"
                                checked={selectedRowIds.has(row.id)}
                                onChange={(e) => toggleSelectOneRow(row.id, e.target.checked)}
                                className="w-3.5 h-3.5 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                              />
                              <span className="font-mono font-bold text-[10px] text-slate-600">
                                {srNoById.get(row.id) ?? 0}
                              </span>
                            </div>
                          </td>
                          {/* 2. Date & Time (Bill / Payment Date) */}
                          <td className="py-2.5 pl-1.5 pr-1 text-left text-slate-700">
                            <div className="flex flex-col">
                              <span className="text-slate-900 font-bold font-mono text-[11px] lg:text-xs whitespace-nowrap">
                                {formatLedgerDate(row.date)}
                              </span>
                              <span className="text-[10px] lg:text-[11px] text-slate-500 font-mono whitespace-nowrap">
                                {formatLedgerTime(row.date, isGu)}
                              </span>
                            </div>
                          </td>

                          {/* 3. Bill Type Column */}
                          <td className="py-2.5 px-1 text-center">
                            {isBill ? (
                              <span className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider ${row.billObj?.isInvoice ? 'bg-violet-700 text-white' : 'bg-red-600 text-white'}`}>
                                {row.billObj?.isInvoice ? 'INVOICE' : 'BILL'}
                              </span>
                            ) : (
                              <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-emerald-700 text-white">
                                PAY
                              </span>
                            )}
                          </td>

                          {/* 4. Bill / Ref No. + Optional Inline Note */}
                          <td className="py-2.5 px-1.5 text-left">
                            <div className="min-w-0">
                              <span
                                onClick={() => setSelectedDetailRow(row)}
                                title={row.refNumber}
                                className="font-semibold text-slate-900 font-mono text-[10.5px] break-all leading-tight hover:text-blue-600 cursor-pointer block"
                              >
                                {row.refNumber}
                              </span>
                              {row.notes && (
                                <span
                                  title={row.notes}
                                  className="text-[10px] font-medium text-slate-500 break-words leading-tight block mt-0.5"
                                >
                                  {row.notes}
                                </span>
                              )}
                            </div>
                          </td>

                          {/* 5. Items */}
                          <td className="py-2.5 px-1 text-center">
                            {isBill ? (() => {
                              const items = row.billObj?.items || [];
                              if (items.length === 0) {
                                return (
                                  <span className="text-[10.5px] font-semibold text-slate-400">
                                    N/A
                                  </span>
                                );
                              }
                              const prevCount = items.filter((i: any) => Boolean(i.sourceChallanId || i.isPreviousPurchase)).length;
                              const currCount = items.length - prevCount;
                              return prevCount > 0 ? (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700 whitespace-nowrap">
                                  <span>{currCount}+</span>
                                  <span className="px-1 rounded bg-amber-100 text-amber-800">{prevCount}</span>
                                  <span className="text-slate-400">({items.length})</span>
                                </span>
                              ) : (
                                <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700 whitespace-nowrap">
                                  {items.length} {isGu ? 'આઇટમ' : 'items'}
                                </span>
                              );
                            })() : (
                              <span className="text-[10.5px] font-semibold text-slate-400">
                                N/A
                              </span>
                            )}
                          </td>

                          {/* 6. Debit Amount (In BLUE) */}
                          <td className="py-2.5 px-1 text-right font-mono">
                            {row.debit > 0 ? (
                              <span
                                className={`font-black text-[11px] lg:text-xs whitespace-nowrap ${isInactiveRow ? 'line-through text-slate-400' : 'text-blue-600'
                                  }`}
                              >
                                ₹{row.debit.toLocaleString('en-IN')}
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>

                          {/* 6b. Previous Due / Advance */}
                          <td className="py-2.5 px-1 text-right font-mono">
                            {row.prevBalance > 0 ? (
                              <span className="font-bold text-[10.5px] text-red-600 whitespace-nowrap">
                                +₹{row.prevBalance.toLocaleString('en-IN')}
                              </span>
                            ) : row.prevBalance < 0 ? (
                              <span className="font-bold text-[10.5px] text-emerald-700 whitespace-nowrap">
                                -₹{Math.abs(row.prevBalance).toLocaleString('en-IN')} Cr
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[10.5px]">N/A</span>
                            )}
                          </td>

                          {/* 6c. Final Payable */}
                          <td className="py-2.5 px-1 text-right font-mono">
                            <span className={`font-black text-[11px] lg:text-xs whitespace-nowrap ${row.finalPayable > 0 ? 'text-red-600' : row.finalPayable < 0 ? 'text-emerald-700' : 'text-slate-400'}`}>
                              {row.finalPayable < 0
                                ? `-₹${Math.abs(row.finalPayable).toLocaleString('en-IN')} Cr`
                                : `₹${row.finalPayable.toLocaleString('en-IN')}`}
                            </span>
                          </td>

                          {/* 7. Credit Amount (Written in GREEN on bill settlement or payment) */}
                          <td className="py-2.5 px-1 text-right font-mono">
                            {row.credit > 0 ? (
                              <span
                                className={`font-bold text-[11px] lg:text-xs whitespace-nowrap ${isInactiveRow ? 'line-through text-slate-400' : 'text-emerald-700'
                                  }`}
                              >
                                ₹{row.credit.toLocaleString('en-IN')}
                              </span>
                            ) : isBill ? (
                              <span className="text-[10px] font-semibold text-slate-400 whitespace-nowrap">
                                {isGu ? 'ચૂકવેલ નથી' : 'Not Paid'}
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>

                          {/* 10. Net Balance */}
                          <td className="py-2.5 px-1 text-center font-mono font-bold">
                            {(() => {
                              const isLatest = rowIdx === 0 && !isInactiveRow;
                              return row.runningBalance > 0 ? (
                                <span
                                  className={`inline-block text-red-700 px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap ${isLatest
                                    ? 'bg-red-100 border-2 border-red-400 font-black shadow-2xs ring-2 ring-red-200/80'
                                    : 'bg-red-50 border border-red-200'
                                    }`}
                                >
                                  ₹{row.runningBalance.toLocaleString('en-IN')} {isGu ? 'બાકી' : 'Due'}
                                </span>
                              ) : row.runningBalance < 0 ? (
                                <span
                                  className={`inline-block text-emerald-800 px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap ${isLatest
                                    ? 'bg-emerald-100 border-2 border-emerald-400 font-black shadow-2xs ring-2 ring-emerald-200/80'
                                    : 'bg-emerald-50 border border-emerald-200'
                                    }`}
                                >
                                  ₹{Math.abs(row.runningBalance).toLocaleString('en-IN')} Cr
                                </span>
                              ) : (
                                <span
                                  className={`inline-block px-1.5 py-0.5 rounded text-[10px] whitespace-nowrap ${isLatest
                                    ? 'text-emerald-800 bg-emerald-100 border-2 border-emerald-400 font-black shadow-2xs ring-2 ring-emerald-200/80'
                                    : 'text-slate-700 bg-slate-100 border border-slate-200'
                                    }`}
                                >
                                  {isGu ? '✓ ક્લિયર' : '✓ Clear'}
                                </span>
                              );
                            })()}
                          </td>

                          {/* 11. Payment (Status + Paid At) */}
                          <td className="py-2.5 px-1 text-center">
                            {isBill ? (
                              <div className="flex flex-col items-center gap-0.5">
                                {row.billStatus === 'OVERPAID' && row.runningBalance <= 0 ? (
                                  <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[9.5px] font-black uppercase bg-emerald-100 text-emerald-900 border border-emerald-300 whitespace-nowrap">
                                    SETTLED (+₹{(row.credit - row.debit).toLocaleString('en-IN')} Cr)
                                  </span>
                                ) : row.billStatus === 'PAID' && row.runningBalance <= 0 ? (
                                  <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[9.5px] font-black uppercase bg-emerald-50 text-emerald-800 border border-emerald-200 whitespace-nowrap">
                                    {isGu ? '✓ સંપૂર્ણ ચૂકવેલ છે' : '✓ FULLY PAID'}
                                  </span>
                                ) : row.billStatus === 'PARTIAL' ? (
                                  <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[9.5px] font-black uppercase bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                                    PARTIAL
                                  </span>
                                ) : (
                                  <span className="text-slate-300 text-xs">—</span>
                                )}
                                {row.settledAtDate && (row.runningBalance <= 0 || row.credit > 0) && (
                                  <span className={`block text-[8.5px] font-bold leading-tight whitespace-nowrap ${row.billStatus === 'PARTIAL' ? 'text-amber-700' : 'text-emerald-700'}`}>
                                    {formatLedgerDate(row.settledAtDate)}, {formatLedgerTime(row.settledAtDate, isGu)}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[9.5px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-300 whitespace-nowrap">
                                {isGu ? 'મળેલ' : 'RECEIVED'}
                              </span>
                            )}
                          </td>

                          {/* 12. Bill / PDF Column */}
                          <td className="py-2.5 px-1 text-center">
                            {isBill && row.billObj ? (
                              <div className="inline-flex items-center gap-1 justify-center flex-wrap">
                                {(row.billObj.items?.length || 0) > 0 && (
                                  <div className="inline-flex items-center rounded-lg border border-red-200 bg-red-50 shadow-2xs divide-x divide-red-200">
                                    <button
                                      type="button"
                                      onClick={() => handleDownloadPdfForRow(row)}
                                      title={`Download Bill (${(row.billObj.items?.length || 0) > 15 ? 'Double Column' : 'Single Column'})`}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-red-700 hover:bg-red-600 hover:text-white transition-all active:scale-95 text-[11px] font-bold cursor-pointer rounded-l-lg"
                                    >
                                      <Download className="w-3.5 h-3.5 shrink-0" />
                                      <span>{isGu ? 'બિલ' : 'Bill'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDownloadModalRow(row)}
                                      title="Choose Layout / Language (4 Options)"
                                      className="px-1.5 py-1 text-red-700 hover:bg-red-600 hover:text-white transition-all active:scale-95 cursor-pointer rounded-r-lg"
                                    >
                                      <span className="text-[10px] leading-none">▾</span>
                                    </button>
                                  </div>
                                )}
                                {row.billObj.attachmentUrl ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewAttachment({
                                        url: row.billObj!.attachmentUrl!,
                                        billNumber: row.billObj!.billNumber,
                                      })
                                    }
                                    title={isGu ? 'બિલ જુઓ / ડાઉનલોડ કરો' : 'View / Download Bill'}
                                    className="px-2 py-1 inline-flex items-center gap-1 rounded-lg border border-purple-700 bg-purple-600 text-white hover:bg-purple-700 shadow-xs text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    <ImageIcon className="w-3 h-3" />
                                    <span>{(row.billObj.items?.length || 0) > 0 ? 'Img' : (isGu ? 'બિલ જુઓ' : 'View Bill')}</span>
                                  </button>
                                ) : (row.billObj.items?.length || 0) === 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => handleEditBill(row.billObj!)}
                                    title="Add Bill Photo"
                                    className="px-2 py-1 inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-[10.5px] font-bold transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    <ImageIcon className="w-3 h-3" />
                                    <span>{isGu ? '+ ફોટો' : '+ Img'}</span>
                                  </button>
                                ) : null}
                              </div>
                            ) : (
                              <span className="text-slate-300 font-mono text-xs block text-center">—</span>
                            )}
                          </td>

                          {/* 13. Status (Active / Inactive) */}
                          <td className="py-2.5 px-1 text-center">
                            {isBill ? (
                              <span
                                className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase border ${(row as any).isBillActive === false
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}
                              >
                                {(row as any).isBillActive === false ? 'INACTIVE' : 'ACTIVE'}
                              </span>
                            ) : (
                              <span
                                className={`inline-flex items-center justify-center px-1.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase border ${row.isPaymentActive === false
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}
                              >
                                {row.isPaymentActive === false ? 'INACTIVE' : 'ACTIVE'}
                              </span>
                            )}
                          </td>

                          {/* 14. Actions Column */}
                          <td className="py-2.5 pl-1 pr-2 text-center">
                            <div className="inline-flex items-center justify-center gap-1.5 flex-nowrap">
                              <div className="w-[62px] flex items-center justify-center shrink-0">
                                {isBill && (row.billStatus === 'PENDING' || row.billStatus === 'PARTIAL') && (row.remainingDue || 0) > 0 ? (
                                  <DirectTickButton
                                    billId={row.billId!}
                                    billNumber={row.refNumber}
                                    customerId={customerId}
                                    actualAmount={row.remainingDue}
                                    remainingDue={row.remainingDue}
                                    totalPayable={row.runningBalance > 0 ? row.runningBalance : row.remainingDue}
                                    customerName={customerName}
                                    isCompact={true}
                                  />
                                ) : (
                                  <span className="text-slate-300 text-[11px] select-none">—</span>
                                )}
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isBill) {
                                      const b = bills.find((item) => item.id === row.billId);
                                      if (b) handleEditBill(b);
                                    } else {
                                      const p = payments.find((item) => item.id === row.paymentId);
                                      if (p) setEditingPayment(p);
                                    }
                                  }}
                                  title={isBill ? 'Edit Bill' : 'Edit Payment'}
                                  className="h-6.5 w-6.5 flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:text-blue-600 hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
                                >
                                  <Edit2 className="h-3 w-3" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setSelectedDetailRow(row)}
                                  title={isGu ? 'વિગત જુઓ' : 'View Details'}
                                  className="h-6.5 w-6.5 flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 transition-colors cursor-pointer shrink-0"
                                >
                                  <Eye className="h-3 w-3" />
                                </button>

                                {isBill && row.billId && (() => {
                                  const isInactive = (row as any).isBillActive === false;
                                  const isToggling = togglingKey === `bill:${row.billId}`;
                                  const showGreen = isToggling ? !isInactive : isInactive;
                                  return (
                                    <button
                                      type="button"
                                      disabled={isToggling}
                                      onClick={() => void handleToggleBillActive(row.billId!, isInactive)}
                                      title={isInactive ? 'Restore Bill (Active)' : 'Deactivate Bill'}
                                      className={`h-6.5 w-6.5 flex items-center justify-center rounded-lg border transition-all duration-200 active:scale-95 cursor-pointer shrink-0 disabled:cursor-wait ${showGreen
                                        ? 'border-emerald-300 bg-emerald-100 text-emerald-700 hover:bg-emerald-100'
                                        : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                        }`}
                                    >
                                      {isToggling ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : isInactive ? (
                                        <RotateCcw className="h-3 w-3" />
                                      ) : (
                                        <Ban className="h-3 w-3" />
                                      )}
                                    </button>
                                  );
                                })()}
                                {!isBill && row.paymentId && (() => {
                                  const isInactive = row.isPaymentActive === false;
                                  const isToggling = togglingKey === `pay:${row.paymentId}`;
                                  const showGreen = isToggling ? !isInactive : isInactive;
                                  return (
                                    <button
                                      type="button"
                                      disabled={isToggling}
                                      onClick={() => void handleTogglePaymentActive(row.paymentId!, isInactive)}
                                      title={isInactive ? 'Restore Payment (Active)' : 'Deactivate Payment'}
                                      className={`h-6.5 w-6.5 flex items-center justify-center rounded-lg border transition-all duration-200 active:scale-95 cursor-pointer shrink-0 disabled:cursor-wait ${showGreen
                                        ? 'border-emerald-300 bg-emerald-100 text-emerald-700 hover:bg-emerald-100'
                                        : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                        }`}
                                    >
                                      {isToggling ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : isInactive ? (
                                        <RotateCcw className="h-3 w-3" />
                                      ) : (
                                        <Ban className="h-3 w-3" />
                                      )}
                                    </button>
                                  );
                                })()}
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isBill && row.billId) {
                                      handleDeleteBill(row.billId, row.refNumber);
                                    } else if (!isBill && row.paymentId) {
                                      handleDeletePayment(row.paymentId);
                                    }
                                  }}
                                  title={isGu ? 'કાયમ માટે ડિલીટ કરો' : 'Delete Permanently'}
                                  className="h-6.5 w-6.5 flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 transition-colors cursor-pointer shrink-0"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      );
                    });
                  })()}
                </tbody>
                {showMatrixFooter && (
                  <tfoot className="bg-slate-50 border-t-2 border-slate-300 font-bold text-xs text-slate-900">
                    <tr>
                      <td colSpan={5} className="py-3 px-3 text-right uppercase tracking-wider text-[11px] font-extrabold text-slate-600">
                        Total Debt & Paid Matrix:
                      </td>
                      <td className="py-3 px-1 text-right font-mono font-black text-blue-600 text-xs whitespace-nowrap">
                        ₹{totalDebit.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-1 text-right font-mono text-slate-400 text-xs">—</td>
                      <td className="py-3 px-1 text-right font-mono text-slate-400 text-xs">—</td>
                      <td className="py-3 px-1 text-right font-mono font-black text-emerald-700 text-xs whitespace-nowrap">
                        ₹{totalCredit.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 px-1 text-center font-mono font-black whitespace-nowrap">
                        {netStatementBalance > 0 ? (
                          <span className="inline-block text-red-700 bg-red-100 px-2 py-0.5 rounded text-[10px] lg:text-[11px]">
                            ₹{netStatementBalance.toLocaleString('en-IN')} Due
                          </span>
                        ) : netStatementBalance < 0 ? (
                          <span className="inline-block text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded text-[10px] lg:text-[11px]">
                            ₹{Math.abs(netStatementBalance).toLocaleString('en-IN')} Cr
                          </span>
                        ) : (
                          <span className="inline-block text-slate-700 bg-slate-200 px-2 py-0.5 rounded text-[10px] lg:text-[11px]">
                            {isGu ? '✓ ક્લિયર' : '✓ Clear'}
                          </span>
                        )}
                      </td>
                      <td colSpan={4} className="py-3 px-1 text-center text-slate-400 text-xs font-bold">
                        -
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Mobile View: High-End Full-Text Transaction Cards (Zero '...' Truncation) */}
            <div className="block md:hidden space-y-3">
              {rows.length > 0 && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-2xs">
                  <label className="inline-flex items-center gap-2 text-xs font-extrabold text-slate-700 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={allRowsSelected}
                      onChange={(e) => toggleSelectAllRows(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer"
                    />
                    <span>{isGu ? 'બધું પસંદ કરો' : 'Select All'} ({rows.length})</span>
                  </label>
                  {selectedRowIds.size > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowBulkDeleteConfirm(true)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-extrabold cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{isGu ? 'ડિલીટ' : 'Delete'} ({selectedRowIds.size})</span>
                    </button>
                  )}
                </div>
              )}
              {Array.from(
                rows.reduce((groups, row) => {
                  const dateParts = new Intl.DateTimeFormat('en-CA', {
                    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
                  }).formatToParts(row.date);
                  const dateKey = `${dateParts.find((part) => part.type === 'year')?.value}-${dateParts.find((part) => part.type === 'month')?.value}-${dateParts.find((part) => part.type === 'day')?.value}`;
                  const dateRows = groups.get(dateKey) || [];
                  dateRows.push(row);
                  groups.set(dateKey, dateRows);
                  return groups;
                }, new Map<string, StatementRow[]>()).entries()
              ).map(([dateKey, dateRows]) => {
                const groupDate = new Date(dateRows[0].date);
                const dayNumber = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit' }).format(groupDate);
                const displayDate = new Intl.DateTimeFormat(isGu ? 'gu-IN' : 'en-IN', {
                  timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric',
                }).format(groupDate);
                const weekday = new Intl.DateTimeFormat(isGu ? 'gu-IN' : 'en-IN', {
                  timeZone: 'Asia/Kolkata', weekday: 'long',
                }).format(groupDate);
                return (
                  <section key={dateKey} className="overflow-hidden rounded-2xl border-2 border-blue-400 bg-white shadow-sm">
                    <div className="flex items-center justify-between gap-2 border-b border-blue-200 bg-blue-50/70 px-2.5 py-1.5 text-slate-800">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-300 bg-white text-sm font-black text-blue-700 shadow-2xs">{dayNumber}</span>
                        <div className="flex min-w-0 items-baseline gap-1.5">
                          <span className="font-mono text-xs font-black tabular-nums text-slate-900">{displayDate}</span>
                          <span className="truncate text-[10.5px] font-semibold text-slate-600">· {weekday}</span>
                        </div>
                      </div>
                      <span className="rounded-md border border-blue-300 bg-white px-2 py-0.5 text-[10px] font-extrabold text-blue-700">{dateRows.length} {dateRows.length === 1 ? 'entry' : 'entries'}</span>
                    </div>
                    <div className="space-y-1.5 p-1.5 bg-blue-50/30">
                      {dateRows.map((row) => {
                        const isBill = row.type === 'BILL';

                        return (
                          <div
                            key={row.id}
                            className={`rounded-xl p-2 shadow-2xs space-y-1.5 transition-all ${!isBill
                              ? 'border-2 border-emerald-400 bg-emerald-50/75'
                              : row.billObj?.isInvoice
                                ? 'border-2 border-purple-400 bg-purple-50/25'
                                : 'border-2 border-red-400 bg-white'
                              }`}
                          >
                            {/* Card Row 1: Checkbox + Sr. No. + Bill Date & Time + Status Pill */}
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                <input
                                  type="checkbox"
                                  checked={selectedRowIds.has(row.id)}
                                  onChange={(e) => toggleSelectOneRow(row.id, e.target.checked)}
                                  className="w-4 h-4 rounded border-slate-300 text-rose-600 focus:ring-rose-500 cursor-pointer shrink-0"
                                />
                                <span
                                  className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-black shrink-0 ${
                                    !isBill
                                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                      : row.billObj?.isInvoice
                                        ? 'bg-purple-50 text-purple-700 border-purple-200'
                                        : 'bg-red-50 text-red-700 border-red-200'
                                  }`}
                                >
                                  #{srNoById.get(row.id) ?? 0}
                                </span>
                                <span className="font-bold text-slate-800 font-mono text-[10.5px] leading-tight truncate">
                                  {formatLedgerDate(row.date)} • {formatLedgerTime(row.date, isGu)}
                                </span>
                              </div>
                              {isBill && (row.billObj?.items?.length || 0) > 0 && (() => {
                                const items = row.billObj!.items!;
                                const prevCount = items.filter((i: any) => Boolean(i.sourceChallanId || i.isPreviousPurchase)).length;
                                const currCount = items.length - prevCount;
                                return prevCount > 0 ? (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700 shrink-0 whitespace-nowrap">
                                    <span>{currCount}+</span>
                                    <span className="px-1 rounded bg-amber-100 text-amber-800">{prevCount}</span>
                                    <span className="text-slate-400">({items.length})</span>
                                  </span>
                                ) : (
                                  <span className="inline-block px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-bold text-slate-700 shrink-0 whitespace-nowrap">
                                    {items.length} {isGu ? 'આઇટમ્સ' : 'items'}
                                  </span>
                                );
                              })()}
                            </div>

                            {/* Card Row 2: Type Tag + Full Bill / Invoice / Payment Name */}
                            <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 min-w-0">
                              <span className={`px-2 py-0.5 rounded text-[9.5px] font-black uppercase tracking-wider shrink-0 ${isBill
                                ? row.billObj?.isInvoice ? 'bg-violet-600 text-white' : 'bg-red-600 text-white'
                                : 'bg-emerald-700 text-white'
                                }`}>
                                {isBill ? row.billObj?.isInvoice ? 'INVOICE' : 'BILL' : 'PAY'}
                              </span>
                              <span
                                onClick={() => setSelectedDetailRow(row)}
                                className="font-mono font-extrabold text-slate-900 text-[11px] break-all leading-tight cursor-pointer hover:text-blue-600 min-w-0"
                              >
                                {row.refNumber}
                              </span>
                            </div>

                            {/* Note (if present) - Clean user notes only */}
                            {row.notes && (
                              <div className="p-2.5 rounded-xl border border-blue-100 bg-blue-50/50 text-xs text-slate-700">
                                <span className="text-[10px] uppercase tracking-wider block mb-0.5 font-bold text-blue-900">
                                  Note:
                                </span>
                                <p className="font-medium break-words leading-relaxed">
                                  {row.notes}
                                </p>
                              </div>
                            )}

                            {/* Highlighted 2 Separate Summary Boxes: Box 1 (Bill Amt | Prev Due/Adv | Final Payable); Box 2 (Payment | Paid At | Net Balance) */}
                            <div className="space-y-1.5">
                              <div
                                className={`grid grid-cols-3 gap-1 rounded-lg p-1.5 border-2 text-center shadow-2xs ${!isBill
                                  ? 'bg-red-50/30 border-red-300'
                                  : 'bg-red-50/40 border-red-300'
                                  }`}
                              >
                                <div>
                                  <span className="block text-[9px] font-extrabold uppercase text-slate-600 leading-none">
                                    {isGu ? 'બિલ રકમ' : 'Bill Amt'}
                                  </span>
                                  <span className="font-mono text-[12px] font-black text-blue-700 mt-0.5 block">
                                    {isBill ? `₹${row.debit.toLocaleString('en-IN')}` : '—'}
                                  </span>
                                </div>
                                <div className="border-x border-slate-300/80 px-1">
                                  <span className="block text-[9px] font-extrabold uppercase text-slate-600 leading-none">
                                    {isGu ? 'અગાઉનું' : 'Prev Due/Adv'}
                                  </span>
                                  <span
                                    className={`font-mono text-[11.5px] font-black mt-0.5 block ${row.prevBalance > 0
                                      ? 'text-rose-600'
                                      : row.prevBalance < 0
                                        ? 'text-emerald-700'
                                        : 'text-slate-500'
                                      }`}
                                  >
                                    {row.prevBalance > 0
                                      ? `+₹${row.prevBalance.toLocaleString('en-IN')}`
                                      : row.prevBalance < 0
                                        ? `-₹${Math.abs(row.prevBalance).toLocaleString('en-IN')} Adv`
                                        : 'N/A'}
                                  </span>
                                </div>
                                <div>
                                  <span className="block text-[9px] font-extrabold uppercase text-slate-600 leading-none">
                                    {isGu ? 'કુલ ચૂકવવાના પૈસા' : 'Final Payable'}
                                  </span>
                                  <span
                                    className={`font-mono text-[12px] font-black mt-0.5 block ${row.finalPayable > 0
                                      ? 'text-rose-600'
                                      : 'text-emerald-700'
                                      }`}
                                  >
                                    {row.finalPayable < 0
                                      ? `-₹${Math.abs(row.finalPayable).toLocaleString('en-IN')} Cr`
                                      : `₹${row.finalPayable.toLocaleString('en-IN')}`}
                                  </span>
                                </div>
                              </div>

                              <div className="grid grid-cols-3 gap-1 rounded-lg p-1.5 border-2 border-emerald-400 bg-emerald-50/30 text-center shadow-2xs">
                                <div>
                                  <span className="block text-[9px] font-extrabold uppercase text-slate-600 leading-none">
                                    {isGu ? 'ચુકવણી' : 'Payment'}
                                  </span>
                                  {isBill && row.credit <= 0 ? (
                                    <span className="text-[11px] font-bold text-slate-500 mt-1 block">
                                      {isGu ? 'ચૂકવેલ નથી' : 'Not Paid'}
                                    </span>
                                  ) : (
                                    <span className="font-mono text-[12px] font-black text-emerald-700 mt-1 block">
                                      ₹{row.credit.toLocaleString('en-IN')}
                                    </span>
                                  )}
                                </div>
                                <div className="border-x border-slate-200 px-1">
                                  <span className="block text-[9px] font-extrabold uppercase text-slate-600 leading-none">
                                    {isGu ? 'ચુકવણી તારીખ' : 'Paid At'}
                                  </span>
                                  {(isBill ? row.credit > 0 && row.settledAtDate : true) ? (
                                    <span className="font-mono text-[10px] font-bold text-emerald-700 mt-1 block leading-tight">
                                      {formatLedgerDate(isBill ? row.settledAtDate! : row.date)}
                                      <span className="block text-[9px] text-emerald-600">
                                        {formatLedgerTime(isBill ? row.settledAtDate! : row.date, isGu)}
                                      </span>
                                    </span>
                                  ) : (
                                    <span className="font-mono text-xs font-bold text-slate-400 mt-1 block">-</span>
                                  )}
                                </div>
                                <div>
                                  <span className="block text-[9px] font-extrabold uppercase text-slate-600 leading-none">
                                    {isGu ? 'ચોખ્ખી બાકી' : 'Net Balance'}
                                  </span>
                                  <span
                                    className={`font-mono text-[12px] font-black mt-1 block ${row.runningBalance > 0
                                      ? 'text-rose-600'
                                      : 'text-emerald-700'
                                      }`}
                                  >
                                    {row.runningBalance > 0
                                      ? `₹${row.runningBalance.toLocaleString('en-IN')} Due`
                                      : row.runningBalance < 0
                                        ? `₹${Math.abs(row.runningBalance).toLocaleString('en-IN')} Cr`
                                        : (isGu ? '✓ સંપૂર્ણ ચૂકવેલ છે' : '✓ Fully Paid')}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Card Footer: Action Buttons */}
                            <div className="flex items-center justify-center gap-1 flex-wrap pt-0.5">

                              {/* Action Buttons */}
                              <div className="flex items-center gap-1 flex-wrap justify-center">
                                {isBill && (row.billStatus === 'PENDING' || row.billStatus === 'PARTIAL') && (row.remainingDue || 0) > 0 ? (
                                  <DirectTickButton
                                    billId={row.billId!}
                                    billNumber={row.refNumber}
                                    customerId={customerId}
                                    actualAmount={row.remainingDue}
                                    remainingDue={row.remainingDue}
                                    totalPayable={row.runningBalance > 0 ? row.runningBalance : row.remainingDue}
                                    customerName={customerName}
                                    isCompact={true}
                                  />
                                ) : null}

                                {isBill && row.billObj && (row.billObj.items?.length || 0) > 0 && (
                                  <div className="inline-flex items-center rounded-lg border border-blue-200 bg-blue-50 shadow-2xs divide-x divide-blue-200 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => handleDownloadPdfForRow(row)}
                                      title={`Download Invoice PDF (${(row.billObj.items?.length || 0) > 15 ? 'Double Column' : 'Single Column'})`}
                                      className="inline-flex items-center gap-0.5 px-1.5 py-1 text-blue-700 hover:bg-blue-600 hover:text-white transition-all active:scale-95 text-[10.5px] font-bold cursor-pointer rounded-l-lg"
                                    >
                                      <Download className="h-3 w-3" />
                                      <span>PDF</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDownloadModalRow(row)}
                                      title="Choose Layout / Language (4 Options)"
                                      className="px-1 py-1 text-blue-700 hover:bg-blue-600 hover:text-white transition-all active:scale-95 cursor-pointer rounded-r-lg"
                                    >
                                      <span className="text-[10px] leading-none">▾</span>
                                    </button>
                                  </div>
                                )}

                                {isBill && row.billObj?.attachmentUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewAttachment({
                                        url: row.billObj!.attachmentUrl!,
                                        billNumber: row.billObj!.billNumber,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-purple-700 bg-purple-600 text-white hover:bg-purple-700 shadow-xs text-xs font-bold transition-colors cursor-pointer shrink-0"
                                    title="View / Download Bill"
                                  >
                                    <ImageIcon className="h-3.5 w-3.5" />
                                    <span>View Bill</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isBill) {
                                      const b = bills.find((item) => item.id === row.billId);
                                      if (b) handleEditBill(b);
                                    } else {
                                      const p = payments.find((item) => item.id === row.paymentId);
                                      if (p) setEditingPayment(p);
                                    }
                                  }}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-lg border border-slate-200 bg-white text-[10.5px] font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
                                >
                                  <Edit2 className="h-3 w-3 text-slate-500" />
                                  <span>{isGu ? 'સુધારો' : 'Edit'}</span>
                                </button>

                                {isBill && row.billId && (() => {
                                  const isInactive = (row as any).isBillActive === false;
                                  const isToggling = togglingKey === `bill:${row.billId}`;
                                  const showGreen = isToggling ? !isInactive : isInactive;
                                  return (
                                    <button
                                      type="button"
                                      disabled={isToggling}
                                      onClick={() => void handleToggleBillActive(row.billId!, isInactive)}
                                      className={`inline-flex items-center gap-0.5 px-1.5 py-1 rounded-lg border text-[10.5px] font-bold transition-all duration-200 active:scale-95 shadow-2xs cursor-pointer disabled:cursor-wait ${showGreen
                                        ? 'border-emerald-300 bg-emerald-100 text-emerald-700'
                                        : 'border-rose-200 bg-rose-50 text-rose-700'
                                        }`}
                                    >
                                      {isToggling && <Loader2 className="h-3 w-3 animate-spin" />}
                                      <span>
                                        {isToggling
                                          ? isInactive
                                            ? (isGu ? 'સક્રિય...' : 'Restoring...')
                                            : (isGu ? 'નિષ્ક્રિય...' : 'Deactivating...')
                                          : isInactive
                                            ? (isGu ? 'સક્રિય કરો' : 'Restore')
                                            : (isGu ? 'નિષ્ક્રિય' : 'Deactive')}
                                      </span>
                                    </button>
                                  );
                                })()}

                                {!isBill && row.paymentId && (() => {
                                  const isInactive = row.isPaymentActive === false;
                                  const isToggling = togglingKey === `pay:${row.paymentId}`;
                                  const showGreen = isToggling ? !isInactive : isInactive;
                                  return (
                                    <button
                                      type="button"
                                      disabled={isToggling}
                                      onClick={() => void handleTogglePaymentActive(row.paymentId!, isInactive)}
                                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition-all duration-200 active:scale-95 shadow-2xs cursor-pointer disabled:cursor-wait ${showGreen
                                        ? 'border-emerald-300 bg-emerald-100 text-emerald-700'
                                        : 'border-rose-200 bg-rose-50 text-rose-700'
                                        }`}
                                    >
                                      {isToggling && <Loader2 className="h-3 w-3 animate-spin" />}
                                      <span>
                                        {isToggling
                                          ? isInactive
                                            ? (isGu ? 'સક્રિય...' : 'Restoring...')
                                            : (isGu ? 'નિષ્ક્રિય...' : 'Deactivating...')
                                          : isInactive
                                            ? (isGu ? 'સક્રિય કરો' : 'Restore')
                                            : (isGu ? 'નિષ્ક્રિય' : 'Deactive')}
                                      </span>
                                    </button>
                                  );
                                })()}

                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isBill && row.billId) {
                                      handleDeleteBill(row.billId, row.refNumber);
                                    } else if (!isBill && row.paymentId) {
                                      handleDeletePayment(row.paymentId);
                                    }
                                  }}
                                  title={isGu ? 'કાયમ માટે ડિલીટ કરો' : 'Delete Permanently'}
                                  className="p-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 transition-colors shadow-2xs cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setSelectedDetailRow(row)}
                                  className="p-1 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-blue-600 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
                                  title="View Full Details"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}

              {/* Mobile Statement Matrix Footer */}
              {/* <div className="p-3.5 rounded-2xl bg-slate-50 border-2 border-slate-300 shadow-sm space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <span className="text-xs font-black text-slate-800 uppercase tracking-wider">
                    Total Debt & Paid Matrix:
                  </span>
                  <span className={`inline-block font-mono font-black px-2.5 py-0.5 rounded-lg text-xs ${
                    netStatementBalance > 0
                      ? 'bg-red-100 text-red-800 border border-red-200'
                      : netStatementBalance < 0
                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                      : 'bg-slate-200 text-slate-800 border border-slate-300'
                  }`}>
                    Net: ₹{Math.abs(netStatementBalance).toLocaleString('en-IN')} {netStatementBalance > 0 ? 'Due' : netStatementBalance < 0 ? 'Cr' : 'Settled'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2 rounded-xl bg-white border border-slate-200">
                    <span className="text-[10px] uppercase font-bold text-slate-500 block">Total Debt (+)</span>
                    <span className="text-sm font-black font-mono text-red-600 block mt-0.5">
                      ₹{totalDebit.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-white border border-slate-200">
                    <span className="text-[10px] uppercase font-bold text-slate-500 block">Total Paid (−)</span>
                    <span className="text-sm font-black font-mono text-emerald-700 block mt-0.5">
                      ₹{totalCredit.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
              </div> */}
            </div>
          </>
          );
        };

        return (
          <div className="space-y-5">
            {activeStatementRows.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
                <BookOpen className="h-9 w-9 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">No active statement entries for this filter</p>
                <p className="text-xs text-slate-500 mt-1">Try selecting &quot;All Time&quot; or adjusting your search query.</p>
              </div>
            ) : (
              renderStatementTableAndCards(activeStatementRows, true)
            )}

            {/* SEPARATE INACTIVE / DEACTIVATED BILLS & PAYMENTS SECTION */}
            {inactiveStatementRows.length > 0 && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50/30 p-3 sm:p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="h-7 w-7 rounded-xl bg-rose-100 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
                      <Ban className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <h3 className="text-xs sm:text-sm font-extrabold text-rose-900">
                        Inactive / Deactivated Bills &amp; Payments ({inactiveStatementRows.length})
                      </h3>
                      <p className="text-[11px] text-rose-700/80">
                        Excluded from customer balance, matrix totals, and customer portal. Click Restore to make active again.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowInactiveSection((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-xs font-bold text-rose-700 cursor-pointer"
                  >
                    <span>{showInactiveSection ? 'Hide' : 'Show'}</span>
                    {showInactiveSection ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {showInactiveSection && renderStatementTableAndCards(inactiveStatementRows, false)}
              </div>
            )}
          </div>
        );
      })()}

      {/* Transaction Detail Modal (Full detailed view for mobile & desktop) */}
      {selectedDetailRow && (
        <TransactionDetailModal
          isOpen={!!selectedDetailRow}
          onClose={() => setSelectedDetailRow(null)}
          row={selectedDetailRow}
          customerName={customerName}
          customer={customer}
          onEditBill={handleEditBill}
          onEditPayment={(p) => setEditingPayment(p)}
          onDeleteBill={handleDeleteBill}
          onDeletePayment={handleDeletePayment}
        />
      )}

      {/* Edit Manual Bill Modal (reuses Add Bill / Invoice modal) */}
      {editingBill && (
        <IncreaseDueModal
          isOpen={!!editingBill}
          onClose={() => setEditingBill(null)}
          customerId={customerId}
          customerName={customerName}
          currentTotalDue={Math.max(0, netStatementBalance)}
          editBill={editingBill}
        />
      )}

      {/* Edit Payment Modal */}
      {editingPayment && (
        <EditPaymentModal
          isOpen={!!editingPayment}
          onClose={() => setEditingPayment(null)}
          payment={editingPayment}
          customerName={customerName}
        />
      )}

      {/* In-App Delete Confirmation Modal */}
      {confirmDeleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto"
          onClick={() => {
            if (!deletingBillId && !deletingPaymentId) setConfirmDeleteTarget(null);
          }}
        >
          <div
            className="w-full max-w-sm max-h-[90dvh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="text-base font-extrabold text-slate-900">
                {confirmDeleteTarget.type === 'bill'
                  ? `Delete Bill "${confirmDeleteTarget.label}"?`
                  : 'Delete Payment Transaction?'}
              </h3>
              <p className="text-xs text-slate-600">
                Associated customer balance will be adjusted automatically. This cannot be undone.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={Boolean(deletingBillId || deletingPaymentId)}
                onClick={() => setConfirmDeleteTarget(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={Boolean(deletingBillId || deletingPaymentId)}
                onClick={executeConfirmedDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-xs cursor-pointer disabled:opacity-50"
              >
                {(deletingBillId || deletingPaymentId) && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reusable Download Invoice PDF Variations Modal */}
      <InvoiceDownloadModal
        isOpen={Boolean(downloadModalRow && downloadModalRow.billObj)}
        onClose={() => setDownloadModalRow(null)}
        invoiceData={
          downloadModalRow && downloadModalRow.billObj
            ? buildInvoicePayload(
              {
                ...downloadModalRow.billObj,
                previousBalance: downloadModalRow.prevBalance,
                finalBalance: downloadModalRow.runningBalance,
              },
              customer || { name: customerName },
              {
                settledAt: downloadModalRow.runningBalance <= 0 ? downloadModalRow.settledAtDate : null,
                notes: downloadModalRow.notes,
              }
            )
            : null
        }
        billNumber={downloadModalRow?.refNumber}
        customerName={customer?.name || customerName}
      />

      {/* Bill Photo Lightbox Modal (Preview + Direct Download) */}
      {showBulkDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-rose-100 text-rose-700 rounded-xl shrink-0">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-base font-bold text-slate-900">
                  {isGu
                    ? `પસંદ કરેલ ${selectedRowIds.size} એન્ટ્રી ડિલીટ કરવી છે?`
                    : `Delete ${selectedRowIds.size} Selected Entries?`}
                </h4>
                <p className="text-xs text-slate-500 mt-1">
                  {isGu
                    ? 'પસંદ કરેલ તમામ બિલ/ચુકવણી કાયમ માટે ડિલીટ થઈ જશે અને ગ્રાહકની બાકી રકમ ફરીથી ગણાશે.'
                    : 'All selected bills/payments will be permanently deleted and customer balances will be recalculated.'}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={() => setShowBulkDeleteConfirm(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {isGu ? 'રદ કરો' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={isBulkDeleting}
                onClick={() => void handleConfirmBulkDelete()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{isBulkDeleting ? (isGu ? 'ડિલીટ થાય છે...' : 'Deleting...') : (isGu ? 'ડિલીટ કરો' : 'Delete')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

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
