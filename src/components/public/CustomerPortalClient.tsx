'use client';

import { useState, useRef, useEffect, useMemo, Fragment } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import {
  KeyRound,
  Phone,
  Lock,
  Loader2,
  ArrowLeft,
  LogOut,
  ReceiptText,
  History,
  Download,
  ChevronDown,
  ChevronUp,
  IndianRupee,
  Wallet,
  CheckCircle2,
  Globe,
  AlertTriangle,
  Link2,
  Image as ImageIcon,
  X,
  Calendar,
} from 'lucide-react';
import DateRangeCalendarModal from '@/components/common/DateRangeCalendarModal';
import { downloadAttachmentImage } from '@/lib/downloadAttachment';
import { generateAutoBillNumber } from '@/lib/utils';
import { getShortWeekday } from '@/lib/dateFormat';
import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import LoginSwitchBorderOverlay from '@/components/LoginSwitchBorderOverlay';
import { getLocalizedShopField } from '@/lib/shopSettings';
import {
  customerPortalLoginAction,
  customerPortalLogoutAction,
  submitCustomerPortalRequestAction,
} from '@/lib/customerPortalActions';
import type { PortalInvalidReason } from '@/lib/customerPortalAuth';
import { downloadInvoiceImage } from '@/lib/invoicePdfGenerator';
import { toast } from 'sonner';

interface PortalBillItem {
  id: string;
  productId?: string | null;
  productName: string;
  productNameGu?: string | null;
  variantName: string | null;
  variantNameGu?: string | null;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  isPreviousPurchase?: boolean;
  sourceDate?: string | null;
}

interface PortalBill {
  id: string;
  isInvoice?: boolean;
  billNumber: string;
  billDateIso: string;
  billDateIST: string;
  subtotal: number;
  previousBalance: number;
  totalAmount: number;
  directSettled?: number;
  paymentReceived: number;
  finalBalance: number;
  settledAtIso: string | null;
  notes: string | null;
  attachmentUrl?: string | null;
  status: string;
  paymentMethod: string;
  items: PortalBillItem[];
}

interface PortalPayment {
  id: string;
  amount: number;
  paymentDateIso: string;
  paymentDateIST: string;
  paymentMethod: string;
  notes: string | null;
}

interface PortalTransaction {
  id: string;
  dateTimeIST: string;
  type: string;
  referenceNumber: string;
  amount: number;
  previousBalance: number;
  newBalance: number;
  paymentMethod: string;
  notes: string;
  billId: string | null;
}

export interface CustomerPortalSessionData {
  customer: {
    id: string;
    name: string;
    nameGu: string | null;
    phone: string;
    address: string | null;
    addressGu: string | null;
    gstNumber: string | null;
  };
  totals: {
    totalBilled: number;
    totalPaid: number;
    totalDue: number;
    totalCredit: number;
    pendingBillsCount: number;
  };
  bills: PortalBill[];
  payments?: PortalPayment[];
  transactions: PortalTransaction[];
}

function formatINR(val: number): string {
  const rounded = Math.round(val * 100) / 100;
  const hasFraction = Math.abs(rounded % 1) > 0.001;
  return `₹${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatPortalDateTimeDay(dateInput: string, isGu = false): string {
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '-';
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
  return `${date}, ${time} • ${day}`;
}

export default function CustomerPortalClient({
  sessionData,
  sessionNotice = null,
  noticeCustomer = null,
  isShareLinkMode = false,
  isLoginHubMode = false,
  onSwitchToOwnerLogin,
}: {
  sessionData: CustomerPortalSessionData | null;
  sessionNotice?: PortalInvalidReason;
  noticeCustomer?: { name: string; nameGu: string | null; phone: string } | null;
  isShareLinkMode?: boolean;
  isLoginHubMode?: boolean;
  onSwitchToOwnerLogin?: () => void;
}) {
  const { lang, toggleLanguage } = useLanguage();
  const shop = useShopSettings();
  const isGu = lang === 'gu';
  const router = useRouter();
  const [showSwitchBorder, setShowSwitchBorder] = useState(false);
  const switchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
    };
  }, []);

  const handleAnimatedSwitchToOwner = () => {
    if (!onSwitchToOwnerLogin || showSwitchBorder) return;
    setShowSwitchBorder(true);
    switchTimerRef.current = setTimeout(() => {
      setShowSwitchBorder(false);
      onSwitchToOwnerLogin();
    }, 450);
  };

  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loginSuccess, setLoginSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [activeTab, setActiveTab] = useState<'bills' | 'transactions'>('bills');
  const [expandedBillIds, setExpandedBillIds] = useState<Record<string, boolean>>({});
  const [downloadingBillId, setDownloadingBillId] = useState<string | null>(null);
  const [previewAttachment, setPreviewAttachment] = useState<{ url: string; billNumber: string } | null>(null);
  const [showCleanLoginForm, setShowCleanLoginForm] = useState(false);
  const [inlinePin, setInlinePin] = useState('');
  const [inlineError, setInlineError] = useState('');
  const [isInlineSubmitting, setIsInlineSubmitting] = useState(false);
  const [isSendingRequest, setIsSendingRequest] = useState(false);
  const [requestFeedback, setRequestFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const isDownloadingRef = useRef(false);
  const matrixRef = useRef<HTMLDivElement | null>(null);
  const [showCompactMatrix, setShowCompactMatrix] = useState(false);
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'yesterday' | 'this_month' | 'this_year' | 'custom'>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [isCalendarModalOpen, setIsCalendarModalOpen] = useState(false);
  const [isFilterMenuOpen, setIsFilterMenuOpen] = useState(false);
  const filterMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isFilterMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (filterMenuRef.current && !filterMenuRef.current.contains(e.target as Node)) {
        setIsFilterMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isFilterMenuOpen]);

  useEffect(() => {
    const el = matrixRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowCompactMatrix(!entry.isIntersecting);
      },
      { threshold: 0.05, rootMargin: '-56px 0px 0px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [sessionData]);

  const handleSendOwnerRequest = async (
    targetPhone: string,
    requestType: 'UPDATE_PIN' | 'GET_LINK' | 'ENABLE_ACCESS'
  ) => {
    if (isSendingRequest) return;
    setRequestFeedback(null);
    setIsSendingRequest(true);
    try {
      const res = await submitCustomerPortalRequestAction(targetPhone, requestType);
      if (!res.success) {
        setRequestFeedback({ type: 'error', text: res.error });
      } else {
        setRequestFeedback({
          type: 'success',
          text: isGu
            ? 'તમારી વિનંતી માલિકને મોકલવામાં આવી છે.'
            : 'Your request has been sent to the shop owner.',
        });
      }
    } catch {
      setRequestFeedback({
        type: 'error',
        text: isGu ? 'વિનંતી મોકલવામાં નિષ્ફળ.' : 'Failed to send request.',
      });
    } finally {
      setIsSendingRequest(false);
    }
  };

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (sessionData && !isShareLinkMode) {
      document.cookie = 'shop_customer_hint=1; path=/; max-age=1209600; samesite=lax';
    } else if (sessionNotice) {
      document.cookie = 'shop_customer_hint=; path=/; max-age=0; samesite=lax';
    }
  }, [sessionData, sessionNotice, isShareLinkMode]);

  const toggleBillItems = (billId: string) => {
    setExpandedBillIds((prev) => ({ ...prev, [billId]: !prev[billId] }));
  };

  const handleDownloadBillImage = async (bill: PortalBill) => {
    if (!sessionData || isDownloadingRef.current || downloadingBillId) return;
    isDownloadingRef.current = true;
    setDownloadingBillId(bill.id);
    try {
      await downloadInvoiceImage({
        billNumber: bill.billNumber,
        shop,
        billDate: bill.billDateIso,
        customerName: sessionData.customer.name,
        customerNameGu: sessionData.customer.nameGu,
        customerPhone: sessionData.customer.phone,
        customerAddress: sessionData.customer.address,
        customerAddressGu: sessionData.customer.addressGu,
        customerGstNumber: sessionData.customer.gstNumber,
        items: bill.items.map((it) => ({
          productId: it.productId ?? null,
          productName: it.productName,
          productNameGu: it.productNameGu ?? null,
          rawProductName: it.productName,
          variantName: it.variantName,
          variantNameGu: it.variantNameGu ?? null,
          rawVariantName: it.variantName,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          totalPrice: it.totalPrice,
          isPreviousPurchase: Boolean(it.isPreviousPurchase),
          sourceDate: it.sourceDate ?? null,
        })),
        subtotal: bill.subtotal,
        previousBalance: bill.previousBalance,
        currentBillAmount: bill.totalAmount,
        paymentReceived: bill.paymentReceived,
        finalBalance: bill.finalBalance,
        paymentMethod: bill.paymentMethod,
        settledAt: bill.settledAtIso,
        notes: bill.notes,
        language: lang === 'gu' ? 'gu' : 'en',
        layoutMode: bill.items.length > 10 ? 'double' : 'single',
      });
      toast.success(
        isGu ? 'બિલ ઇમેજ ડાઉનલોડ થઈ ગઈ' : 'Bill image downloaded'
      );
    } catch {
      toast.error(
        isGu ? 'બિલ ઇમેજ ડાઉનલોડ કરવામાં નિષ્ફળ' : 'Failed to download bill image'
      );
    } finally {
      isDownloadingRef.current = false;
      setDownloadingBillId(null);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError('');
    setLoginSuccess(false);
    setIsSubmitting(true);
    try {
      const res = await customerPortalLoginAction(phone, pin);
      if (!res.success) {
        setError(res.error);
        setIsSubmitting(false);
      } else {
        setLoginSuccess(true);
        toast.success(
          isGu ? 'લૉગિન સફળ! બિલ લોડ થઈ રહ્યા છે...' : 'Login successful! Loading your bills...'
        );
        if (isLoginHubMode) {
          window.location.href = '/my-bills';
        } else {
          router.refresh();
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Login failed.');
      setIsSubmitting(false);
    }
  };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await customerPortalLogoutAction();
      window.location.replace('/');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not log out. Please try again.');
      setIsLoggingOut(false);
    }
  };

  const handleSwitchToCleanLogin = async () => {
    setIsLoggingOut(true);
    await customerPortalLogoutAction();
    setShowCleanLoginForm(true);
    setIsLoggingOut(false);
    router.refresh();
  };

  const handleInlineUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeCustomer?.phone || isInlineSubmitting) return;
    setInlineError('');
    setIsInlineSubmitting(true);
    try {
      const res = await customerPortalLoginAction(noticeCustomer.phone, inlinePin);
      if (!res.success) {
        setInlineError(res.error);
        setIsInlineSubmitting(false);
      } else {
        toast.success(
          isGu ? 'લૉગિન સફળ! બિલ લોડ થઈ રહ્યા છે...' : 'Login successful! Loading your bills...'
        );
        router.refresh();
      }
    } catch (err: unknown) {
      setInlineError(err instanceof Error ? err.message : 'Login failed.');
      setIsInlineSubmitting(false);
    }
  };

  const bills = sessionData?.bills ?? [];
  const payments = sessionData?.payments ?? [];

  // Unified chronological passbook (Bills + Standalone Payments) with exact Running Net Balance
  const statementRows = useMemo(() => {
    type PortalStatementEntry =
      | {
        kind: 'BILL';
        id: string;
        sortTime: number;
        dateIST: string;
        bill: PortalBill;
        debit: number;
        credit: number;
        runningBalance: number;
      }
      | {
        kind: 'PAYMENT';
        id: string;
        sortTime: number;
        dateIST: string;
        payment: PortalPayment;
        debit: number;
        credit: number;
        runningBalance: number;
      };

    const entries: Omit<PortalStatementEntry, 'runningBalance'>[] = [
      ...bills.map((b) => ({
        kind: 'BILL' as const,
        id: `bill-${b.id}`,
        sortTime: new Date(b.billDateIso).getTime(),
        dateIST: b.billDateIST,
        bill: b,
        debit: b.totalAmount,
        credit: b.directSettled ?? b.paymentReceived,
      })),
      ...payments.map((p) => ({
        kind: 'PAYMENT' as const,
        id: `pay-${p.id}`,
        sortTime: new Date(p.paymentDateIso).getTime(),
        dateIST: p.paymentDateIST,
        payment: p,
        debit: 0,
        credit: p.amount,
      })),
    ];

    entries.sort((a, b) => a.sortTime - b.sortTime);

    let balance = 0;
    const withBalance: PortalStatementEntry[] = entries.map((e) => {
      balance += e.debit - e.credit;
      return { ...e, runningBalance: balance } as PortalStatementEntry;
    });

    return withBalance.reverse();
  }, [bills, payments]);

  const [nowMs] = useState(() => Date.now());
  const filteredStatementRows = useMemo(() => {
    if (dateFilter === 'all') return statementRows;
    const toISTKey = (ms: number) => {
      const ist = new Date(ms + 5.5 * 60 * 60 * 1000);
      return `${ist.getUTCFullYear()}-${String(ist.getUTCMonth() + 1).padStart(2, '0')}-${String(
        ist.getUTCDate()
      ).padStart(2, '0')}`;
    };
    const todayKey = toISTKey(nowMs);
    const yesterdayKey = toISTKey(nowMs - 24 * 60 * 60 * 1000);
    const monthKey = todayKey.slice(0, 7);
    const yearKey = todayKey.slice(0, 4);

    return statementRows.filter((entry) => {
      const key = toISTKey(entry.sortTime);
      if (dateFilter === 'today') return key === todayKey;
      if (dateFilter === 'yesterday') return key === yesterdayKey;
      if (dateFilter === 'this_month') return key.slice(0, 7) === monthKey;
      if (dateFilter === 'this_year') return key.slice(0, 4) === yearKey;
      if (dateFilter === 'custom') {
        if (customFrom && key < customFrom) return false;
        if (customTo && key > customTo) return false;
        return true;
      }
      return true;
    });
  }, [statementRows, dateFilter, customFrom, customTo, nowMs]);

  const groupedStatementRows = useMemo(() => {
    const groups = new Map<string, typeof filteredStatementRows>();
    for (const entry of filteredStatementRows) {
      const istDate = new Date(entry.sortTime + 5.5 * 60 * 60 * 1000);
      const key = `${istDate.getUTCFullYear()}-${String(istDate.getUTCMonth() + 1).padStart(2, '0')}-${String(istDate.getUTCDate()).padStart(2, '0')}`;
      const rows = groups.get(key) || [];
      rows.push(entry);
      groups.set(key, rows);
    }
    return Array.from(groups, ([key, rows]) => ({ key, rows }));
  }, [filteredStatementRows]);

  if (!sessionData && sessionNotice && !showCleanLoginForm) {
    const noticeName =
      noticeCustomer && isGu && noticeCustomer.nameGu
        ? noticeCustomer.nameGu
        : noticeCustomer?.name || (isGu ? 'ગ્રાહક પોર્ટલ' : 'Customer Portal');

    return (
      <div className="min-h-screen bg-slate-50 font-sans pb-10">
        {/* Top Bar */}
        <div className="sticky top-0 z-30 bg-white border-b border-slate-200 shadow-2xs">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Link
                href="/"
                className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
              </Link>
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                  {noticeName}
                </h1>
                {noticeCustomer?.phone && (
                  <p className="text-[11px] text-slate-500 truncate">{noticeCustomer.phone}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleLanguage}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                {isGu ? 'EN' : 'ગુજ'}
              </button>
              {!isShareLinkMode && (
                <button
                  type="button"
                  disabled={isLoggingOut}
                  onClick={handleSwitchToCleanLogin}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-bold text-red-700 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isGu ? 'બહાર નીકળો' : 'Logout'}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Clean Real-App Notice Panel */}
        <div className="max-w-3xl mx-auto px-3 sm:px-6 pt-5 space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${sessionNotice === 'DISABLED'
                  ? 'bg-rose-50 border-rose-200 text-rose-600'
                  : 'bg-amber-50 border-amber-200 text-amber-600'
                  }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1 min-w-0">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                  {sessionNotice === 'DISABLED'
                    ? isGu
                      ? 'તમારું એક્સેસ બંધ કરવામાં આવ્યું છે'
                      : 'Access Turned OFF'
                    : isGu
                      ? 'તમારો સિક્રેટ કોડ બદલાયો છે'
                      : 'Secret Code Updated'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {sessionNotice === 'DISABLED'
                    ? isGu
                      ? 'માલિક દ્વારા તમારું એક્સેસ બંધ કરવામાં આવ્યું છે.'
                      : 'Your access has been turned OFF by the owner.'
                    : isGu
                      ? 'માલિક દ્વારા તમારો 4-અંકનો સિક્રેટ કોડ બદલવામાં આવ્યો છે. તમારા બિલ જોવા માટે નીચે નવો કોડ દાખલ કરો.'
                      : 'Your 4-digit secret code was changed by the owner. Enter the new code below to open your bills.'}
                </p>
              </div>
            </div>

            {sessionNotice === 'CODE_CHANGED' && noticeCustomer?.phone && (
              <form
                onSubmit={handleInlineUnlock}
                className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center gap-2.5"
              >
                <div className="relative sm:w-48">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={inlinePin}
                    onChange={(e) => setInlinePin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder={isGu ? 'નવો 4-અંક કોડ' : 'New 4-digit code'}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white pl-9 pr-3 py-2 text-sm font-mono font-bold tracking-widest text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isInlineSubmitting || inlinePin.length !== 4}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-2xs cursor-pointer disabled:opacity-50"
                >
                  {isInlineSubmitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <KeyRound className="w-4 h-4" />
                  )}
                  <span>{isGu ? 'બિલ ખોલો' : 'Open My Bills'}</span>
                </button>
              </form>
            )}

            {inlineError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
                {inlineError}
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{isGu ? '\u0a95\u0ac7\u0a9f\u0ab2\u0acb\u0a97 \u0aaa\u0ab0 \u0aaa\u0abe\u0a9b\u0abe \u0a9c\u0abe\u0a93' : 'Back to Catalog'}</span>
              </Link>
              <div className="flex items-center gap-3 flex-wrap">
                {noticeCustomer?.phone && (
                  <button
                    type="button"
                    disabled={isSendingRequest}
                    onClick={() =>
                      handleSendOwnerRequest(
                        noticeCustomer.phone,
                        sessionNotice === 'DISABLED' ? 'ENABLE_ACCESS' : 'UPDATE_PIN'
                      )
                    }
                    className="text-xs font-bold text-emerald-700 hover:text-emerald-800 cursor-pointer disabled:opacity-50"
                  >
                    {isSendingRequest
                      ? isGu
                        ? 'મોકલી રહ્યું છે...'
                        : 'Sending...'
                      : sessionNotice === 'DISABLED'
                        ? isGu
                          ? 'એક્સેસ ચાલુ કરવા વિનંતી કરો'
                          : 'Request Access'
                        : isGu
                          ? 'માલિકને નવો કોડ માંગો'
                          : 'Request New PIN'}
                  </button>
                )}
                {!isShareLinkMode && (
                  <button
                    type="button"
                    disabled={isLoggingOut}
                    onClick={handleSwitchToCleanLogin}
                    className="text-xs font-bold text-blue-600 hover:text-blue-700 cursor-pointer"
                  >
                    {isGu ? 'બીજા નંબરથી લૉગિન કરો' : 'Use another mobile number'}
                  </button>
                )}
              </div>
            </div>

            {requestFeedback && (
              <div
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${requestFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
                  }`}
              >
                {requestFeedback.text}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!sessionData) {
    const shopTitle = getLocalizedShopField(shop, isGu ? 'gu' : 'en');
    return (
      <div className={`min-h-screen flex items-center justify-center px-4 py-4 sm:px-6 font-sans ${isLoginHubMode ? 'bg-gradient-to-br from-slate-50 via-blue-50/40 to-indigo-50/60' : 'bg-slate-50'}`}>
        <div className="relative w-full max-w-4xl overflow-hidden bg-white rounded-3xl border border-slate-200/80 shadow-[0_20px_50px_rgba(15,23,42,0.08)] animate-in fade-in zoom-in-98 duration-200 grid grid-cols-1 md:grid-cols-12">
          <LoginSwitchBorderOverlay active={showSwitchBorder} />
          {/* Left Brand & Mode Panel */}
          <div className="md:col-span-5 bg-gradient-to-br from-slate-50 via-blue-50/50 to-indigo-50/60 p-5 sm:p-6 md:p-7 border-b md:border-b-0 md:border-r border-slate-200/80 flex flex-col justify-between gap-4 md:gap-5">
            <div className={`flex items-center md:hidden ${!isLoginHubMode ? 'justify-between' : 'justify-end'}`}>
              {!isLoginHubMode && (
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-blue-700 bg-white border border-slate-200 px-3 py-1.5 rounded-xl shadow-2xs"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{isGu ? '\u0a95\u0ac7\u0a9f\u0ab2\u0acb\u0a97 \u0aaa\u0ab0 \u0aaa\u0abe\u0a9b\u0abe \u0a9c\u0abe\u0a93' : 'Back to Catalog'}</span>
                </Link>
              )}
              <button
                type="button"
                onClick={toggleLanguage}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 px-3 py-1.5 rounded-xl shadow-2xs cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-slate-500" />
                <span>{isGu ? 'EN' : '\u0a97\u0ac1\u0a9c'}</span>
              </button>
            </div>

            <div className="flex flex-col items-center text-center my-auto space-y-2.5 md:space-y-3">
              <Image
                src={shop.logoUrl || '/logo.png'}
                alt={shopTitle}
                width={240}
                height={88}
                priority
                className="h-14 sm:h-16 md:h-20 w-auto object-contain"
              />
              <div>
                <h1 className="text-lg sm:text-xl font-black text-slate-900">{shopTitle}</h1>
                <p className="mt-0.5 text-[11px] font-bold uppercase tracking-widest text-slate-400">
                  {isGu ? '\u0a97\u0acd\u0ab0\u0abe\u0ab9\u0a95 \u0ab2\u0ac9\u0a97\u0abf\u0aa8' : 'Customer Sign In'}
                </p>
              </div>

              {isLoginHubMode && onSwitchToOwnerLogin ? (
                <div className="w-full max-w-xs pt-1 md:pt-2">
                  <div className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-2xs">
                    <button
                      type="button"
                      disabled={showSwitchBorder}
                      onClick={handleAnimatedSwitchToOwner}
                      className="rounded-xl px-3 py-2 text-xs sm:text-sm font-bold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 cursor-pointer disabled:opacity-70"
                    >
                      {isGu ? '\u0aae\u0abe\u0ab2\u0abf\u0a95' : 'Owner Login'}
                    </button>
                    <button
                      type="button"
                      aria-current="page"
                      className="rounded-xl bg-blue-700 px-3 py-2 text-xs sm:text-sm font-extrabold text-white shadow-sm"
                    >
                      {isGu ? '\u0a97\u0acd\u0ab0\u0abe\u0ab9\u0a95' : 'Customer Login'}
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500 max-w-xs">
                  {isGu
                    ? 'તમારા બિલ, ખરીદીની વિગત અને પેમેન્ટ હિસ્ટ્રી જોવા માટે મોબાઇલ નંબર અને 4-અંકનો કોડ દાખલ કરો.'
                    : 'Enter your registered mobile number and 4-digit secret code to view your bills and transaction history.'}
                </p>
              )}
            </div>

            <div className="hidden md:flex items-center justify-center gap-3 pt-2 border-t border-slate-200/70">
              <Link
                href="/"
                className="text-xs font-semibold text-slate-500 hover:text-blue-700 transition-colors"
              >
                {isGu ? '← સ્ટોર પર પાછા જાઓ' : '← Back to Storefront'}
              </Link>
              <span className="text-slate-300 text-xs">•</span>
              <Link
                href="/privacy-policy"
                className="text-xs font-semibold text-slate-500 hover:text-blue-700 transition-colors"
              >
                {isGu ? 'પ્રાઇવસી પોલિસી' : 'Privacy Policy'}
              </Link>
            </div>
          </div>

          {/* Right Customer Sign In Form Panel */}
          <div className="md:col-span-7 p-5 sm:p-6 md:p-7 flex flex-col justify-center">
            <div className="hidden md:flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  {isGu ? 'ગ્રાહક બિલ અને ખાતાવહી' : 'Customer Bill & Account History'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {isGu
                    ? 'મોબાઇલ નંબર અને 4-અંકનો કોડ દાખલ કરો'
                    : 'Sign in with your mobile number & 4-digit PIN'}
                </p>
              </div>
              <button
                type="button"
                onClick={toggleLanguage}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-200 px-3 py-1.5 rounded-xl shadow-2xs cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-slate-500" />
                <span>{isGu ? 'EN' : '\u0a97\u0ac1\u0a9c'}</span>
              </button>
            </div>

            <form onSubmit={handleLogin} noValidate className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                  {isGu ? 'મોબાઇલ નંબર' : 'Mobile Number'}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder={isGu ? '10 અંકનો મોબાઇલ નંબર' : '10-digit mobile number'}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white pl-10 pr-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                  {isGu ? '4-અંકનો સિક્રેટ કોડ' : '4-Digit Secret Code'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 focus:bg-white pl-10 pr-3.5 py-2.5 text-sm font-mono font-bold tracking-widest text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
                  {error}
                </div>
              )}

              {loginSuccess && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    {isGu
                      ? 'લૉગિન સફળ! તમારા બિલ અને હિસ્ટ્રી ખુલી રહ્યા છે...'
                      : 'Login successful! Opening your bills & history...'}
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || loginSuccess || phone.length < 10 || pin.length !== 4}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 hover:bg-blue-800 py-2.5 text-sm font-bold text-white shadow-sm transition-all cursor-pointer disabled:opacity-50"
              >
                {isSubmitting || loginSuccess ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <KeyRound className="w-4 h-4" />
                )}
                <span>
                  {loginSuccess
                    ? isGu
                      ? 'ખુલી રહ્યું છે...'
                      : 'Opening Customer Bill...'
                    : isSubmitting
                      ? isGu
                        ? 'ચકાસી રહ્યું છે...'
                        : 'Verifying...'
                      : isGu
                        ? 'બિલ અને હિસ્ટ્રી જુઓ'
                        : 'View Customer Bill & History'}
                </span>
              </button>

              {requestFeedback && (
                <div
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold ${requestFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                    }`}
                >
                  {requestFeedback.text}
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  disabled={isSendingRequest}
                  onClick={() => handleSendOwnerRequest(phone, 'UPDATE_PIN')}
                  className="inline-flex items-center gap-1 font-bold text-slate-600 hover:text-blue-700 cursor-pointer disabled:opacity-50"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{isGu ? 'નવો PIN માંગો' : 'Forgot PIN?'}</span>
                </button>
                <button
                  type="button"
                  disabled={isSendingRequest}
                  onClick={() => handleSendOwnerRequest(phone, 'GET_LINK')}
                  className="inline-flex items-center gap-1 font-bold text-blue-600 hover:text-blue-700 cursor-pointer disabled:opacity-50"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>{isGu ? 'બિલ લિંક માંગો' : 'Get Bill Link'}</span>
                </button>
              </div>

              <div className="flex md:hidden items-center justify-center gap-3 pt-3 border-t border-slate-100">
                <Link
                  href="/"
                  className="text-xs font-semibold text-slate-500 hover:text-blue-700 transition-colors"
                >
                  {isGu ? '← સ્ટોર પર પાછા જાઓ' : '← Back to Storefront'}
                </Link>
                <span className="text-slate-300 text-xs">•</span>
                <Link
                  href="/privacy-policy"
                  className="text-xs font-semibold text-slate-500 hover:text-blue-700 transition-colors"
                >
                  {isGu ? 'પ્રાઇવસી પોલિસી' : 'Privacy Policy'}
                </Link>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const { customer, totals, transactions } = sessionData;
  const displayName = isGu && customer.nameGu ? customer.nameGu : customer.name;
  const displayAddress = isGu && customer.addressGu ? customer.addressGu : customer.address;

  const statementDateParts = (key: string) => {
    const [year, month, day] = key.split('-');
    const weekday = new Intl.DateTimeFormat(isGu ? 'gu-IN' : 'en-IN', {
      timeZone: 'Asia/Kolkata', weekday: 'long',
    }).format(new Date(Date.UTC(Number(year), Number(month) - 1, Number(day), 12)));
    return { day, month, year, weekday };
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-10">
      {/* Top Bar */}
      <div className="sticky top-0 z-30 bg-white/95 backdrop-blur-xs border-b border-slate-200 shadow-2xs">
        <div
          className={`w-full max-w-[1720px] mx-auto px-2.5 sm:px-4 lg:px-5 flex items-center justify-between gap-2 transition-all ${showCompactMatrix ? 'h-10 sm:h-14' : 'h-12 sm:h-14'
            }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/"
              className="p-1 sm:p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </Link>
            <div className="min-w-0">
              <h1 className="text-xs sm:text-base font-extrabold text-slate-900 truncate leading-tight">
                {displayName}
              </h1>
              <p
                className={`text-[10px] sm:text-[11px] text-slate-500 truncate leading-tight ${showCompactMatrix ? 'hidden sm:block' : ''
                  }`}
              >
                {customer.phone}
                {displayAddress ? ` • ${displayAddress}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleLanguage}
              className="px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] sm:text-xs font-bold text-slate-700 cursor-pointer"
            >
              {isGu ? 'EN' : 'ગુજ'}
            </button>
            {!isShareLinkMode && (
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={handleLogout}
                className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-[11px] sm:text-xs font-bold text-red-700 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isGu ? 'બહાર નીકળો' : 'Logout'}</span>
              </button>
            )}
          </div>
        </div>

        {/* Ultra-compact Sticky Matrix Strip (visible only after scrolling past main matrix cards) */}
        {showCompactMatrix && (
          <div className="border-t border-slate-200 bg-slate-50/95">
            <div className="w-full max-w-[1720px] mx-auto px-2 sm:px-4 lg:px-5 py-1 sm:py-1.5 flex items-center justify-between gap-1 sm:gap-1.5 text-[10px] sm:text-xs font-mono font-extrabold">
              <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded bg-blue-100/90 border border-blue-400 text-blue-900 whitespace-nowrap">
                <span className="font-sans text-[9px] sm:text-[10px] font-bold uppercase text-blue-800">
                  {isGu ? 'ખરીદી' : 'Billed'}
                </span>
                <span>₹{Math.round(totals.totalBilled).toLocaleString('en-IN')}</span>
              </span>

              <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded bg-emerald-100/90 border border-emerald-400 text-emerald-900 whitespace-nowrap">
                <span className="font-sans text-[9px] sm:text-[10px] font-bold uppercase text-emerald-800">
                  {isGu ? 'ચૂકવેલ પૈસા' : 'Paid'}
                </span>
                <span>₹{Math.round(totals.totalPaid).toLocaleString('en-IN')}</span>
              </span>

              {totals.totalDue > 0 ? (
                <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded bg-rose-100/90 border border-rose-400 text-rose-800 whitespace-nowrap">
                  <span className="font-sans text-[9px] sm:text-[10px] font-bold uppercase text-rose-800">
                    {isGu ? 'બાકી' : 'Due'}
                  </span>
                  <span>₹{Math.round(totals.totalDue).toLocaleString('en-IN')}</span>
                </span>
              ) : totals.totalCredit > 0 ? (
                <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded bg-blue-100/90 border border-blue-400 text-blue-900 whitespace-nowrap">
                  <span className="font-sans text-[9px] sm:text-[10px] font-bold uppercase text-blue-800">
                    {isGu ? 'ક્રેડિટ' : 'Cr'}
                  </span>
                  <span>+₹{Math.round(totals.totalCredit).toLocaleString('en-IN')}</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded bg-emerald-100/90 border border-emerald-400 text-emerald-900 whitespace-nowrap">
                  <span>{isGu ? '✓ સંપૂર્ણ ચૂકવેલ છે' : '✓ Fully Paid'}</span>
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="w-full max-w-[1720px] mx-auto px-2.5 sm:px-4 lg:px-5 pt-2.5 sm:pt-4 space-y-3 sm:space-y-4">
        {/* Summary Matrix Cards (Balanced 2x2 on Mobile, 4x1 on Desktop) */}
        <div ref={matrixRef} className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
          {/* 1. Total Purchased */}
          <div className="rounded-xl sm:rounded-2xl border border-blue-400 bg-blue-100/80 p-3 sm:p-4 shadow-2xs">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] sm:text-[11px] font-extrabold uppercase text-blue-900">
                {isGu ? 'કુલ ખરીદી' : 'Total Purchased'}
              </span>
              <ReceiptText className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-800 shrink-0" />
            </div>
            <p className="text-base sm:text-xl font-black text-blue-900 font-mono mt-1">
              {formatINR(totals.totalBilled)}
            </p>
            <p className="text-[10px] sm:text-[11px] font-semibold text-blue-800/80 mt-0.5">
              {bills.length} {isGu ? 'કુલ બિલ' : 'Total Bills'}
            </p>
          </div>

          {/* 2. Total Paid */}
          <div className="rounded-xl sm:rounded-2xl border border-emerald-400 bg-emerald-100/80 p-3 sm:p-4 shadow-2xs">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] sm:text-[11px] font-extrabold uppercase text-emerald-900">
                {isGu ? 'કુલ ચૂકવેલ' : 'Total Paid'}
              </span>
              <CheckCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-800 shrink-0" />
            </div>
            <p className="text-base sm:text-xl font-black text-emerald-900 font-mono mt-1">
              {formatINR(totals.totalPaid)}
            </p>
            <p className="text-[10px] sm:text-[11px] font-semibold text-emerald-800/80 mt-0.5">
              {payments.length} {isGu ? 'પેમેન્ટ' : payments.length === 1 ? 'Payment' : 'Payments'}
            </p>
          </div>

          {/* 3. Pending Due */}
          <div
            className={`rounded-xl sm:rounded-2xl border p-3 sm:p-4 shadow-2xs ${totals.totalDue > 0
              ? 'border-rose-400 bg-rose-100/80'
              : 'border-slate-300 bg-slate-100/80'
              }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span
                className={`text-[10px] sm:text-[11px] font-extrabold uppercase ${totals.totalDue > 0 ? 'text-rose-900' : 'text-slate-700'
                  }`}
              >
                {isGu ? 'બાકી રકમ' : 'Pending Due'}
              </span>
              <IndianRupee
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${totals.totalDue > 0 ? 'text-rose-700' : 'text-slate-500'
                  }`}
              />
            </div>
            <p
              className={`text-base sm:text-xl font-black font-mono mt-1 ${totals.totalDue > 0 ? 'text-rose-800' : 'text-slate-700'
                }`}
            >
              {formatINR(totals.totalDue)}
            </p>
            <p
              className={`text-[10px] sm:text-[11px] font-semibold mt-0.5 ${totals.totalDue > 0 ? 'text-rose-800/80' : 'text-slate-500'
                }`}
            >
              {totals.pendingBillsCount} {isGu ? 'બાકી બિલ' : totals.pendingBillsCount === 1 ? 'Pending Bill' : 'Pending Bills'}
            </p>
          </div>

          {/* 4. Advance Credit */}
          <div
            className={`rounded-xl sm:rounded-2xl border p-3 sm:p-4 shadow-2xs ${totals.totalCredit > 0
              ? 'border-blue-400 bg-blue-100/80'
              : 'border-slate-300 bg-white'
              }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span
                className={`text-[10px] sm:text-[11px] font-extrabold uppercase ${totals.totalCredit > 0 ? 'text-blue-900' : 'text-slate-600'
                  }`}
              >
                {isGu ? 'જમા રકમ' : 'Advance Credit'}
              </span>
              <Wallet
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0 ${totals.totalCredit > 0 ? 'text-blue-700' : 'text-slate-500'
                  }`}
              />
            </div>
            <p
              className={`text-base sm:text-xl font-black font-mono mt-1 ${totals.totalCredit > 0 ? 'text-blue-900' : 'text-slate-700'
                }`}
            >
              {totals.totalCredit > 0 ? `+${formatINR(totals.totalCredit)}` : formatINR(0)}
            </p>
            <p className="text-[10px] sm:text-[11px] font-semibold text-slate-500 mt-0.5">
              {totals.totalDue === 0 && totals.totalCredit === 0
                ? isGu
                  ? 'ખાતું ચોખ્ખું'
                  : 'Settled'
                : isGu
                  ? 'ક્રેડિટ બેલેન્સ'
                  : 'Credit Balance'}
            </p>
          </div>
        </div>

        {/* Section Header + Date Filters (Bills & Payments Passbook) */}
        <div className="space-y-2">
          <div className="hidden">
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-white text-slate-800 border border-slate-200 shadow-2xs">
              <ReceiptText className="w-3.5 h-3.5 text-blue-600" />
              <span>
                {isGu
                  ? `બિલ અને પેમેન્ટ (${filteredStatementRows.length})`
                  : `Bills & Payments (${filteredStatementRows.length})`}
              </span>
            </div>

            <div className="hidden md:flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'today', en: 'Today', gu: '\u0a86\u0a9c\u0ac7' },
                  { id: 'yesterday', en: 'Yesterday', gu: '\u0a97\u0a88\u0a95\u0abe\u0ab2\u0ac7' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setDateFilter(opt.id);
                    setIsFilterMenuOpen(false);
                  }}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer border ${dateFilter === opt.id
                    ? 'bg-blue-600 text-white border-slate-300 shadow-2xs'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                    }`}
                >
                  {isGu ? opt.gu : opt.en}
                </button>
              ))}

              {/* Dropdown button for All, This Month, This Year, Custom Date */}
              <div className="relative" ref={filterMenuRef}>
                {(() => {
                  const menuItems = [
                    { id: 'all', en: 'All', gu: '\u0aac\u0aa7\u0ac1\u0a82' },
                    { id: 'this_month', en: 'This Month', gu: '\u0a86 \u0aae\u0ab9\u0abf\u0aa8\u0acb' },
                    { id: 'this_year', en: 'This Year', gu: '\u0a86 \u0ab5\u0ab0\u0acd\u0ab7' },
                    { id: 'custom', en: 'Custom Date', gu: '\u0a95\u0ab8\u0acd\u0a9f\u0aae \u0aa4\u0abe\u0ab0\u0ac0\u0a96' },
                  ] as const;
                  const activeMenuItem = menuItems.find((m) => m.id === dateFilter);
                  const isMenuActive = Boolean(activeMenuItem);

                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => setIsFilterMenuOpen((prev) => !prev)}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer border inline-flex items-center gap-1 ${isMenuActive
                          ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                      >
                        {dateFilter === 'custom' && <Calendar className="w-3 h-3" />}
                        <span>
                          {activeMenuItem
                            ? isGu
                              ? activeMenuItem.gu
                              : activeMenuItem.en
                            : isGu
                              ? 'ફિલ્ટર'
                              : 'Filter'}
                        </span>
                        <ChevronDown
                          className={`w-3 h-3 transition-transform ${isFilterMenuOpen ? 'rotate-180' : ''
                            }`}
                        />
                      </button>

                      {isFilterMenuOpen && (
                        <div className="absolute right-0 mt-1.5 w-40 rounded-xl border border-slate-200 bg-white shadow-xl z-40 py-1 overflow-hidden">
                          {menuItems.map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => {
                                setDateFilter(opt.id);
                                setIsFilterMenuOpen(false);
                                if (opt.id === 'custom') {
                                  setIsCalendarModalOpen(true);
                                }
                              }}
                              className={`w-full px-3 py-2 text-left text-xs font-bold flex items-center justify-between gap-2 transition-colors cursor-pointer ${dateFilter === opt.id
                                ? 'bg-blue-50 text-blue-700'
                                : 'text-slate-700 hover:bg-slate-100'
                                }`}
                            >
                              <span className="inline-flex items-center gap-1.5">
                                {opt.id === 'custom' && <Calendar className="w-3.5 h-3.5" />}
                                <span>{isGu ? opt.gu : opt.en}</span>
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          </div>

          <div className="hidden md:flex items-center justify-start gap-1.5 flex-wrap">
            {([
              { id: 'all', en: 'All', gu: '\u0aac\u0aa7\u0ac1\u0a82' },
              { id: 'today', en: 'Today', gu: '\u0a86\u0a9c\u0ac7' },
              { id: 'yesterday', en: 'Yesterday', gu: '\u0a97\u0a88\u0a95\u0abe\u0ab2\u0ac7' },
              { id: 'this_month', en: 'This Month', gu: '\u0a86 \u0aae\u0ab9\u0abf\u0aa8\u0acb' },
              { id: 'this_year', en: 'This Year', gu: '\u0a86 \u0ab5\u0ab0\u0acd\u0ab7' },
            ] as const).map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => setDateFilter(option.id)}
                className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors ${dateFilter === option.id
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
              >
                {isGu ? option.gu : option.en}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setDateFilter('custom');
                setIsCalendarModalOpen(true);
              }}
              aria-label={isGu ? '\u0a95\u0ab8\u0acd\u0a9f\u0aae \u0aa4\u0abe\u0ab0\u0ac0\u0a96' : 'Choose custom date range'}
              title={isGu ? '\u0a95\u0ab8\u0acd\u0a9f\u0aae \u0aa4\u0abe\u0ab0\u0ac0\u0a96' : 'Custom Date'}
              className={`flex h-8 w-9 items-center justify-center rounded-lg border ${dateFilter === 'custom'
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                }`}
            >
              <Calendar className="h-4 w-4" />
            </button>
          </div>

          <div className="flex md:hidden items-center gap-1.5 overflow-x-auto whitespace-nowrap pb-1">
            {([
              { id: 'all', en: 'All', gu: '\u0aac\u0aa7\u0ac1\u0a82' },
              { id: 'today', en: 'Today', gu: '\u0a86\u0a9c\u0ac7' },
              { id: 'yesterday', en: 'Yesterday', gu: '\u0a97\u0a88\u0a95\u0abe\u0ab2\u0ac7' },
              { id: 'this_month', en: 'This Month', gu: '\u0a86 \u0aae\u0ab9\u0abf\u0aa8\u0acb' },
              { id: 'this_year', en: 'This Year', gu: '\u0a86 \u0ab5\u0ab0\u0acd\u0ab7' },
              { id: 'custom', en: 'Custom Date', gu: '\u0a95\u0ab8\u0acd\u0a9f\u0aae \u0aa4\u0abe\u0ab0\u0ac0\u0a96' },
            ] as const).filter((option) => option.id !== 'custom').map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => {
                  setDateFilter(option.id);
                  setIsFilterMenuOpen(false);
                }}
                className={`shrink-0 rounded-lg border px-1.5 py-1 text-[10px] font-bold whitespace-nowrap ${dateFilter === option.id
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-300 bg-white text-slate-700'
                  }`}
              >
                {isGu ? option.gu : option.en}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setDateFilter('custom');
                setIsFilterMenuOpen(false);
                setIsCalendarModalOpen(true);
              }}
              aria-label="Choose custom date range"
              title="Custom date"
              className={`flex h-7 w-8 shrink-0 items-center justify-center rounded-lg border ${dateFilter === 'custom'
                ? 'border-blue-600 bg-blue-600 text-white'
                : 'border-slate-300 bg-white text-slate-700'
                }`}
            >
              <Calendar className="h-4 w-4" />
            </button>
          </div>

          {dateFilter === 'custom' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2 text-xs">
              <button
                type="button"
                onClick={() => setIsCalendarModalOpen(true)}
                className="inline-flex items-center gap-2 font-bold text-blue-900 hover:text-blue-700 cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 text-blue-600" />
                <span>
                  {customFrom || customTo
                    ? `${customFrom || '...'} → ${customTo || '...'}`
                    : isGu
                      ? 'તારીખ પસંદ કરવા અહીં ટચ કરો'
                      : 'Tap to choose date range'}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white border border-blue-200 text-[10px] font-extrabold text-blue-700">
                  {isGu ? 'બદલો' : 'Change'}
                </span>
              </button>
              {(customFrom || customTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomFrom('');
                    setCustomTo('');
                    setDateFilter('all');
                  }}
                  className="px-2.5 py-1 rounded-lg border border-blue-200 bg-white hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer"
                >
                  {isGu ? 'સાફ કરો' : 'Clear'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Bills & Payments Passbook */}
        <div className="space-y-3">
          {filteredStatementRows.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs sm:text-sm text-slate-500 space-y-2">
              <p>
                {statementRows.length === 0
                  ? isGu
                    ? 'હજુ સુધી કોઈ બિલ કે પેમેન્ટ નથી.'
                    : 'No bills or payments found yet.'
                  : isGu
                    ? 'પસંદ કરેલી તારીખમાં કોઈ બિલ કે પેમેન્ટ નથી.'
                    : 'No bills or payments in the selected date range.'}
              </p>
              {statementRows.length > 0 && dateFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setDateFilter('all')}
                  className="inline-flex items-center px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                >
                  {isGu ? 'બધું બતાવો' : 'Show All'}
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Desktop Column-Wise Table (100% width, zero horizontal scroll) */}
              <div className="hidden md:block rounded-2xl border border-slate-200 bg-white shadow-2xs overflow-hidden">
                <table className="w-full table-fixed text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/90 text-[10px] font-extrabold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-1.5 w-[3%] text-center">{isGu ? 'ક્રમ' : 'Sr.'}</th>
                      <th className="py-2.5 px-1.5 w-[8%]">{isGu ? 'તારીખ અને સમય' : 'Date & Time'}</th>
                      <th className="py-2.5 px-1 w-[5.5%] text-center">{isGu ? 'પ્રકાર' : 'Bill Type'}</th>
                      <th className="py-2.5 px-1.5 w-[12.5%]">{isGu ? 'બિલ / રેફ નં.' : 'Bill / Ref #'}</th>
                      <th className="py-2.5 px-1.5 w-[6%] text-center">{isGu ? 'વસ્તુઓ' : 'Items'}</th>
                      <th className="py-2.5 px-1.5 w-[6.5%] text-right">{isGu ? 'બિલ રકમ' : 'Bill Amt'}</th>
                      <th className="py-2.5 px-1.5 w-[7%] text-right">{isGu ? 'અગાઉનું' : 'Prev Due/Adv'}</th>
                      <th className="py-2.5 px-1.5 w-[6.5%] text-right leading-tight">{isGu ? 'કુલ ચૂકવવાના પૈસા' : 'Payable'}</th>
                      <th className="py-2.5 px-1.5 w-[6%] text-right">{isGu ? 'ચૂકવેલ' : 'Paid'}</th>
                      <th className="py-2.5 px-1.5 w-[8.5%] text-center">{isGu ? 'ચોખ્ખી બાકી' : 'Net Balance'}</th>
                      <th className="py-2.5 px-1 w-[8%] text-center">{isGu ? 'પેમેન્ટ' : 'Payment'}</th>
                      <th className="py-2.5 px-1.5 w-[8%]">{isGu ? 'નોંધ' : 'Note'}</th>
                      <th className="py-2.5 px-1.5 w-[14.5%] text-center">{isGu ? 'ક્રિયા' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {(() => {
                      let lastDateKey: string | null = null;
                      let isGreyGroup = false;
                      return filteredStatementRows.map((entry, rowIdx) => {
                        const rawDateIso =
                          entry.kind === 'PAYMENT'
                            ? entry.payment.paymentDateIso
                            : entry.bill.billDateIso;
                        const dObj = new Date(rawDateIso);
                        const dKey = Number.isNaN(dObj.getTime())
                          ? ''
                          : dObj.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
                        const isNewDate = lastDateKey !== null && dKey !== lastDateKey;
                        if (lastDateKey === null || dKey !== lastDateKey) {
                          if (lastDateKey !== null) isGreyGroup = !isGreyGroup;
                          lastDateKey = dKey;
                        }
                        const dateSepClass = isNewDate ? 'border-t-2 border-t-slate-300' : '';
                        const billRowBg = isGreyGroup
                          ? 'bg-slate-200/65 hover:bg-slate-200/85'
                          : 'bg-white hover:bg-slate-50/80';
                        const payRowBg = isGreyGroup
                          ? 'bg-emerald-100/75 hover:bg-emerald-100/95'
                          : 'bg-emerald-50/60 hover:bg-emerald-100/70';

                        if (entry.kind === 'PAYMENT') {
                          const p = entry.payment;
                          return (
                            <tr key={entry.id} className={`transition-colors ${billRowBg} ${dateSepClass}`}>
                              <td className="py-2.5 px-1.5 align-middle text-center font-mono font-bold text-[10.5px] text-slate-500">
                                {rowIdx + 1}
                              </td>
                              <td className="py-2.5 px-1.5 align-middle font-mono text-[10.5px] font-semibold text-slate-700 leading-tight">
                                {(() => {
                                  const [d, rest] = formatPortalDateTimeDay(p.paymentDateIso, isGu).split(', ');
                                  return (
                                    <>
                                      <span className="block font-bold text-slate-900">{d}</span>
                                      <span className="block text-[9.5px] text-slate-500">{rest}</span>
                                    </>
                                  );
                                })()}
                              </td>
                              <td className="py-2.5 px-1 align-middle text-center">
                                <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-emerald-700 text-white border border-emerald-800">
                                  PAY
                                </span>
                              </td>
                              <td className="py-2.5 px-1.5 align-middle">
                                <span className="font-mono font-extrabold text-emerald-950 text-[10.5px] break-all leading-tight block">
                                  {generateAutoBillNumber(p.paymentDateIso, 'PAYMENT')}
                                </span>
                              </td>
                              <td className="py-2.5 px-2 align-middle text-center">
                                <span className="text-[10.5px] font-semibold text-slate-400">N/A</span>
                              </td>
                              <td className="py-2.5 px-1.5 align-middle text-right font-mono text-slate-400">
                                —
                              </td>
                              <td className="py-2.5 px-1.5 align-middle text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                                {(() => {
                                  const prev = entry.runningBalance + p.amount;
                                  if (prev > 0) {
                                    return (
                                      <span className="text-red-600">
                                        +₹{prev.toLocaleString('en-IN')}
                                      </span>
                                    );
                                  }
                                  if (prev < 0) {
                                    return (
                                      <span className="text-emerald-700">
                                        -₹{Math.abs(prev).toLocaleString('en-IN')} Cr
                                      </span>
                                    );
                                  }
                                  return <span className="text-slate-400">N/A</span>;
                                })()}
                              </td>
                              <td className="py-2.5 px-1.5 align-middle text-right font-mono font-extrabold tabular-nums whitespace-nowrap">
                                {(() => {
                                  const payable = entry.runningBalance + p.amount;
                                  if (payable < 0) {
                                    return (
                                      <span className="text-emerald-700">
                                        -₹{Math.abs(payable).toLocaleString('en-IN')} Cr
                                      </span>
                                    );
                                  }
                                  return (
                                    <span className={payable > 0 ? 'text-red-600' : 'text-slate-400'}>
                                      {formatINR(payable)}
                                    </span>
                                  );
                                })()}
                              </td>
                              <td className="py-2.5 px-2.5 align-middle text-right font-mono font-black text-emerald-700 tabular-nums whitespace-nowrap">
                                {formatINR(p.amount)}
                              </td>
                              <td className="py-2.5 px-1.5 align-middle text-center font-mono font-bold tabular-nums whitespace-nowrap">
                                <span
                                  className={`inline-block px-1.5 py-0.5 rounded text-[10px] ${rowIdx === 0 ? 'border-2 font-black shadow-2xs ring-2' : 'border'} ${entry.runningBalance > 0
                                    ? `text-red-700 bg-red-50 ${rowIdx === 0 ? 'border-red-400 ring-red-200/80' : 'border-red-200'}`
                                    : entry.runningBalance < 0
                                      ? `text-emerald-800 bg-emerald-50 ${rowIdx === 0 ? 'border-emerald-400 ring-emerald-200/80' : 'border-emerald-200'}`
                                      : `text-slate-700 bg-slate-100 ${rowIdx === 0 ? 'border-slate-400 ring-slate-200/80' : 'border-slate-200'}`
                                    }`}
                                >
                                  {entry.runningBalance > 0
                                    ? `${formatINR(entry.runningBalance)} ${isGu ? 'બાકી' : 'Due'}`
                                    : entry.runningBalance < 0
                                      ? `${formatINR(Math.abs(entry.runningBalance))} Cr`
                                      : (isGu ? '✓ ક્લિયર' : '✓ Clear')}
                                </span>
                              </td>
                              <td className="py-2.5 px-1 align-middle text-center">
                                <span className="inline-block px-1.5 py-0.5 rounded text-[9.5px] font-black uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                                  {isGu ? 'મળેલ' : 'RECEIVED'}
                                </span>
                                {(() => {
                                  const [d, rest] = formatPortalDateTimeDay(p.paymentDateIso, isGu).split(', ');
                                  return (
                                    <span className="block text-[8.5px] font-bold text-emerald-700 mt-0.5 leading-tight font-mono">
                                      {d}{rest ? `, ${rest}` : ''}
                                    </span>
                                  );
                                })()}
                              </td>
                              <td className="py-2.5 px-1.5 align-middle text-[10.5px] font-medium text-slate-700 break-words leading-snug">
                                {p.notes ? p.notes : <span className="text-slate-400">N/A</span>}
                              </td>
                              <td className="py-2.5 px-2 align-middle text-center text-slate-300">
                                —
                              </td>
                            </tr>
                          );
                        }

                        const bill = entry.bill;
                        const isExpanded = Boolean(expandedBillIds[bill.id]);
                        return (
                          <Fragment key={bill.id}>
                            <tr className={`transition-colors ${billRowBg} ${dateSepClass}`}>
                              <td className="py-2.5 px-1.5 align-middle text-center font-mono font-bold text-[10.5px] text-slate-500">
                                {rowIdx + 1}
                              </td>
                              <td className="py-2.5 px-1.5 align-middle font-mono text-[10.5px] font-semibold text-slate-700 leading-tight">
                                {(() => {
                                  const [d, rest] = formatPortalDateTimeDay(bill.billDateIso, isGu).split(', ');
                                  return (
                                    <>
                                      <span className="block font-bold text-slate-900">{d}</span>
                                      <span className="block text-[9.5px] text-slate-500">{rest}</span>
                                    </>
                                  );
                                })()}
                              </td>
                              <td className="py-2.5 px-1 align-middle text-center">
                                <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${bill.isInvoice ? 'bg-violet-700 text-white' : 'bg-red-600 text-white'}`}>
                                  {bill.isInvoice ? 'INVOICE' : 'BILL'}
                                </span>
                              </td>
                              <td className="py-2.5 px-1.5 align-middle">
                                <span className="font-mono font-extrabold text-slate-900 text-[10.5px] break-all leading-tight block">
                                  #{bill.billNumber}
                                </span>
                              </td>
                              <td className="py-2.5 px-2 align-middle text-center font-semibold text-slate-700 whitespace-nowrap">
                                {(() => {
                                  const prevCount = bill.items.filter((i) => i.isPreviousPurchase).length;
                                  const totalCount = bill.items.length;
                                  if (totalCount === 0) {
                                    return <span className="text-[10.5px] font-semibold text-slate-400">N/A</span>;
                                  }
                                  const currentCount = totalCount - prevCount;
                                  if (prevCount === 0) {
                                    return <span>{totalCount} {isGu ? 'આઇટમ્સ' : 'items'}</span>;
                                  }
                                  return (
                                    <span className="inline-flex items-center gap-1 font-bold text-slate-800">
                                      <span>{currentCount}</span>
                                      <span className="text-slate-400">+</span>
                                      <span className="bg-amber-100 text-amber-800 border border-amber-300 px-1.5 rounded font-black">
                                        {prevCount}
                                      </span>
                                      <span className="text-slate-500 font-semibold">({totalCount})</span>
                                    </span>
                                  );
                                })()}
                              </td>
                              <td className="py-2.5 px-2.5 align-middle text-right font-mono font-black text-blue-600 tabular-nums whitespace-nowrap">
                                {formatINR(bill.totalAmount)}
                              </td>
                              <td className="py-2.5 px-2.5 align-middle text-right font-mono font-semibold tabular-nums whitespace-nowrap">
                                {(() => {
                                  const prev = bill.previousBalance ?? 0;
                                  if (prev > 0) {
                                    return (
                                      <span className="text-red-600">
                                        +₹{prev.toLocaleString('en-IN')}
                                      </span>
                                    );
                                  }
                                  if (prev < 0) {
                                    return (
                                      <span className="text-emerald-700">
                                        -₹{Math.abs(prev).toLocaleString('en-IN')} Cr
                                      </span>
                                    );
                                  }
                                  return <span className="text-slate-400">N/A</span>;
                                })()}
                              </td>
                              <td className="py-2.5 px-2.5 align-middle text-right font-mono font-black tabular-nums whitespace-nowrap">
                                {(() => {
                                  const payable = (bill.previousBalance ?? 0) + bill.totalAmount;
                                  if (payable < 0) {
                                    return (
                                      <span className="text-emerald-700">
                                        -₹{Math.abs(payable).toLocaleString('en-IN')} Cr
                                      </span>
                                    );
                                  }
                                  return (
                                    <span className={payable > 0 ? 'text-red-600' : 'text-slate-400'}>
                                      {formatINR(payable)}
                                    </span>
                                  );
                                })()}
                              </td>
                              <td className="py-2.5 px-2.5 align-middle text-right font-mono font-bold tabular-nums whitespace-nowrap">
                                {bill.paymentReceived <= 0 ? (
                                  <span className="font-sans text-[11px] font-semibold text-slate-400">
                                    {isGu ? 'ચૂકવેલ નથી' : 'Not Paid'}
                                  </span>
                                ) : (
                                  <span className="text-emerald-700">{formatINR(bill.paymentReceived)}</span>
                                )}
                              </td>
                              <td className="py-2.5 px-1.5 align-middle text-center font-mono font-bold tabular-nums whitespace-nowrap">
                                <span
                                  className={`inline-block px-1.5 py-0.5 rounded text-[10px] ${rowIdx === 0 ? 'border-2 font-black shadow-2xs ring-2' : 'border'} ${entry.runningBalance > 0
                                    ? `text-red-700 bg-red-50 ${rowIdx === 0 ? 'border-red-400 ring-red-200/80' : 'border-red-200'}`
                                    : entry.runningBalance < 0
                                      ? `text-emerald-800 bg-emerald-50 ${rowIdx === 0 ? 'border-emerald-400 ring-emerald-200/80' : 'border-emerald-200'}`
                                      : `text-slate-700 bg-slate-100 ${rowIdx === 0 ? 'border-slate-400 ring-slate-200/80' : 'border-slate-200'}`
                                    }`}
                                >
                                  {entry.runningBalance > 0
                                    ? `${formatINR(entry.runningBalance)} ${isGu ? 'બાકી' : 'Due'}`
                                    : entry.runningBalance < 0
                                      ? `${formatINR(Math.abs(entry.runningBalance))} Cr`
                                      : (isGu ? '✓ ક્લિયર' : '✓ Clear')}
                                </span>
                              </td>
                              <td className="py-2.5 px-1 align-middle text-center">
                                {(bill.status === 'PAID' || bill.paymentReceived >= (bill.previousBalance ?? 0) + bill.totalAmount) && entry.runningBalance <= 0 && bill.finalBalance <= 0 ? (
                                  <span className="inline-block px-1.5 py-0.5 rounded text-[9.5px] font-black uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    {isGu ? '✓ સંપૂર્ણ ચૂકવેલ છે' : '✓ FULLY PAID'}
                                  </span>
                                ) : bill.status === 'PARTIAL' || (bill.status === 'PAID' && bill.finalBalance > 0 && bill.paymentReceived > 0) ? (
                                  <span className="inline-block px-1.5 py-0.5 rounded text-[9.5px] font-black uppercase bg-amber-50 text-amber-800 border border-amber-200">
                                    PARTIAL
                                  </span>
                                ) : (
                                  <span className="text-slate-300 text-xs">—</span>
                                )}
                                {bill.settledAtIso && (bill.paymentReceived > 0 || bill.status === 'PARTIAL' || bill.status === 'PAID') && (
                                  <span className={`block text-[8.5px] font-bold mt-0.5 leading-tight font-mono ${bill.status === 'PARTIAL' || bill.finalBalance > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                                    {(() => {
                                      const [d, rest] = formatPortalDateTimeDay(bill.settledAtIso, isGu).split(', ');
                                      return `${d}${rest ? `, ${rest}` : ''}`;
                                    })()}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-1.5 align-middle text-[10.5px] text-slate-600 break-words">
                                {bill.notes ? bill.notes : <span className="text-slate-400">N/A</span>}
                              </td>
                              <td className="py-2.5 px-2 align-middle text-center">
                                <div className="inline-flex items-center justify-center gap-1 flex-wrap">
                                  {bill.items.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => toggleBillItems(bill.id)}
                                      className="inline-flex items-center gap-1 px-2 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-700 cursor-pointer whitespace-nowrap"
                                    >
                                      <span>{isGu ? 'વસ્તુઓ' : 'Items'}</span>
                                      {isExpanded ? (
                                        <ChevronUp className="w-3.5 h-3.5" />
                                      ) : (
                                        <ChevronDown className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                  )}
                                  {bill.items.length > 0 && (
                                    <button
                                      type="button"
                                      disabled={downloadingBillId === bill.id}
                                      onClick={() => handleDownloadBillImage(bill)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[10.5px] font-bold shadow-2xs transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                                    >
                                      {downloadingBillId === bill.id ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Download className="w-3 h-3" />
                                      )}
                                      <span>{isGu ? 'ડાઉનલોડ' : 'Download'}</span>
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
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-purple-700 bg-purple-600 hover:bg-purple-700 text-white shadow-xs text-[11px] font-bold cursor-pointer whitespace-nowrap transition-colors"
                                      title={isGu ? 'બિલ જુઓ / ડાઉનલોડ કરો' : 'View / Download Bill'}
                                    >
                                      <ImageIcon className="w-3.5 h-3.5" />
                                      <span>{isGu ? 'બિલ જુઓ' : 'View Bill'}</span>
                                    </button>
                                  )}
                                  {bill.items.length === 0 && !bill.attachmentUrl && (
                                    <span className="text-slate-300 font-mono text-xs">—</span>
                                  )}
                                </div>
                              </td>
                            </tr>
                            {isExpanded && bill.items.length > 0 && (
                              <tr>
                                <td colSpan={13} className="bg-slate-50/80 px-6 py-3 border-t border-slate-100">
                                  <table className="w-full text-left border-collapse text-xs">
                                    <thead>
                                      <tr className="border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                                        <th className="py-1.5 pr-2">{isGu ? 'પ્રોડક્ટ' : 'Product'}</th>
                                        <th className="py-1.5 px-2 text-center">{isGu ? 'જથ્થો' : 'Qty'}</th>
                                        <th className="py-1.5 px-2 text-right">{isGu ? 'ભાવ' : 'Rate'}</th>
                                        <th className="py-1.5 pl-2 text-right">{isGu ? 'કુલ' : 'Total'}</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200/70">
                                      {bill.items.map((item) => (
                                        <tr key={item.id}>
                                          <td className="py-2 pr-2">
                                            <p className="font-bold text-slate-900">
                                              {isGu && item.productNameGu ? item.productNameGu : item.productName}
                                            </p>
                                            {item.variantName && (
                                              <p className="text-[11px] text-slate-500">
                                                {isGu && item.variantNameGu ? item.variantNameGu : item.variantName}
                                              </p>
                                            )}
                                          </td>
                                          <td className="py-2 px-2 text-center font-semibold text-slate-700">
                                            {item.quantity}
                                          </td>
                                          <td className="py-2 px-2 text-right font-mono text-slate-700">
                                            {formatINR(item.unitPrice)}
                                          </td>
                                          <td className="py-2 pl-2 text-right font-mono font-bold text-slate-900">
                                            {formatINR(item.totalPrice)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      });
                    })()}
                  </tbody>
                  <tfoot className="bg-slate-100 border-t-2 border-slate-300 text-xs font-black text-slate-900">
                    <tr>
                      <td colSpan={6} className="py-3 px-3 text-right uppercase tracking-wider text-[11px] text-slate-700">
                        {isGu ? 'કુલ હિસાબ (Total Matrix):' : 'Total Matrix:'}
                      </td>
                      <td className="py-3 px-1.5 text-right font-mono text-slate-950 whitespace-nowrap">
                        {formatINR(totals.totalBilled)}
                      </td>
                      <td className="py-3 px-1.5 text-right font-mono text-slate-400">—</td>
                      <td className="py-3 px-1.5 text-right font-mono text-slate-400">—</td>
                      <td className="py-3 px-1.5 text-right font-mono text-emerald-800 whitespace-nowrap">
                        {formatINR(totals.totalPaid)}
                      </td>
                      <td
                        className={`py-3 px-1.5 text-right font-mono whitespace-nowrap ${totals.totalDue > 0 ? 'text-rose-700' : 'text-emerald-800'
                          }`}
                      >
                        {totals.totalDue > 0
                          ? `${formatINR(totals.totalDue)} ${isGu ? 'બાકી' : 'Due'}`
                          : totals.totalCredit > 0
                            ? `${formatINR(totals.totalCredit)} ${isGu ? 'જમા' : 'Cr'}`
                            : formatINR(0)}
                      </td>
                      <td className="py-3 px-2 text-right text-slate-400">—</td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Mobile Column-Wise Cards */}
              <div className="md:hidden space-y-2.5">
                {groupedStatementRows.map((group) => (
                  <section key={group.key} className="overflow-hidden rounded-2xl border-2 border-blue-400 bg-white shadow-sm">
                    <div className="flex items-center justify-between gap-3 border-b border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-slate-800">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-300 bg-white text-base font-black text-blue-700 shadow-2xs">{statementDateParts(group.key).day}</span>
                        <div className="flex min-w-0 items-baseline gap-1.5">
                          <span className="font-mono text-sm font-black tabular-nums text-slate-900">{statementDateParts(group.key).day}/{statementDateParts(group.key).month}/{statementDateParts(group.key).year}</span>
                          <span className="truncate text-[11px] font-semibold text-slate-600">· {statementDateParts(group.key).weekday}</span>
                        </div>
                      </div>
                      <span className="rounded-md border border-blue-300 bg-white px-2.5 py-1 text-[10px] font-extrabold text-blue-700">{group.rows.length} {isGu ? 'એન્ટ્રી' : group.rows.length === 1 ? 'entry' : 'entries'}</span>
                    </div>
                    <div className="space-y-2.5 p-2.5 bg-blue-50/30">
                      {group.rows.map((entry) => {
                        if (entry.kind === 'PAYMENT') {
                          const p = entry.payment;
                          return (
                            <div
                              key={entry.id}
                              className="rounded-2xl border-2 border-emerald-400 bg-white shadow-2xs overflow-hidden p-3.5 space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 font-mono text-[10px] font-black shrink-0">
                                      #{filteredStatementRows.findIndex((r) => r.id === entry.id) + 1}
                                    </span>
                                    <p className="text-[11px] font-bold text-slate-800 font-mono truncate">
                                      {formatPortalDateTimeDay(p.paymentDateIso, isGu)} • {p.paymentMethod}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1.5 flex-wrap mt-1">
                                    <span className="px-1.5 py-0.5 rounded text-[9px] font-black uppercase bg-emerald-700 text-white border border-emerald-800 shrink-0">PAY</span>
                                    <span className="font-mono font-extrabold text-xs text-emerald-950 break-all">
                                      {generateAutoBillNumber(p.paymentDateIso, 'PAYMENT')}
                                    </span>
                                  </div>
                                  <p className="text-[11px] text-slate-700 mt-0.5">
                                    <span className="font-semibold text-slate-400">{isGu ? 'નોંધ:' : 'Note:'}</span>{' '}
                                    {p.notes ? p.notes : <span className="text-slate-400">N/A</span>}
                                  </p>
                                </div>
                              </div>

                              {(() => {
                                const prev = entry.runningBalance + p.amount;
                                return (
                                  <div className="space-y-1.5">
                                    <div className="grid grid-cols-3 gap-1 rounded-lg border-2 border-red-300 bg-red-50/40 p-1.5 text-center shadow-2xs">
                                      <div>
                                        <span className="block text-[9px] font-bold uppercase text-slate-400">
                                          {isGu ? 'બિલ રકમ' : 'Bill Amt'}
                                        </span>
                                        <span className="font-mono text-xs font-bold text-slate-400 mt-0.5 block">
                                          —
                                        </span>
                                      </div>
                                      <div className="border-x border-slate-200/80 px-1">
                                        <span className="block text-[9px] font-bold uppercase text-slate-400">
                                          {isGu ? 'પાછળની બાકી/જમા' : 'Prev Due/Adv'}
                                        </span>
                                        <span
                                          className={`font-mono text-xs font-extrabold mt-0.5 block ${prev > 0
                                              ? 'text-rose-600'
                                              : prev < 0
                                                ? 'text-emerald-700'
                                                : 'text-slate-500'
                                            }`}
                                        >
                                          {prev > 0
                                            ? `${formatINR(prev)} ${isGu ? 'બાકી' : 'Due'}`
                                            : prev < 0
                                              ? `${formatINR(Math.abs(prev))} ${isGu ? 'જમા' : 'Cr'}`
                                              : 'N/A'}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="block text-[9px] font-bold uppercase text-slate-400">
                                          {isGu ? 'કુલ ચૂકવવાના પૈસા' : 'Final Payable'}
                                        </span>
                                        <span
                                          className={`font-mono text-xs font-extrabold mt-0.5 block ${prev > 0 ? 'text-rose-600' : 'text-emerald-700'
                                            }`}
                                        >
                                          {prev < 0
                                            ? `${formatINR(Math.abs(prev))} ${isGu ? 'જમા' : 'Cr'}`
                                            : formatINR(prev)}
                                        </span>
                                      </div>
                                    </div>

                                    <div className="grid grid-cols-3 gap-1 rounded-lg border-2 border-emerald-400 bg-emerald-50/30 p-1.5 text-center shadow-2xs">
                                      <div>
                                        <span className="block text-[9px] font-bold uppercase text-emerald-800">
                                          {isGu ? 'ચૂકવેલ' : 'Payment'}
                                        </span>
                                        <span className="font-mono text-xs font-black text-emerald-900 mt-0.5 block">
                                          {formatINR(p.amount)}
                                        </span>
                                      </div>
                                      <div className="border-x border-slate-200 px-1">
                                        <span className="block text-[9px] font-bold uppercase text-slate-500">
                                          {isGu ? 'ચુકવણી તારીખ' : 'Paid At'}
                                        </span>
                                        <span className="font-mono text-[10px] font-bold text-emerald-700 mt-0.5 block leading-tight">
                                          {new Intl.DateTimeFormat('en-GB', {
                                            timeZone: 'Asia/Kolkata',
                                            day: '2-digit',
                                            month: '2-digit',
                                            year: 'numeric',
                                          }).format(new Date(p.paymentDateIso))}
                                        </span>
                                      </div>
                                      <div>
                                        <span className="block text-[9px] font-bold uppercase text-slate-400">
                                          {isGu ? 'કુલ બાકી' : 'Net Balance'}
                                        </span>
                                        <span
                                          className={`font-mono text-xs font-extrabold mt-0.5 block ${entry.runningBalance > 0
                                              ? 'text-rose-600'
                                              : entry.runningBalance < 0
                                                ? 'text-emerald-700'
                                                : 'text-slate-700'
                                            }`}
                                        >
                                          {entry.runningBalance > 0
                                            ? `${formatINR(entry.runningBalance)} ${isGu ? 'બાકી' : 'Due'}`
                                            : entry.runningBalance < 0
                                              ? `${formatINR(Math.abs(entry.runningBalance))} ${isGu ? 'જમા' : 'Cr'}`
                                              : (isGu ? '✓ સંપૂર્ણ ચૂકવેલ છે' : '✓ Fully Paid')}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })()}
                            </div>
                          );
                        }

                        const bill = entry.bill;
                        const isExpanded = Boolean(expandedBillIds[bill.id]);
                        return (
                          <div
                            key={bill.id}
                            className={`rounded-2xl border-2 shadow-2xs overflow-hidden ${bill.isInvoice
                              ? 'border-purple-400 bg-purple-50/25'
                              : 'border-red-400 bg-white'
                              }`}
                          >
                            <div className="p-3.5 space-y-2.5">
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-black shrink-0 ${bill.isInvoice
                                          ? 'bg-purple-50 text-purple-700 border-purple-200'
                                          : 'bg-red-50 text-red-700 border-red-200'
                                        }`}
                                    >
                                      #{filteredStatementRows.findIndex((r) => r.id === entry.id) + 1}
                                    </span>
                                    <span className="text-[11px] font-bold text-slate-800 font-mono truncate">
                                      {formatPortalDateTimeDay(bill.billDateIso, isGu)}
                                    </span>
                                  </div>
                                  {bill.items.length > 0 && (() => {
                                    const prevCount = bill.items.filter((i) => i.isPreviousPurchase).length;
                                    const totalCount = bill.items.length;
                                    const currentCount = totalCount - prevCount;
                                    if (prevCount === 0) {
                                      return (
                                        <span className="text-[10.5px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded shrink-0">
                                          {totalCount} {isGu ? 'આઇટમ્સ' : 'items'}
                                        </span>
                                      );
                                    }
                                    return (
                                      <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded shrink-0">
                                        <span>{currentCount}</span>
                                        <span className="text-slate-400">+</span>
                                        <span className="bg-amber-100 text-amber-800 border border-amber-300 px-1 rounded font-black text-[10px]">
                                          {prevCount}
                                        </span>
                                        <span className="text-slate-500 font-semibold">({totalCount})</span>
                                      </span>
                                    );
                                  })()}
                                </div>
                                <div className="text-[11.5px] font-bold text-slate-800 font-mono flex items-center flex-wrap gap-1.5">
                                  <span className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase shrink-0 font-sans ${bill.isInvoice ? 'bg-violet-700 text-white' : 'bg-red-600 text-white'}`}>
                                    {bill.isInvoice ? 'INVOICE' : 'BILL'}
                                  </span>
                                  <span className="font-mono font-extrabold text-xs text-slate-900 break-all">
                                    #{bill.billNumber}
                                  </span>
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                <div className="grid grid-cols-3 gap-1 rounded-lg border-2 border-red-300 bg-red-50/40 p-1.5 text-center shadow-2xs">
                                  <div>
                                    <span className="block text-[9px] font-bold uppercase text-slate-400">
                                      {isGu ? 'બિલ રકમ' : 'Bill Amt'}
                                    </span>
                                    <span className="font-mono text-xs font-extrabold text-blue-700 mt-0.5 block">
                                      {formatINR(bill.totalAmount)}
                                    </span>
                                  </div>
                                  <div className="border-x border-slate-200/80 px-1">
                                    <span className="block text-[9px] font-bold uppercase text-slate-400">
                                      {isGu ? 'પાછળની બાકી/જમા' : 'Prev Due/Adv'}
                                    </span>
                                    <span
                                      className={`font-mono text-xs font-extrabold mt-1 block ${(bill.previousBalance ?? 0) > 0
                                        ? 'text-rose-600'
                                        : (bill.previousBalance ?? 0) < 0
                                          ? 'text-emerald-700'
                                          : 'text-slate-500'
                                        }`}
                                    >
                                      {(bill.previousBalance ?? 0) > 0
                                        ? `${formatINR(bill.previousBalance)} ${isGu ? 'બાકી' : 'Due'}`
                                        : (bill.previousBalance ?? 0) < 0
                                          ? `${formatINR(Math.abs(bill.previousBalance))} ${isGu ? 'જમા' : 'Cr'}`
                                          : 'N/A'}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="block text-[9px] font-bold uppercase text-slate-400">
                                      {isGu ? 'કુલ ચૂકવવાના પૈસા' : 'Final Payable'}
                                    </span>
                                    {(() => {
                                      const payable = (bill.previousBalance ?? 0) + bill.totalAmount;
                                      return (
                                        <span
                                          className={`font-mono text-xs font-extrabold mt-0.5 block ${payable > 0 ? 'text-rose-600' : 'text-emerald-700'
                                            }`}
                                        >
                                          {payable < 0
                                            ? `${formatINR(Math.abs(payable))} ${isGu ? 'જમા' : 'Cr'}`
                                            : formatINR(payable)}
                                        </span>
                                      );
                                    })()}
                                  </div>
                                </div>

                                <div className="grid grid-cols-3 gap-1 rounded-lg border-2 border-emerald-400 bg-emerald-50/30 p-1.5 text-center shadow-2xs">
                                  <div>
                                    <span className="block text-[9px] font-bold uppercase text-slate-500">
                                      {isGu ? 'ચૂકવેલ' : 'Payment'}
                                    </span>
                                    {bill.paymentReceived <= 0 ? (
                                      <span className="text-[11px] font-semibold text-slate-500 mt-1 block">
                                        {isGu ? 'ચૂકવેલ નથી' : 'Not Paid'}
                                      </span>
                                    ) : (
                                      <span className="font-mono text-xs font-extrabold text-emerald-700 mt-1 block">
                                        {formatINR(bill.paymentReceived)}
                                      </span>
                                    )}
                                  </div>
                                  <div className="border-x border-slate-200 px-1">
                                    <span className="block text-[9px] font-bold uppercase text-slate-500">
                                      {isGu ? 'ચુકવણી તારીખ' : 'Paid At'}
                                    </span>
                                    {bill.paymentReceived > 0 && bill.settledAtIso ? (
                                      <span className="font-mono text-[10px] font-bold text-emerald-700 mt-1 block leading-tight">
                                        {new Intl.DateTimeFormat('en-GB', {
                                          timeZone: 'Asia/Kolkata',
                                          day: '2-digit',
                                          month: '2-digit',
                                          year: 'numeric',
                                        }).format(new Date(bill.settledAtIso))}
                                      </span>
                                    ) : (
                                      <span className="font-mono text-xs font-bold text-slate-400 mt-1 block">-</span>
                                    )}
                                  </div>
                                  <div>
                                    <span className="block text-[9px] font-bold uppercase text-slate-400">
                                      {isGu ? 'કુલ બાકી' : 'Net Balance'}
                                    </span>
                                    <span
                                      className={`font-mono text-xs font-extrabold mt-1 block ${entry.runningBalance > 0
                                        ? 'text-rose-600'
                                        : entry.runningBalance < 0
                                          ? 'text-emerald-700'
                                          : 'text-slate-700'
                                        }`}
                                    >
                                      {entry.runningBalance > 0
                                        ? `${formatINR(entry.runningBalance)} ${isGu ? 'બાકી' : 'Due'}`
                                        : entry.runningBalance < 0
                                          ? `${formatINR(Math.abs(entry.runningBalance))} ${isGu ? 'જમા' : 'Cr'}`
                                          : (isGu ? '✓ સંપૂર્ણ ચૂકવેલ છે' : '✓ Fully Paid')}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center justify-end gap-1.5 flex-wrap pt-0.5">
                                {bill.items.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => toggleBillItems(bill.id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                                  >
                                    <span>{isGu ? 'વસ્તુઓ' : 'Items'}</span>
                                    {isExpanded ? (
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                )}

                                {bill.items.length > 0 && (
                                  <button
                                    type="button"
                                    disabled={downloadingBillId === bill.id}
                                    onClick={() => handleDownloadBillImage(bill)}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
                                  >
                                    {downloadingBillId === bill.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <Download className="w-3.5 h-3.5" />
                                    )}
                                    <span>{isGu ? 'બિલ ડાઉનલોડ' : 'Download Bill'}</span>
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
                                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-purple-700 bg-purple-600 hover:bg-purple-700 text-white shadow-xs text-xs font-bold cursor-pointer transition-colors"
                                  >
                                    <ImageIcon className="w-3.5 h-3.5" />
                                    <span>{isGu ? 'બિલ જુઓ' : 'View Bill'}</span>
                                  </button>
                                )}
                              </div>
                            </div>

                            {isExpanded && bill.items.length > 0 && (
                              <div className="border-t border-slate-100 bg-slate-50/70 px-3.5 py-3">
                                <div className="overflow-x-auto">
                                  <table className="w-full text-left border-collapse text-xs">
                                    <thead>
                                      <tr className="border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                                        <th className="py-1.5 pr-2">{isGu ? 'પ્રોડક્ટ' : 'Product'}</th>
                                        <th className="py-1.5 px-2 text-center">{isGu ? 'જથ્થો' : 'Qty'}</th>
                                        <th className="py-1.5 px-2 text-right">{isGu ? 'ભાવ' : 'Rate'}</th>
                                        <th className="py-1.5 pl-2 text-right">{isGu ? 'કુલ' : 'Total'}</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200/70">
                                      {bill.items.map((item) => (
                                        <tr key={item.id}>
                                          <td className="py-2 pr-2">
                                            <p className="font-bold text-slate-900">
                                              {isGu && item.productNameGu ? item.productNameGu : item.productName}
                                            </p>
                                            {item.variantName && (
                                              <p className="text-[11px] text-slate-500">
                                                {isGu && item.variantNameGu ? item.variantNameGu : item.variantName}
                                              </p>
                                            )}
                                          </td>
                                          <td className="py-2 px-2 text-center font-semibold text-slate-700">
                                            {item.quantity}
                                          </td>
                                          <td className="py-2 px-2 text-right font-mono text-slate-700">
                                            {formatINR(item.unitPrice)}
                                          </td>
                                          <td className="py-2 pl-2 text-right font-mono font-bold text-slate-900">
                                            {formatINR(item.totalPrice)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bill Photo Lightbox Modal (Preview + Direct Download) */}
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
                  <span>{isGu ? 'ડાઉનલોડ' : 'Download'}</span>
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
      {/* Custom Calendar Range Picker Modal */}
      <DateRangeCalendarModal
        isOpen={isCalendarModalOpen}
        onClose={() => setIsCalendarModalOpen(false)}
        fromDate={customFrom}
        toDate={customTo}
        isGu={isGu}
        onApply={(from, to) => {
          setCustomFrom(from);
          setCustomTo(to);
          if (!from && !to) {
            setDateFilter('all');
          } else {
            setDateFilter('custom');
          }
        }}
      />
    </div>
  );
}
