'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Phone,
  MessageCircle,
  MapPin,
  Edit3,
  PlusCircle,
  MinusCircle,
  FileText,
  CheckCircle2,
  AlertCircle,
  CreditCard,
  ReceiptText,
  Copy,
  Check,
} from 'lucide-react';
import { toast } from 'sonner';
import EditCustomerModal from './EditCustomerModal';
import IncreaseDueModal from './IncreaseDueModal';
import DecreaseDueModal from './DecreaseDueModal';
import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { getCustomerDisplayName, getCustomerDisplayAddress } from '@/lib/customerDisplay';

interface CustomerDetailHeaderProps {
  customer: {
    id: string;
    name: string;
    nameGu?: string | null;
    phone: string;
    address: string | null;
    addressGu?: string | null;
    gstNumber?: string | null;
    portalShareToken?: string | null;
    notes: string | null;
    createdAt: string | Date;
  };
  metrics: {
    totalDue: number;
    totalJama?: number;
    totalBilled: number;
    totalPaid: number;
    totalBillsCount: number;
    pendingBillsCount: number;
  };
  pendingBillsOptions: {
    id: string;
    billNumber: string;
    totalAmount: number;
    remainingDue: number;
    billDate: string;
  }[];
  children?: React.ReactNode;
}

export default function CustomerDetailHeader({
  customer,
  metrics,
  pendingBillsOptions,
  children,
}: CustomerDetailHeaderProps) {
  const { lang } = useLanguage();
  const shop = useShopSettings();
  const isGu = lang === 'gu';
  const displayName = getCustomerDisplayName(customer, isGu ? 'gu' : 'en');
  const displayAddress = getCustomerDisplayAddress(customer, isGu ? 'gu' : 'en');
  const avatarLetters = (customer.name || displayName).slice(0, 1).toUpperCase();

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isIncreaseDueOpen, setIsIncreaseDueOpen] = useState(false);
  const [isDecreaseDueOpen, setIsDecreaseDueOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyLink = () => {
    if (!customer.portalShareToken || typeof window === 'undefined') return;
    const url = `${window.location.origin}/my-bills/${customer.portalShareToken}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    toast.success(isGu ? 'શેર લિંક કોપી થઈ ગઈ!' : 'Portal link copied!');
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const cleanPhone = customer.phone.replace(/[^0-9]/g, '');
  const waPhone = cleanPhone.startsWith('91') ? cleanPhone : `91${cleanPhone}`;
  const totalJama = metrics.totalJama || 0;
  const hasDue = metrics.totalDue > 0;

  return (
    <div className="space-y-4 sm:space-y-5 font-sans relative">
      {/* Top navigation row */}
      <div className="flex items-center justify-between">
        <Link
          href="/owner/customers"
          className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-blue-600 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{isGu ? 'ગ્રાહકો પર પાછા જાઓ' : 'Back to Customers'}</span>
        </Link>

        <button
          type="button"
          onClick={() => setIsEditOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-all shadow-2xs cursor-pointer"
        >
          <Edit3 className="h-3.5 w-3.5 text-slate-500" />
          <span>{isGu ? 'પ્રોફાઇલ સુધારો' : 'Edit Profile'}</span>
        </button>
      </div>

      {/* MOBILE STICKY HEADER (< sm): Compact single-strip summary & quick actions */}
      <div className="sticky top-14 z-30 sm:hidden -mx-3 px-3 pt-1 pb-1">
        <div className="bg-white/95 backdrop-blur-md rounded-xl border border-slate-300 shadow-md p-2 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-sm font-extrabold text-slate-900 truncate min-w-0">
                {displayName}
              </span>
              <a
                href={`tel:${customer.phone}`}
                title={`Call ${customer.phone}`}
                className="p-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 flex items-center justify-center shrink-0"
              >
                <Phone className="h-3.5 w-3.5" />
              </a>
              {customer.portalShareToken && (
                <button
                  type="button"
                  onClick={handleCopyLink}
                  title={isGu ? 'પોર્ટલ લિંક કોપી કરો' : 'Copy Portal Link'}
                  className="p-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setIsIncreaseDueOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs active:scale-95 cursor-pointer"
              >
                <PlusCircle className="h-3 w-3 shrink-0" />
                <span>{isGu ? 'બિલ' : 'Bill'}</span>
              </button>
              <button
                type="button"
                onClick={() => setIsDecreaseDueOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-xs active:scale-95 cursor-pointer"
              >
                <MinusCircle className="h-3 w-3 shrink-0" />
                <span>{isGu ? 'ચુકવણી' : 'Pay'}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between gap-1 text-[10px] font-mono font-extrabold pt-1 border-t border-slate-100">
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-900 whitespace-nowrap">
              <span className="font-sans text-[9px] font-bold uppercase text-blue-700">
                {isGu ? 'ખરીદી' : 'Billed'}
              </span>
              <span>₹{metrics.totalBilled.toLocaleString('en-IN')}</span>
            </span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-300 text-emerald-900 whitespace-nowrap">
              <span className="font-sans text-[9px] font-bold uppercase text-emerald-800">
                {isGu ? 'ચૂકવેલ' : 'Paid'}
              </span>
              <span>₹{metrics.totalPaid.toLocaleString('en-IN')}</span>
            </span>
            {hasDue ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-50 border border-rose-300 text-rose-800 whitespace-nowrap">
                <span className="font-sans text-[9px] font-bold uppercase text-rose-800">
                  {isGu ? 'બાકી' : 'Due'}
                </span>
                <span>₹{metrics.totalDue.toLocaleString('en-IN')}</span>
              </span>
            ) : totalJama > 0 ? (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-300 text-emerald-900 whitespace-nowrap">
                <span className="font-sans text-[9px] font-bold uppercase text-emerald-800">
                  {isGu ? 'જમા' : 'Cr'}
                </span>
                <span>+₹{totalJama.toLocaleString('en-IN')}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 whitespace-nowrap">
                {isGu ? '✓ ક્લિયર' : '✓ Clear'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Main Header Card (Tablet/Desktop >= sm; mobile uses the compact sticky bar above) */}
      <div className="hidden sm:block sm:sticky sm:top-14 lg:top-16 z-20 bg-transparent pointer-events-none pt-1.5 pb-1 -mx-3 px-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 transition-all">
        <div className="pointer-events-auto bg-white/95 backdrop-blur-md rounded-2xl border border-slate-300 shadow-md hover:shadow-lg transition-all p-3 sm:p-4 lg:px-5 lg:py-2.5">

          {/* MOBILE VIEW (< sm): Full Card in normal flow */}
          <div className="flex sm:hidden flex-col gap-2.5">
              {/* Row 1: Avatar + Full Name + Call & WhatsApp */}
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="h-9 w-9 rounded-xl bg-blue-100 border border-blue-200 flex items-center justify-center text-blue-700 font-black text-sm shrink-0">
                    {avatarLetters}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-extrabold text-slate-900 leading-tight">
                      {displayName}
                    </h2>
                    <p className="text-[11px] text-slate-500 font-mono font-medium">
                      {customer.phone}
                      {displayAddress && (
                        <span className="ml-1.5 text-slate-400 font-sans">
                          • {displayAddress}
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                {/* Quick Contact Icons */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {customer.portalShareToken && (
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      title={isGu ? 'પોર્ટલ લિંક કોપી કરો' : 'Copy Portal Link'}
                      className="p-2 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 transition-colors flex items-center justify-center cursor-pointer"
                    >
                      {copiedLink ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
                    </button>
                  )}
                  <a
                    href={`tel:${customer.phone}`}
                    title={`Call ${customer.phone}`}
                    className="p-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200 transition-colors flex items-center justify-center"
                  >
                    <Phone className="h-4 w-4" />
                  </a>
                  <a
                    href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                      `Hello ${customer.name}, greeting from ${shop.shopNameEn}. Your current outstanding balance is ₹${metrics.totalDue.toLocaleString('en-IN')}.`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="WhatsApp"
                    className="p-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 transition-colors flex items-center justify-center"
                  >
                    <MessageCircle className="h-4 w-4" />
                  </a>
                </div>
              </div>

              {/* Row 2: Status Badges (1. Total Debt, 2. Total Paid, 3. Total Due, 4. Total Credit) */}
              <div className="flex items-center gap-1.5 flex-wrap pt-1 border-t border-slate-100">
                {/* 1. Total Debt */}
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-purple-50 px-2.5 py-1 text-xs font-black text-purple-900 border border-purple-200 shadow-2xs whitespace-nowrap">
                  <ReceiptText className="h-3.5 w-3.5 text-purple-600" />
                  <span>{isGu ? 'કુલ ખરીદી:' : 'Total Billed:'} ₹{metrics.totalBilled.toLocaleString('en-IN')}</span>
                </span>

                {/* 2. Total Paid */}
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-2.5 py-1 text-xs font-black text-emerald-800 border border-emerald-200 shadow-2xs whitespace-nowrap">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>{isGu ? 'ચૂકવેલ રકમ:' : 'Amount Paid:'} ₹{metrics.totalPaid.toLocaleString('en-IN')}</span>
                </span>

                {/* 3. Total Due */}
                <span className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-black border shadow-2xs whitespace-nowrap ${hasDue ? 'bg-red-50 text-red-600 border-red-200' : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}>
                  <AlertCircle className={`h-3.5 w-3.5 ${hasDue ? 'text-red-600' : 'text-slate-500'}`} />
                  <span>{isGu ? 'કુલ બાકી:' : 'Total Due:'} ₹{metrics.totalDue.toLocaleString('en-IN')}</span>
                </span>

                {/* 4. Total Credit */}
                <span className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-black border shadow-2xs whitespace-nowrap ${totalJama > 0 ? 'bg-blue-50 text-blue-800 border-blue-200' : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}>
                  <CreditCard className={`h-3.5 w-3.5 ${totalJama > 0 ? 'text-blue-600' : 'text-slate-400'}`} />
                  <span>{isGu ? 'કુલ જમા:' : 'Total Credit:'} {totalJama > 0 ? `+₹${totalJama.toLocaleString('en-IN')}` : '₹0'}</span>
                </span>
              </div>

              {/* Row 3: Action Buttons (Add Bill, Payment) */}
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsIncreaseDueOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700 transition-all shadow-xs active:scale-95 cursor-pointer w-full"
                >
                  <PlusCircle className="h-4 w-4 shrink-0" />
                  <span>{isGu ? 'બિલ ઉમેરો' : 'Add Bill'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsDecreaseDueOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition-all shadow-xs active:scale-95 cursor-pointer w-full"
                >
                  <MinusCircle className="h-4 w-4 shrink-0" />
                  <span>{isGu ? 'ચુકવણી' : 'Payment'}</span>
                </button>
              </div>
            </div>

          {/* TABLET / DESKTOP VIEW (>= sm): Responsive Squarish Bar */}
          <div className="hidden sm:flex flex-wrap lg:flex-nowrap items-center justify-between gap-3">
            {/* Left: Avatar + Full Name + 4 Metrics Badges */}
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="h-9 w-9 rounded-xl bg-blue-100 border border-blue-200 flex items-center justify-center text-blue-700 font-black text-sm shrink-0">
                {avatarLetters}
              </div>

              <span className="text-base font-extrabold text-slate-900 whitespace-nowrap">
                {displayName}
              </span>

              {/* Status Badges: Total Debt, Total Paid, Total Due, Total Credit */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* 1. Total Debt */}
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-purple-50 px-3 py-1 text-xs font-black text-purple-900 border border-purple-200 shrink-0 whitespace-nowrap shadow-2xs">
                  <ReceiptText className="h-3.5 w-3.5 text-purple-600" />
                  <span>Total Billed: ₹{metrics.totalBilled.toLocaleString('en-IN')}</span>
                </span>

                {/* 2. Total Paid */}
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-50 px-3 py-1 text-xs font-black text-emerald-800 border border-emerald-200 shrink-0 whitespace-nowrap shadow-2xs">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Total Paid: ₹{metrics.totalPaid.toLocaleString('en-IN')}</span>
                </span>

                {/* 3. Total Due */}
                <span className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-black border shrink-0 whitespace-nowrap shadow-2xs ${hasDue ? 'bg-red-50 text-red-600 border-red-200' : 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}>
                  <AlertCircle className={`h-3.5 w-3.5 ${hasDue ? 'text-red-600' : 'text-slate-500'}`} />
                  <span>Total Due: ₹{metrics.totalDue.toLocaleString('en-IN')}</span>
                </span>

                {/* 4. Total Credit */}
                <span className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-black border shrink-0 whitespace-nowrap shadow-2xs ${totalJama > 0 ? 'bg-blue-50 text-blue-800 border-blue-200' : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}>
                  <CreditCard className={`h-3.5 w-3.5 ${totalJama > 0 ? 'text-blue-600' : 'text-slate-400'}`} />
                  <span>Total Credit: {totalJama > 0 ? `+₹${totalJama.toLocaleString('en-IN')}` : '₹0'}</span>
                </span>
              </div>
            </div>

            {/* Right: Phone, WhatsApp, Add Bill, Payment */}
            <div className="flex items-center gap-2 flex-wrap shrink-0">
              <a
                href={`tel:${customer.phone}`}
                title={`Call ${customer.phone}`}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors shrink-0"
              >
                <Phone className="h-3 w-3 text-slate-600" />
                <span>{customer.phone}</span>
              </a>

              <a
                href={`https://wa.me/${waPhone}?text=${encodeURIComponent(
                  `Hello ${customer.name}, greeting from ${shop.shopNameEn}. Your current outstanding balance is ₹${metrics.totalDue.toLocaleString('en-IN')}.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                title="Open WhatsApp"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold border border-emerald-200 transition-colors shrink-0"
              >
                <MessageCircle className="h-3 w-3 text-emerald-600" />
                <span>WhatsApp</span>
              </a>

              <button
                type="button"
                onClick={() => setIsIncreaseDueOpen(true)}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-red-700 transition-all shadow-xs active:scale-95 cursor-pointer shrink-0"
              >
                <PlusCircle className="h-3.5 w-3.5 shrink-0" />
                <span>Add Bill</span>
              </button>

              <button
                type="button"
                onClick={() => setIsDecreaseDueOpen(true)}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 transition-all shadow-xs active:scale-95 cursor-pointer shrink-0"
              >
                <MinusCircle className="h-3.5 w-3.5 shrink-0" />
                <span>Payment</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Page Content / Ledger Table */}
      {children}

      {/* Modals */}
      <EditCustomerModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        customer={customer}
      />

      <IncreaseDueModal
        isOpen={isIncreaseDueOpen}
        onClose={() => setIsIncreaseDueOpen(false)}
        customerId={customer.id}
        customerName={customer.name}
        currentTotalDue={metrics.totalDue}
      />

      <DecreaseDueModal
        isOpen={isDecreaseDueOpen}
        onClose={() => setIsDecreaseDueOpen(false)}
        customerId={customer.id}
        customerName={customer.name}
        currentTotalDue={metrics.totalDue}
        pendingBills={pendingBillsOptions}
      />
    </div>
  );
}
