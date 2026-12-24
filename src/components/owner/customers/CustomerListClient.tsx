'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { 
  Users, 
  IndianRupee, 
  ReceiptText, 
  UserCheck, 
  Search, 
  UserPlus, 
  Phone, 
  MessageCircle, 
  MapPin, 
  ChevronRight, 
  AlertCircle, 
  CheckCircle2, 
  Clock,
  Edit3,
  Loader2,
  X,
  FileSpreadsheet,
  Copy,
  Check,
  Trash2
} from 'lucide-react';
import AddCustomerModal from './AddCustomerModal';
import EditCustomerModal from './EditCustomerModal';
import CustomerReportModal from './CustomerReportModal';
import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { formatDateWithDay } from '@/lib/dateFormat';
import { getCustomerDisplayName, getCustomerDisplayAddress } from '@/lib/customerDisplay';
import { toggleCustomerPortalAction } from '@/lib/customerPortalActions';
import { deleteCustomer } from '@/lib/customerActions';
import { toast } from 'sonner';

export interface CustomerSummary {
  id: string;
  name: string;
  nameGu?: string | null;
  phone: string;
  address: string | null;
  addressGu?: string | null;
  notes: string | null;
  createdAt: string | Date;
  totalDue: number;
  totalJama?: number;
  totalBilled: number;
  totalPaid: number;
  totalBillsCount: number;
  pendingBillsCount: number;
  recentBillDate: string | Date | null;
  recentBillAmount: number | null;
  portalEnabled?: boolean;
  portalPinPlain?: string | null;
  portalShareToken?: string | null;
}

interface CustomerListClientProps {
  initialCustomers: CustomerSummary[];
  defaultReportDates?: {
    lastMonthFrom: string;
    lastMonthTo: string;
    thisMonthFrom: string;
    today: string;
  };
}

export default function CustomerListClient({
  initialCustomers,
  defaultReportDates,
}: CustomerListClientProps) {
  const router = useRouter();
  const { lang } = useLanguage();
  const shop = useShopSettings();
  const isGu = lang === 'gu';
  const [navigatingCustomerId, setNavigatingCustomerId] = useState<string | null>(null);
  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('add') === '1') {
      setIsAddCustomerOpen(true);
    }
  }, []);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerSummary | null>(null);
  const [deletingCustomer, setDeletingCustomer] = useState<CustomerSummary | null>(null);
  const [isDeletingCustomer, setIsDeletingCustomer] = useState(false);
  const [deletedCustomerIds, setDeletedCustomerIds] = useState<Set<string>>(() => new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [tabFilter, setTabFilter] = useState<'all' | 'due' | 'cleared'>('all');
  const [sortBy, setSortBy] = useState<'due_desc' | 'name_asc' | 'recent'>('due_desc');
  const [localPortalEnabled, setLocalPortalEnabled] = useState<Record<string, boolean>>({});
  const [localShareTokens, setLocalShareTokens] = useState<Record<string, string>>({});
  const [copiedCustomerId, setCopiedCustomerId] = useState<string | null>(null);

  const handleToggleCustomerPortal = async (
    e: React.MouseEvent,
    customer: CustomerSummary,
    currentEnabled: boolean
  ) => {
    e.stopPropagation();
    const nextEnabled = !currentEnabled;
    setLocalPortalEnabled((prev) => ({ ...prev, [customer.id]: nextEnabled }));
    toast.success(
      `${customer.name}: Portal ${nextEnabled ? 'turned ON' : 'turned OFF'}`
    );

    try {
      const res = await toggleCustomerPortalAction(customer.id, nextEnabled);
      if (!res.success) {
        setLocalPortalEnabled((prev) => ({ ...prev, [customer.id]: currentEnabled }));
        toast.error(res.error || 'Failed to update portal access');
      } else if (res.portalShareToken) {
        const token = res.portalShareToken;
        setLocalShareTokens((prev) => ({ ...prev, [customer.id]: token }));
      }
    } catch {
      setLocalPortalEnabled((prev) => ({ ...prev, [customer.id]: currentEnabled }));
      toast.error('Failed to update portal access');
    }
  };

  const handleCopyCardShareLink = (
    e: React.MouseEvent,
    customerId: string,
    token: string,
    customerName: string
  ) => {
    e.stopPropagation();
    const url = `${window.location.origin}/my-bills/${token}`;
    navigator.clipboard.writeText(url);
    setCopiedCustomerId(customerId);
    toast.success(`Share link copied for ${customerName}`);
    setTimeout(() => {
      setCopiedCustomerId((prev) => (prev === customerId ? null : prev));
    }, 1800);
  };

  const handleCustomerClick = (customerId: string) => {
    if (navigatingCustomerId) return; // Prevent duplicate navigation requests on touch
    setNavigatingCustomerId(customerId);
    router.push(`/owner/customers/${customerId}`);
  };

  // Compute metrics
  const totalCustomersCount = initialCustomers.length;
  let totalOutstandingDue = 0;
  let totalPendingBills = 0;
  let clearedCustomersCount = 0;
  let totalAdvanceJama = 0;

  initialCustomers.forEach((c) => {
    totalOutstandingDue += c.totalDue;
    totalPendingBills += c.pendingBillsCount;
    if (c.totalJama && c.totalJama > 0) {
      totalAdvanceJama += c.totalJama;
    }
    if (c.totalDue <= 0) {
      clearedCustomersCount++;
    }
  });

  const dueCustomersCount = totalCustomersCount - clearedCustomersCount;

  // Filter & Sort customers
  const filteredCustomers = initialCustomers.filter((customer) => {
    if (deletedCustomerIds.has(customer.id)) return false;
    if (tabFilter === 'due' && customer.totalDue <= 0) return false;
    if (tabFilter === 'cleared' && customer.totalDue > 0) return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName =
        customer.name.toLowerCase().includes(q) ||
        (customer.nameGu ? customer.nameGu.toLowerCase().includes(q) : false);
      const matchPhone = customer.phone.toLowerCase().includes(q);
      const matchAddress =
        (customer.address?.toLowerCase().includes(q) || false) ||
        (customer.addressGu ? customer.addressGu.toLowerCase().includes(q) : false);
      if (!matchName && !matchPhone && !matchAddress) return false;
    }

    return true;
  });

  filteredCustomers.sort((a, b) => {
    if (sortBy === 'due_desc') {
      return b.totalDue - a.totalDue;
    }
    if (sortBy === 'name_asc') {
      return a.name.localeCompare(b.name);
    }
    if (sortBy === 'recent') {
      const dateA = a.recentBillDate ? new Date(a.recentBillDate).getTime() : new Date(a.createdAt).getTime();
      const dateB = b.recentBillDate ? new Date(b.recentBillDate).getTime() : new Date(b.createdAt).getTime();
      return dateB - dateA;
    }
    return 0;
  });

  const formatDate = (dateVal: string | Date | null) => {
    if (!dateVal) return 'No bills yet';
    return formatDateWithDay(dateVal);
  };

  return (
    <div className="space-y-3 sm:space-y-6 font-sans">
      {/* Page Header & Top Metrics Section (Compact on Mobile) */}
      <section className="space-y-2.5 sm:space-y-4">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {defaultReportDates && (
              <button
                type="button"
                onClick={() => setIsReportModalOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-all shadow-2xs active:scale-98 cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-blue-600 shrink-0" />
                <span>Report</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsAddCustomerOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 sm:px-5 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-white hover:bg-blue-700 transition-all shadow-sm active:scale-98 cursor-pointer"
            >
              <UserPlus className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
              <span>Add Customer</span>
            </button>
          </div>
        </div>

        {/* Compact 2x2 on Mobile, 4-col on Desktop */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-1.5 sm:gap-3">
          {/* Total Customers */}
          <div className="rounded-xl border border-slate-200 bg-white p-2 sm:p-3 shadow-2xs transition-all">
            <div className="flex items-center justify-between gap-1.5">
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wide text-slate-500 truncate">Total Customers</p>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <p className="text-base sm:text-xl font-black text-slate-900 font-mono leading-none">{totalCustomersCount}</p>
                  <span className="text-[10px] text-slate-500 font-medium truncate">{dueCustomersCount} due</span>
                </div>
              </div>
              <div className="flex p-1.5 rounded-lg border border-blue-100 bg-blue-50 text-blue-600 shrink-0">
                <Users className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </div>
            </div>
          </div>

          {/* Total Outstanding Due */}
          <div className="rounded-xl border border-red-200 border-b-2 border-b-red-600 bg-red-50/70 p-2 sm:p-3 shadow-2xs transition-all">
            <div className="flex items-center justify-between gap-1.5">
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wide text-red-700 truncate">Total Due</p>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <p className="text-base sm:text-xl font-black text-red-600 font-mono leading-none truncate">
                    ₹{totalOutstandingDue.toLocaleString('en-IN')}
                  </p>
                  <span className="text-[10px] text-red-700 font-semibold truncate hidden sm:inline">
                    {totalPendingBills} bills
                  </span>
                </div>
              </div>
              <div className="flex p-1.5 rounded-lg border border-red-200 bg-red-100 text-red-600 shrink-0">
                <IndianRupee className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </div>
            </div>
          </div>

          {/* Pending Bills */}
          <div className="rounded-xl border border-slate-200 bg-white p-2 sm:p-3 shadow-2xs transition-all">
            <div className="flex items-center justify-between gap-1.5">
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wide text-slate-500 truncate">Pending Bills</p>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <p className="text-base sm:text-xl font-black text-amber-600 font-mono leading-none">{totalPendingBills}</p>
                  <span className="text-[10px] text-slate-500 font-medium truncate">awaiting</span>
                </div>
              </div>
              <div className="flex p-1.5 rounded-lg border border-amber-100 bg-amber-50 text-amber-600 shrink-0">
                <ReceiptText className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </div>
            </div>
          </div>

          {/* Settled Accounts */}
          <div className="rounded-xl border border-slate-200 bg-white p-2 sm:p-3 shadow-2xs transition-all">
            <div className="flex items-center justify-between gap-1.5">
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wide text-slate-500 truncate">Settled Accounts</p>
                <div className="flex items-baseline gap-1.5 mt-0.5">
                  <p className="text-base sm:text-xl font-black text-emerald-700 font-mono leading-none">{clearedCustomersCount}</p>
                  <span className="text-[10px] text-emerald-700 font-semibold truncate">✓ Clear</span>
                </div>
              </div>
              <div className="flex p-1.5 rounded-lg border border-emerald-100 bg-emerald-50 text-emerald-600 shrink-0">
                <UserCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <hr className="border-slate-200" />

      {/* Customer Directory Section */}
      <section className="space-y-4 sm:space-y-6">
        {/* Sticky Frozen Search & Filters Bar (Transparent outer wrapper + squarish floating pill panel) */}
        <div className="sticky top-14 lg:top-16 z-30 bg-transparent pointer-events-none pt-1.5 pb-1 -mx-3 px-3 sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8 transition-all">
          <div className="pointer-events-auto rounded-xl border border-slate-300/90 bg-white/95 backdrop-blur-md shadow-md p-2.5 sm:px-4 sm:py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2 max-w-7xl mx-auto">
            <div className="flex items-center justify-between md:justify-start gap-2">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm sm:text-base font-bold tracking-tight text-slate-900">Customer Directory</h2>
                <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg text-[11px] border border-blue-200">
                  {filteredCustomers.length}
                </span>
              </div>

              <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 border border-rose-200 px-2 py-0.5 text-[11px] font-extrabold font-mono text-rose-700 whitespace-nowrap">
                <span className="font-sans text-[10px] font-bold uppercase text-rose-800">Due:</span>
                <span>₹{totalOutstandingDue.toLocaleString('en-IN')}</span>
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full md:w-auto">
              {/* Search Input with quick clear */}
              <div className="relative flex-1 sm:w-64">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search name, phone, city..."
                  className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-7 py-1.5 text-xs sm:text-sm text-slate-900 placeholder:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 font-medium shadow-2xs"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded-lg cursor-pointer"
                    title="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                {/* Filter Pills */}
                <div className="flex items-center gap-1 bg-slate-50 p-0.5 rounded-lg border border-slate-200 flex-1 sm:flex-none">
                  {[
                    { id: 'all', label: `All (${totalCustomersCount})` },
                    { id: 'due', label: `Due (${dueCustomersCount})` },
                    { id: 'cleared', label: `Cleared (${clearedCustomersCount})` },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setTabFilter(tab.id as any)}
                      className={`flex-1 sm:flex-none px-2 sm:px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap transition-all cursor-pointer ${
                        tabFilter === tab.id
                          ? 'bg-blue-600 text-white shadow-xs font-bold'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Sort Select */}
                <select
                  value={sortBy}
                  onChange={(e: any) => setSortBy(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] sm:text-xs font-semibold text-slate-700 shadow-2xs focus:border-blue-600 focus:outline-none cursor-pointer shrink-0"
                >
                  <option value="due_desc">Highest Due</option>
                  <option value="recent">Recent Activity</option>
                  <option value="name_asc">Name (A-Z)</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Customer Cards Grid */}
        {filteredCustomers.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 py-16 px-4 bg-white text-center">
            <Users className="h-10 w-10 text-slate-300 mb-2" />
            <p className="text-lg font-semibold text-slate-700">No customers found</p>
            <p className="mt-1 text-xs text-slate-500">
              {searchQuery || tabFilter !== 'all'
                ? 'Try adjusting your search query or filter options.'
                : 'Click "Add Customer" to create one.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
            {filteredCustomers.map((customer) => {
              const cleanPhone = customer.phone.replace(/[^0-9]/g, '');
              const waPhone = cleanPhone.startsWith('91') ? cleanPhone : `91${cleanPhone}`;
              const hasDue = customer.totalDue > 0;
              const hasJama = customer.totalJama && customer.totalJama > 0;
              const isOpeningThis = navigatingCustomerId === customer.id;

              return (
                <div
                  key={customer.id}
                  onClick={() => handleCustomerClick(customer.id)}
                  className={`w-full rounded-2xl border-2 bg-white p-4 sm:p-5 shadow-sm transition-all flex flex-col justify-between gap-4 select-none sm:select-auto relative overflow-hidden ${
                    navigatingCustomerId
                      ? isOpeningThis
                        ? 'border-blue-500 ring-2 ring-blue-500/20 shadow-md cursor-wait'
                        : 'opacity-60 cursor-not-allowed border-slate-300'
                      : hasDue
                        ? 'border-rose-300/90 hover:shadow-md hover:border-rose-400 active:scale-[0.99] cursor-pointer group'
                        : 'border-emerald-300/90 hover:shadow-md hover:border-emerald-400 active:scale-[0.99] cursor-pointer group'
                  }`}
                >
                  <div className="space-y-3">
                    {(() => {
                      const displayName = getCustomerDisplayName(customer, isGu ? 'gu' : 'en');
                      const displayAddress = getCustomerDisplayAddress(customer, isGu ? 'gu' : 'en');
                      const avatarLetters = (customer.name || displayName).slice(0, 1).toUpperCase();

                      return (
                        <>
                          {/* Row 1: Avatar + Name + Action Buttons */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs flex items-center justify-center font-black text-sm sm:text-base shrink-0">
                                {isOpeningThis ? (
                                  <Loader2 className="h-4 w-4 animate-spin text-white" />
                                ) : (
                                  avatarLetters
                                )}
                              </div>
                              <span className="block text-sm sm:text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors leading-snug truncate">
                                {displayName}
                              </span>
                            </div>

                            {/* Header Contact, Edit & Delete Shortcuts */}
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (navigatingCustomerId) return;
                                  setEditingCustomer(customer);
                                }}
                                disabled={!!navigatingCustomerId}
                                title={`Edit ${customer.name}`}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-blue-600 hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <a
                                href={navigatingCustomerId ? undefined : `tel:${customer.phone}`}
                                onClick={(e) => e.stopPropagation()}
                                title={`Call ${customer.name}`}
                                className={`p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-blue-600 hover:bg-slate-50 transition-colors ${navigatingCustomerId ? 'pointer-events-none opacity-50' : ''}`}
                              >
                                <Phone className="h-3.5 w-3.5" />
                              </a>
                              <a
                                href={navigatingCustomerId ? undefined : `https://wa.me/${waPhone}?text=${encodeURIComponent(
                                  `Hello ${customer.name}, greeting from ${shop.shopNameEn}. Your current balance due is ₹${customer.totalDue.toLocaleString('en-IN')}.`
                                )}`}
                                onClick={(e) => e.stopPropagation()}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`WhatsApp ${customer.name}`}
                                className={`p-1.5 rounded-lg border border-emerald-200 text-emerald-700 hover:bg-emerald-50 transition-colors ${navigatingCustomerId ? 'pointer-events-none opacity-50' : ''}`}
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                              </a>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (navigatingCustomerId) return;
                                  setDeletingCustomer(customer);
                                }}
                                disabled={!!navigatingCustomerId}
                                title={isGu ? `${customer.name} ડિલીટ કરો` : `Delete ${customer.name}`}
                                className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Row 2: 3-Column Strip (Mobile | Address | No. of Bills) */}
                          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-slate-50/90 px-2.5 py-2 text-center">
                            <div className="min-w-0">
                              <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">
                                {isGu ? 'મોબાઇલ' : 'Mobile'}
                              </span>
                              <span className="block font-mono text-[11px] font-bold text-slate-800 truncate mt-0.5">
                                {customer.phone}
                              </span>
                            </div>
                            <div className="min-w-0 border-x border-indigo-100 px-1.5">
                              <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">
                                {isGu ? 'સરનામું' : 'Address'}
                              </span>
                              <span className="block text-[11px] font-semibold text-slate-700 truncate mt-0.5">
                                {displayAddress || '—'}
                              </span>
                            </div>
                            <div className="min-w-0">
                              <span className="block text-[9px] font-bold uppercase tracking-wider text-slate-400">
                                {isGu ? 'બિલ' : 'Bills'}
                              </span>
                              <span className="block font-mono text-[11px] font-extrabold text-indigo-700 truncate mt-0.5">
                                {customer.totalBillsCount} {isGu ? 'બિલ' : customer.totalBillsCount === 1 ? 'Bill' : 'Bills'}
                              </span>
                            </div>
                          </div>
                        </>
                      );
                    })()}

                    {/* Financial Banner: Prominent & High Contrast */}
                    <div className={`p-3.5 rounded-xl border flex items-center justify-between transition-all ${
                      hasJama
                        ? 'bg-emerald-50/80 border-emerald-200'
                        : hasDue
                        ? 'bg-red-50/90 border-red-200 border-b-2 border-b-red-500 group-hover:bg-red-50 shadow-2xs'
                        : 'bg-slate-50 border-slate-200 group-hover:bg-slate-100/70'
                    }`}>
                      <div>
                        <p className={`text-[10px] font-bold uppercase tracking-wider ${
                          hasJama ? 'text-emerald-800' : hasDue ? 'text-red-700' : 'text-slate-500'
                        }`}>
                          {hasJama ? (
                            'Advance Credit'
                          ) : hasDue ? (
                            <span className="border-b border-red-400 pb-0.5">Balance Due</span>
                          ) : (
                            'Account Balance'
                          )}
                        </p>
                        <p className={`text-xl sm:text-2xl font-extrabold font-mono mt-0.5 ${
                          hasJama ? 'text-emerald-700' : hasDue ? 'text-red-600' : 'text-emerald-700'
                        }`}>
                          {hasJama
                            ? `+ ₹${customer.totalJama!.toLocaleString('en-IN')}`
                            : hasDue
                            ? `₹${customer.totalDue.toLocaleString('en-IN')}`
                            : (isGu ? '✓ ક્લિયર' : '✓ Clear')}
                        </p>
                      </div>

                      <span className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold uppercase tracking-wider ${
                        hasJama
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : hasDue
                          ? 'bg-red-100 text-red-800 border border-red-200'
                          : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      }`}>
                        {hasJama ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                            Credit
                          </>
                        ) : hasDue ? (
                          <>
                            <AlertCircle className="h-3.5 w-3.5 text-red-600" />
                            {customer.pendingBillsCount} Due
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                            Settled
                          </>
                        )}
                      </span>
                    </div>

                    {/* Recent Bill Info */}
                    {customer.recentBillDate && (
                      <div className="text-xs text-slate-500 flex items-center justify-between pt-0.5 px-0.5">
                        <span className="flex items-center gap-1 text-slate-500">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          <span>Last: {formatDate(customer.recentBillDate)}</span>
                        </span>
                        {customer.recentBillAmount && (
                          <span className="font-semibold text-slate-700 font-mono">
                            ₹{customer.recentBillAmount.toLocaleString('en-IN')}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card Bottom: Portal Toggle Switch, Secret Code & View Ledger */}
                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    {(() => {
                      const isPortalOn =
                        customer.id in localPortalEnabled
                          ? localPortalEnabled[customer.id]
                          : Boolean(customer.portalEnabled);
                      const effectiveShareToken =
                        localShareTokens[customer.id] || customer.portalShareToken || null;
                      const isCopied = copiedCustomerId === customer.id;

                      return (
                        <div
                          className="flex items-center gap-1.5 flex-wrap min-w-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            role="switch"
                            aria-checked={isPortalOn}
                            onClick={(e) => handleToggleCustomerPortal(e, customer, isPortalOn)}
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                              isPortalOn
                                ? 'bg-emerald-600 border-emerald-600'
                                : 'bg-slate-300 border-slate-300'
                            }`}
                            title={isPortalOn ? 'Turn OFF portal access' : 'Turn ON portal access'}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                                isPortalOn ? 'translate-x-4.5' : 'translate-x-0.5'
                              }`}
                            />
                          </button>

                          {isPortalOn ? (
                            <>
                              <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[11px] font-bold text-emerald-800 truncate">
                                <span>{customer.portalPinPlain ? 'Code ON' : 'Portal ON'}</span>
                                {customer.portalPinPlain ? (
                                  <>
                                    <span>•</span>
                                    <span className="font-mono font-black tracking-wider">
                                      {customer.portalPinPlain}
                                    </span>
                                  </>
                                ) : null}
                              </span>

                              {effectiveShareToken && (
                                <button
                                  type="button"
                                  onClick={(e) =>
                                    handleCopyCardShareLink(
                                      e,
                                      customer.id,
                                      effectiveShareToken,
                                      customer.name
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 px-2 py-0.5 text-[10.5px] font-bold text-blue-700 cursor-pointer shrink-0 transition-colors"
                                  title="Copy direct customer share link"
                                >
                                  {isCopied ? (
                                    <Check className="w-3 h-3" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  <span>{isCopied ? 'Copied' : 'Copy Link'}</span>
                                </button>
                              )}
                            </>
                          ) : customer.portalPinPlain ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-500 truncate">
                              OFF • <span className="font-mono">{customer.portalPinPlain}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded-lg bg-slate-50 border border-slate-200/80 px-2 py-0.5 text-[10.5px] font-medium text-slate-400">
                              Portal OFF
                            </span>
                          )}
                        </div>
                      );
                    })()}

                    <span className="inline-flex items-center justify-center gap-1 rounded-xl bg-blue-600 group-hover:bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-all shadow-xs group-active:scale-95 shrink-0">
                      {isOpeningThis ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Opening...</span>
                        </>
                      ) : (
                        <>
                          <span>Ledger</span>
                          <ChevronRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
                        </>
                      )}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Global Touch Guard Loading Overlay */}
      {navigatingCustomerId && (
        <div className="fixed inset-0 z-50 bg-slate-900/30 backdrop-blur-xs flex flex-col items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl p-5 shadow-2xl border border-slate-200 flex items-center gap-3.5 animate-in zoom-in-95 duration-150 max-w-sm w-full">
            <div className="h-10 w-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
              <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">Opening Customer Ledger</p>
              <p className="text-xs text-slate-500">Loading ledger details, please wait...</p>
            </div>
          </div>
        </div>
      )}

      {/* Add Customer Modal */}
      <AddCustomerModal
        isOpen={isAddCustomerOpen}
        onClose={() => setIsAddCustomerOpen(false)}
      />

      {defaultReportDates && (
        <CustomerReportModal
          isOpen={isReportModalOpen}
          onClose={() => setIsReportModalOpen(false)}
          customers={initialCustomers}
          defaultReportDates={defaultReportDates}
        />
      )}

      {/* Edit Customer Modal */}
      {editingCustomer && (
        <EditCustomerModal
          isOpen={!!editingCustomer}
          onClose={() => setEditingCustomer(null)}
          customer={editingCustomer}
        />
      )}

      {/* Delete Customer Confirmation Modal */}
      {deletingCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!isDeletingCustomer) setDeletingCustomer(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                <Trash2 className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-extrabold text-slate-900">
                  {isGu ? 'ગ્રાહક ડિલીટ કરો?' : 'Delete Customer?'}
                </h3>
                <p className="mt-1 text-xs font-medium text-slate-600 leading-relaxed">
                  {isGu
                    ? `શું તમે "${getCustomerDisplayName(deletingCustomer, 'gu')}" (${deletingCustomer.phone}) ને કાયમ માટે ડિલીટ કરવા માંગો છો? આનાથી તેમના પેમેન્ટ ડિલીટ થશે અને બિલ નિષ્ક્રિય થશે.`
                    : `Are you sure you want to delete "${deletingCustomer.name}" (${deletingCustomer.phone})? This will remove their payments and deactivate their bills.`}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={isDeletingCustomer}
                onClick={() => setDeletingCustomer(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
              >
                {isGu ? 'રદ કરો' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={isDeletingCustomer}
                onClick={async () => {
                  const target = deletingCustomer;
                  setIsDeletingCustomer(true);
                  try {
                    const res = await deleteCustomer(target.id);
                    if (res.success) {
                      setDeletedCustomerIds((prev) => {
                        const next = new Set(prev);
                        next.add(target.id);
                        return next;
                      });
                      toast.success(
                        isGu ? `"${target.name}" ડિલીટ થઈ ગયા.` : `Deleted "${target.name}".`
                      );
                      setDeletingCustomer(null);
                      router.refresh();
                    } else {
                      toast.error(res.error || 'Failed to delete customer');
                    }
                  } catch {
                    toast.error('Failed to delete customer');
                  } finally {
                    setIsDeletingCustomer(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-extrabold text-white shadow-xs cursor-pointer disabled:opacity-60"
              >
                {isDeletingCustomer ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                <span>{isGu ? 'હા, ડિલીટ કરો' : 'Yes, Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
