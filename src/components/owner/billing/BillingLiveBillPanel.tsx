'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Receipt,
  Trash2,
  Plus,
  Minus,
  ShoppingBag,
  User,
  ArrowRight,
  X,
  CreditCard,
  Calculator,
  AlertCircle,
  Languages,
  Palette,
  Search,
  ChevronDown,
  Loader2,
  FileText,
  Settings,
  Check,
  RotateCcw,
  Columns2,
  BookmarkPlus,
  Clock,
  Pencil
} from 'lucide-react';
import {
  CustomerBillingProfile,
  BillingCustomerItem,
  CustomerPendingChallanDTO,
} from '@/lib/billingActions';
import { toast } from 'sonner';
import {
  BillLanguage,
  formatProductForLanguage,
  formatVariantForLanguage,
  ensureEnglishDigits,
  InvoiceColumnSettings,
  DEFAULT_INVOICE_COLUMN_SETTINGS,
  OWNER_PRINT_COLUMNS_STORAGE_KEY,
  InvoiceGstSettings,
  DEFAULT_INVOICE_GST_SETTINGS,
  OWNER_PRINT_GST_STORAGE_KEY,
  InvoiceLayoutMode,
  OWNER_PRINT_LAYOUT_STORAGE_KEY
} from '@/lib/invoicePdfGenerator';
import { getCustomerDisplayName } from '@/lib/customerDisplay';
import QuantityStepperInput from '@/components/common/QuantityStepperInput';

export interface InternalBillItem {
  key: string;
  productId?: string;
  productName: string;
  productNameGu?: string | null;
  rawProductName?: string;
  variantName: string;
  variantNameGu?: string | null;
  rawVariantName?: string;
  pcs?: string | number | null;
  mrp?: string | number | null;
  quantity: number;
  unitPrice: number;
  isUnavailable?: boolean;
  includeUnavailablePrice?: boolean;
  isPreviousPurchase?: boolean;
  sourceDate?: string | null;
}

interface BillingLiveBillPanelProps {
  items: InternalBillItem[];
  activeProfile: CustomerBillingProfile | null;
  customers?: BillingCustomerItem[];
  onSelectCustomer?: (customer: BillingCustomerItem) => void;
  onClearCustomer?: () => void;
  onOpenNewCustomerModal?: () => void;
  onOpenNewProductModal?: () => void;
  isLoadingProfile?: boolean;
  billLang: BillLanguage;
  setBillLang: (lang: BillLanguage) => void;
  paymentReceived: string;
  setPaymentReceived: (val: string) => void;
  paymentMethod: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'OTHER' | 'PENDING';
  setPaymentMethod: (val: 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'OTHER' | 'PENDING') => void;
  billNotes: string;
  setBillNotes: (val: string) => void;
  onUpdateQuantity: (key: string, delta: number) => void;
  onSetQuantity?: (key: string, qty: number) => void;
  onUpdatePrice: (key: string, newPrice: number) => void;
  onRemoveItem: (key: string) => void;
  onClearBill: () => void;
  onReviewBill: () => void;
  onToggleUnavailable?: (key: string) => void;
  onToggleIncludePrice?: (key: string) => void;
  isModal?: boolean;
  onCloseModal?: () => void;
  maxHeightPx?: string;
  pendingChallans?: CustomerPendingChallanDTO[];
  isLoadingChallans?: boolean;
  isSavingChallan?: boolean;
  loadedChallanIds?: string[];
  isSlipMode?: boolean;
  onToggleSlipMode?: () => void;
  onSavePendingChallan?: () => void;
  onLoadPendingChallan?: (challan: CustomerPendingChallanDTO) => void;
  onDeletePendingChallan?: (challanId: string) => void;
  onEditPreviousDue?: (newPreviousDue: number) => Promise<boolean>;
  isEditingBill?: boolean;
  onCancelEditBill?: () => void;
}

export default function BillingLiveBillPanel({
  items,
  activeProfile,
  customers,
  onSelectCustomer,
  onClearCustomer,
  onOpenNewCustomerModal,
  onOpenNewProductModal,
  isLoadingProfile = false,
  billLang,
  setBillLang,
  paymentReceived,
  setPaymentReceived,
  paymentMethod,
  setPaymentMethod,
  billNotes,
  setBillNotes,
  onUpdateQuantity,
  onSetQuantity,
  onUpdatePrice,
  onRemoveItem,
  onClearBill,
  onReviewBill,
  onToggleUnavailable,
  onToggleIncludePrice,
  isModal = false,
  onCloseModal,
  maxHeightPx,
  pendingChallans = [],
  isLoadingChallans = false,
  isSavingChallan = false,
  loadedChallanIds = [],
  isSlipMode = false,
  onToggleSlipMode,
  onSavePendingChallan,
  onLoadPendingChallan,
  onDeletePendingChallan,
  onEditPreviousDue,
  isEditingBill = false,
  onCancelEditBill,
}: BillingLiveBillPanelProps) {
  const isGu = billLang === 'gu';
  const [isCustomerDropdownOpen, setIsCustomerDropdownOpen] = useState(false);
  const [customerSearch, setCustomerSearch] = useState('');
  const [isEditingPrevDue, setIsEditingPrevDue] = useState(false);
  const [prevDueDraft, setPrevDueDraft] = useState('');
  const [isSavingPrevDue, setIsSavingPrevDue] = useState(false);

  const applyManualPrevDue = async () => {
    if (!onEditPreviousDue) return;
    const desired = Number(prevDueDraft);
    if (!Number.isFinite(desired) || desired < 0) {
      toast.error(isGu ? 'માન્ય રકમ દાખલ કરો' : 'Enter a valid amount (0 or more)');
      return;
    }
    if (desired < previousBalance) {
      toast.error(
        isGu
          ? `અગાઉની બાકી ₹${previousBalance.toLocaleString('en-IN')} થી ઓછી ન કરી શકાય. પેમેન્ટ માટે "Payment Received" અથવા કસ્ટમર લેજર વાપરો.`
          : `Cannot reduce existing due below ₹${previousBalance.toLocaleString('en-IN')}. Use Payment Received or Customer Ledger to settle dues.`
      );
      return;
    }
    setIsSavingPrevDue(true);
    try {
      const ok = await onEditPreviousDue(Number(desired.toFixed(2)));
      if (ok) {
        setIsEditingPrevDue(false);
      }
    } finally {
      setIsSavingPrevDue(false);
    }
  };

  // Owner Customer Bill Print Column Settings (Configurable column elimination)
  const [isColumnSettingsOpen, setIsColumnSettingsOpen] = useState(false);
  const [columnSettings, setColumnSettings] = useState<Required<InvoiceColumnSettings>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(OWNER_PRINT_COLUMNS_STORAGE_KEY);
        if (saved) return { ...DEFAULT_INVOICE_COLUMN_SETTINGS, ...JSON.parse(saved) };
      } catch { }
    }
    return DEFAULT_INVOICE_COLUMN_SETTINGS;
  });

  const toggleColumn = (key: keyof InvoiceColumnSettings) => {
    setColumnSettings((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(OWNER_PRINT_COLUMNS_STORAGE_KEY, JSON.stringify(next));
        } catch { }
      }
      return next;
    });
  };

  const resetColumns = () => {
    setColumnSettings(DEFAULT_INVOICE_COLUMN_SETTINGS);
    setGstSettings(DEFAULT_INVOICE_GST_SETTINGS);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(OWNER_PRINT_COLUMNS_STORAGE_KEY, JSON.stringify(DEFAULT_INVOICE_COLUMN_SETTINGS));
        localStorage.setItem(OWNER_PRINT_GST_STORAGE_KEY, JSON.stringify(DEFAULT_INVOICE_GST_SETTINGS));
      } catch { }
    }
  };

  // GST Print Settings (Our GSTIN & Customer GSTIN)
  const [gstSettings, setGstSettings] = useState<Required<InvoiceGstSettings>>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(OWNER_PRINT_GST_STORAGE_KEY);
        if (saved) return { ...DEFAULT_INVOICE_GST_SETTINGS, ...JSON.parse(saved) };
      } catch { }
    }
    return DEFAULT_INVOICE_GST_SETTINGS;
  });

  const updateGstSettings = (patch: Partial<InvoiceGstSettings>) => {
    setGstSettings((prev) => {
      const next = { ...prev, ...patch };
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem(OWNER_PRINT_GST_STORAGE_KEY, JSON.stringify(next));
        } catch { }
      }
      return next;
    });
  };

  // Owner PDF Layout Preference: Single vs Double Column
  const [pdfLayoutMode, setPdfLayoutMode] = useState<InvoiceLayoutMode>(() => {
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem(OWNER_PRINT_LAYOUT_STORAGE_KEY);
        if (saved === 'double' || saved === 'single') return saved;
      } catch { }
    }
    return 'single';
  });

  const handleSetLayoutMode = (mode: InvoiceLayoutMode) => {
    setPdfLayoutMode(mode);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(OWNER_PRINT_LAYOUT_STORAGE_KEY, mode);
      } catch { }
    }
  };

  // Delivery Note options
  const [isDeliveryNote, setIsDeliveryNote] = useState(false);
  const [deliveryType, setDeliveryType] = useState<'SELF' | 'OTHER'>('SELF');
  const [deliveryReceiverName, setDeliveryReceiverName] = useState('');
  const [customRemarks, setCustomRemarks] = useState(billNotes);
  const [isNoteExpanded, setIsNoteExpanded] = useState(Boolean(billNotes.trim()));

  // Sync composed note into billNotes
  React.useEffect(() => {
    if (isDeliveryNote) {
      let deliveryLine = '';
      if (deliveryType === 'SELF') {
        const selfName = activeProfile?.customer.name || '';
        deliveryLine = isGu
          ? `ડિલિવરી લેનાર: ${selfName || 'ગ્રાહક'} (પોતે)`
          : `Delivery Received By: ${selfName || 'Customer'} (Self)`;
      } else {
        const otherName = deliveryReceiverName.trim() || (isGu ? 'અન્ય વ્યક્તિ' : 'Other Person');
        deliveryLine = isGu
          ? `ડિલિવરી લેનાર: ${otherName}`
          : `Delivery Received By: ${otherName}`;
      }
      const finalNote = customRemarks.trim()
        ? `${deliveryLine} • ${customRemarks.trim()}`
        : deliveryLine;
      setBillNotes(finalNote);
    } else {
      setBillNotes(customRemarks.trim());
    }
  }, [isDeliveryNote, deliveryType, deliveryReceiverName, customRemarks, activeProfile, isGu, setBillNotes]);

  const filteredCustomers = useMemo(() => {
    if (!customers) return [];
    if (!customerSearch.trim()) return customers;
    const q = customerSearch.toLowerCase();
    return customers.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.includes(q)
    );
  }, [customers, customerSearch]);

  const groupItemsByProduct = (list: InternalBillItem[]) => {
    const map = new Map<string, {
      productName: string;
      rawProductName?: string;
      items: InternalBillItem[];
      totalAmount: number;
    }>();

    list.forEach((item) => {
      const displayName = formatProductForLanguage(
        item.rawProductName || item.productName,
        billLang,
        item.productNameGu
      );
      if (!map.has(displayName)) {
        map.set(displayName, {
          productName: displayName,
          rawProductName: item.rawProductName || item.productName,
          items: [],
          totalAmount: 0,
        });
      }
      const g = map.get(displayName)!;
      g.items.push(item);
      const isExcluded = item.isUnavailable && item.includeUnavailablePrice === false;
      g.totalAmount += isExcluded ? 0 : item.quantity * item.unitPrice;
    });

    return Array.from(map.values());
  };

  const groupedItems = useMemo(() => groupItemsByProduct(items), [items, billLang]);

  const totalQuantity = useMemo(() => {
    return items.reduce((sum, item) => sum + item.quantity, 0);
  }, [items]);

  const subtotal = useMemo(() => {
    return items.reduce((sum, item) => {
      if (item.isUnavailable && item.includeUnavailablePrice === false) {
        return sum;
      }
      return sum + item.quantity * item.unitPrice;
    }, 0);
  }, [items]);

  const currentBillAmount = subtotal;
  const previousBalance = activeProfile ? activeProfile.currentBalance : 0;
  const totalPayable = Math.max(0, previousBalance + currentBillAmount);
  const numPaid = parseFloat(paymentReceived) || 0;

  // Formula: Final Balance = Previous Balance + Current Bill Amount - Payment Received
  const finalBalance = previousBalance + currentBillAmount - numPaid;

  const desktopHeight = maxHeightPx || 'calc(100vh - 5.5rem)';

  return (
    <div
      className={`bg-white rounded-2xl border border-slate-200/90 shadow-xl overflow-hidden flex flex-col font-sans ${isModal ? 'max-h-[92vh]' : ''}`}
      style={!isModal ? { height: desktopHeight, maxHeight: desktopHeight } : undefined}
    >
      {/* 1. Light Mode Header Bar */}
      <div className="bg-gradient-to-r from-blue-50/90 via-white to-slate-50 border-b border-slate-200 text-slate-900 px-4 py-2.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
            <Receipt className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight leading-tight truncate">
                {isGu ? 'લાઇવ હોલસેલ બિલ' : 'Live Wholesale Bill'}
              </h3>
              {/* Highlight the number of bill items (counting each variant separately) */}
              <div className="inline-flex items-center gap-1 bg-blue-100 border border-blue-300/80 px-2.5 py-0.5 rounded-full shadow-2xs shrink-0">
                <span className="text-sm font-black text-blue-700 leading-none tabular-nums">
                  {items.length}
                </span>
                <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wide leading-none">
                  {isGu ? 'આઇટમ' : (items.length === 1 ? 'item' : 'items')}
                </span>
              </div>
              {isEditingBill && (
                <span className="inline-flex items-center gap-1 bg-indigo-600 text-white px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide shadow-2xs shrink-0">
                  <span>{isGu ? 'એડિટ' : 'EDIT'}</span>
                  {onCancelEditBill && (
                    <button
                      type="button"
                      onClick={onCancelEditBill}
                      title="Cancel Edit"
                      className="ml-0.5 rounded-full hover:bg-indigo-500 px-1 leading-none cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </span>
              )}
            </div>
            <p className="text-[10.5px] text-slate-500 font-semibold leading-tight mt-0.5">
              {items.length === 0
                ? (isGu ? 'કોઈ આઇટમ ઉમેરેલ નથી' : 'No items added')
                : (isGu ? `કુલ ${totalQuantity} નંગ ઉમેરેલ છે` : `Total ${totalQuantity} units in bill`)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Owner Settings Button (Opens full settings: columns, language, style) */}
          <button
            type="button"
            onClick={() => setIsColumnSettingsOpen(true)}
            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-700 transition-all cursor-pointer relative shadow-2xs"
            title={isGu ? 'સેટિંગ્સ (પ્રિન્ટ કોલમ્સ અને ભાષા)' : 'Bill & Print Settings'}
            aria-label="Settings"
          >
            <Settings className="w-4 h-4" />
            {!columnSettings.showRate && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-white" />
            )}
          </button>

          {items.length > 0 && (
            <button
              type="button"
              onClick={onClearBill}
              className="text-[11px] font-bold text-slate-500 hover:text-red-600 px-2 py-1 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
            >
              {isGu ? 'ખાલી કરો' : 'Clear'}
            </button>
          )}

          {isModal && onCloseModal && (
            <button
              type="button"
              onClick={onCloseModal}
              className="p-1 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* 2. Customer Selection & Summary Banner (Slim & Compact) */}
      <div className="px-3.5 py-1.5 bg-slate-50 border-b border-slate-200 text-xs shrink-0">
        {isLoadingProfile ? (
          <div className="flex items-center justify-center gap-2 py-1 text-slate-600 font-bold animate-pulse text-xs">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
            <span>{isGu ? 'ગ્રાહક ખાતું લોડ થાય છે...' : 'Loading customer...'}</span>
          </div>
        ) : activeProfile ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <p className="font-extrabold text-slate-900 truncate text-xs">{getCustomerDisplayName(activeProfile.customer, isGu ? 'gu' : 'en')}</p>
              <span className="text-[10px] text-slate-400 font-mono shrink-0 hidden sm:inline">
                ({ensureEnglishDigits(activeProfile.customer.phone)})
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {activeProfile.currentBalance > 0 ? (
                <span className="font-black text-red-600 text-[10.5px] bg-red-50 border border-red-200 px-1.5 py-0.2 rounded">
                  ₹{activeProfile.currentDue.toLocaleString('en-IN')} {isGu ? 'બાકી' : 'Due'}
                </span>
              ) : activeProfile.currentBalance < 0 ? (
                <span className="font-black text-emerald-600 text-[10.5px] bg-emerald-50 border border-emerald-200 px-1.5 py-0.2 rounded">
                  ₹{activeProfile.currentCredit.toLocaleString('en-IN')} {isGu ? 'જમા' : 'Credit'}
                </span>
              ) : (
                <span className="font-bold text-slate-400 text-[10.5px]">₹0</span>
              )}

              {customers && onSelectCustomer && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setIsCustomerDropdownOpen(!isCustomerDropdownOpen)}
                    className="text-[10.5px] font-bold text-blue-600 hover:text-blue-800 underline flex items-center cursor-pointer"
                  >
                    <span>{isGu ? 'બદલો' : 'Change'}</span>
                    <ChevronDown className={`w-3 h-3 transition-transform ${isCustomerDropdownOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {onClearCustomer && (
                    <button
                      type="button"
                      onClick={onClearCustomer}
                      className="text-[10.5px] font-bold text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                      title={isGu ? 'ગ્રાહક હટાવો' : 'Deselect customer'}
                    >
                      ({isGu ? 'હટાવો' : 'Clear'})
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* NO CUSTOMER SELECTED: Compact row */
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-slate-600 min-w-0">
              <User className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="text-[11px] font-extrabold text-slate-700">
                {isGu ? 'ગ્રાહક:' : 'Customer:'}
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsCustomerDropdownOpen(!isCustomerDropdownOpen)}
                className="px-2.5 py-0.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-white text-amber-900 font-bold text-[11px] flex items-center gap-1 transition-all cursor-pointer shadow-2xs"
              >
                <span>{isGu ? 'ગ્રાહક પસંદ કરો ▾' : 'Select Customer ▾'}</span>
              </button>
              {onOpenNewCustomerModal && (
                <button
                  type="button"
                  onClick={onOpenNewCustomerModal}
                  className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 font-bold text-[11px] flex items-center gap-0.5 hover:bg-blue-100 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>{isGu ? 'નવો' : 'New'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* In-Panel Dropdown Menu when changing/selecting customer */}
        {isCustomerDropdownOpen && customers && onSelectCustomer && (
          <>
            <div
              className="fixed inset-0 z-30"
              onClick={() => setIsCustomerDropdownOpen(false)}
            />
            <div className="relative z-40 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden animate-in fade-in duration-100 max-h-56 flex flex-col font-sans">
              <div className="p-1.5 border-b border-slate-100 bg-slate-50">
                <div className="relative">
                  <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder={isGu ? 'નામ અથવા ફોન નંબર શોધો...' : 'Search name or phone...'}
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    className="w-full pl-6 pr-2 py-1.5 text-sm sm:text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-blue-500 font-medium placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div className="overflow-y-auto divide-y divide-slate-100 flex-1">
                {filteredCustomers.length === 0 ? (
                  <div className="p-3 text-center text-[11px] text-slate-400">
                    {isGu ? 'કોઈ ગ્રાહક મળ્યા નથી' : 'No customers found'}
                  </div>
                ) : (
                  filteredCustomers.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onSelectCustomer(c);
                        setIsCustomerDropdownOpen(false);
                        setCustomerSearch('');
                      }}
                      className={`w-full text-left p-2 hover:bg-blue-50/70 transition-colors flex items-center justify-between text-xs cursor-pointer ${activeProfile?.customer.id === c.id ? 'bg-blue-50/90 font-bold' : ''
                        }`}
                    >
                      <div className="min-w-0 pr-1">
                        <p className="font-extrabold text-slate-900 truncate">{getCustomerDisplayName(c, isGu ? 'gu' : 'en')}</p>
                        <p className="text-[10px] text-slate-500 font-mono truncate">{ensureEnglishDigits(c.phone)}</p>
                      </div>
                      <div className="text-right shrink-0">
                        {c.currentBalance > 0 ? (
                          <span className="font-bold text-red-600 bg-red-50 border border-red-200 px-1 py-0.2 rounded text-[9px]">
                            Due: ₹{c.currentDue.toLocaleString('en-IN')}
                          </span>
                        ) : c.currentBalance < 0 ? (
                          <span className="font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1 py-0.2 rounded text-[9px]">
                            Credit: ₹{c.currentCredit.toLocaleString('en-IN')}
                          </span>
                        ) : (
                          <span className="font-bold text-slate-400 text-[9px]">
                            ₹0
                          </span>
                        )}
                      </div>
                    </button>
                  ))
                )}
              </div>

              {onOpenNewCustomerModal && (
                <div className="p-1.5 border-t border-slate-100 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomerDropdownOpen(false);
                      onOpenNewCustomerModal();
                    }}
                    className="w-full py-1 px-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>{isGu ? 'નવો ગ્રાહક' : 'New Customer'}</span>
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* 3. Items List Header with prominent product count & '+ Other / New Product' button */}
      <div className="px-3.5 py-1.5 bg-slate-100/90 border-b border-slate-200 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-700">
            {isGu ? 'બિલ આઇટમ્સ:' : 'Bill Items:'}
          </span>
          <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-blue-600 text-white font-black text-xs shadow-2xs tabular-nums">
            {items.length}
          </span>
          <span className="text-[11px] font-bold text-slate-500">
            ({totalQuantity} {isGu ? 'નંગ' : 'units'})
          </span>
        </div>
        {onOpenNewProductModal && (
          <button
            type="button"
            onClick={onOpenNewProductModal}
            className="flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10.5px] shadow-2xs transition-all active:scale-95 cursor-pointer"
            title={isGu ? 'નવી અથવા અન્ય પ્રોડક્ટ બિલમાં ઉમેરો' : 'Add custom/other product to bill'}
          >
            <Plus className="w-3 h-3" />
            <span>{isGu ? 'અન્ય / નવી આઇટમ' : 'Other / New Item'}</span>
          </button>
        )}
      </div>

      {/* 4. Scrollable Items List */}
      <div className="p-3 sm:p-4 overflow-y-auto space-y-3 flex-1 min-h-0">
        {/* Pending Challans / Previous Unbilled Slips Banner */}
        {activeProfile && (
          <div className={`rounded-xl border p-2.5 space-y-2 ${isSlipMode ? 'border-indigo-300 bg-indigo-50/70' : 'border-amber-200 bg-amber-50/80'}`}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className={`flex items-center gap-1.5 text-[11px] font-extrabold ${isSlipMode ? 'text-indigo-900' : 'text-amber-900'}`}>
                <Clock className={`w-3.5 h-3.5 shrink-0 ${isSlipMode ? 'text-indigo-600' : 'text-amber-600'}`} />
                <span>
                  {isSlipMode
                    ? isGu
                      ? 'ચલણ મોડ ચાલુ (નવું ચલણ ઉમેરો)'
                      : 'Slip Mode Active (Add Slip Items)'
                    : isGu
                      ? `અગાઉની ખરીદી / ચલણ (${pendingChallans.length})`
                      : `Earlier Purchase / Slips (${pendingChallans.length})`}
                </span>
                {isLoadingChallans && <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-600" />}
              </div>

              {onToggleSlipMode && (
                <button
                  type="button"
                  onClick={onToggleSlipMode}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[10px] font-extrabold transition-colors cursor-pointer shadow-2xs ${isSlipMode
                    ? 'bg-white hover:bg-rose-50 text-rose-700 border-rose-200'
                    : 'bg-white hover:bg-amber-100 text-amber-900 border-amber-300'
                    }`}
                >
                  {isSlipMode ? (
                    <>
                      <X className="w-3 h-3" />
                      <span>{isGu ? 'બંધ કરો' : 'Close Slip Mode'}</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3 h-3" />
                      <span>{isGu ? 'ચલણ ઉમેરો' : 'Add Slip'}</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {isSlipMode && (
              <p className="text-[10px] font-bold text-indigo-700 bg-white/80 border border-indigo-200 rounded-lg px-2 py-1">
                {isGu
                  ? 'કેટલોગમાંથી કોઈપણ આઇટમ પસંદ કરો — તે સીધી આ ચલણમાં ઉમેરાશે (તમારી ચાલુ આઇટમ સુરક્ષિત છે).'
                  : 'Select any items from the catalog — they add straight to this slip even if already in your Current bill.'}
              </p>
            )}

            {!isSlipMode && pendingChallans.map((ch) => (
              <div
                key={ch.id}
                className="bg-white rounded-lg border border-amber-200/80 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <span className="font-bold text-slate-700">
                    {ch.items.length} {isGu ? 'આઇટમ' : 'items'}
                  </span>
                  <span className="text-[10.5px] font-extrabold text-amber-800">
                    • ₹{ch.totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
                {onDeletePendingChallan && (
                  <button
                    type="button"
                    onClick={() => onDeletePendingChallan(ch.id)}
                    title={isGu ? 'રદ કરો' : 'Remove saved slip'}
                    className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {items.length === 0 ? (
          <div className="py-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 px-4 space-y-2">
            <ShoppingBag className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs font-bold text-slate-700">
              {isGu ? 'બિલ હજી ખાલી છે' : 'Bill is currently empty'}
            </p>
            <p className="text-[10px] text-slate-400 max-w-xs mx-auto">
              {isGu
                ? 'કેટલોગમાંથી પ્રોડક્ટ ઉમેરો અથવા નીચે આપેલ બટનથી નવી/અન્ય પ્રોડક્ટ ઉમેરો.'
                : 'Tap "+ Add to Bill" in the catalog or tap below to add a missing/new item.'}
            </p>
            {onOpenNewProductModal && (
              <button
                type="button"
                onClick={onOpenNewProductModal}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold text-xs transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isGu ? 'અન્ય / નવી પ્રોડક્ટ ઉમેરો' : 'Add Other / Custom Product'}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {(() => {
              const hasEarlier = !isSlipMode && items.some((i) => Boolean(i.isPreviousPurchase));
              const renderGroups = (groups: typeof groupedItems, keyPrefix: string) =>
                groups.map((group, pIdx) => (
                  <div
                    key={`${keyPrefix}-${pIdx}`}
                    className="rounded-xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden"
                  >
                    {/* Product Header */}
                    <div className="bg-slate-100/90 px-3 py-1.5 border-b border-slate-200 flex items-center justify-between">
                      <p className="font-extrabold text-slate-900 text-xs truncate">
                        {pIdx + 1}. {group.productName}
                      </p>
                      {group.items.length > 1 && (
                        <span className="text-[10px] font-bold text-slate-500 bg-white px-2 py-0.5 rounded border border-slate-200 shrink-0">
                          {group.items.length} {isGu ? 'વેરિઅન્ટ' : 'variants'} • ₹{group.totalAmount.toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>

                    {/* Variants List */}
                    <div className="divide-y divide-slate-100">
                      {group.items.map((item, vIdx) => {
                        const localizedVariant = formatVariantForLanguage(
                          item.rawVariantName || item.variantName,
                          item.pcs,
                          billLang,
                          item.variantNameGu,
                          item.mrp
                        );

                        return (
                          <div
                            key={item.key}
                            className={`p-2 sm:p-2.5 flex items-start justify-between gap-2 text-xs transition-colors ${item.isUnavailable
                              ? 'bg-amber-50/70 border-l-3 border-l-amber-500'
                              : item.isPreviousPurchase
                                ? 'bg-amber-50/35'
                                : 'hover:bg-slate-50/50'
                              }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="font-bold text-slate-800 text-[11px] leading-snug">
                                  {group.items.length > 1 ? `${vIdx + 1}) ` : ''}{localizedVariant}
                                </p>
                                {item.isPreviousPurchase && (
                                  <span className="text-[9px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 px-1.5 py-0.2 rounded uppercase">
                                    {isGu ? 'અગાઉની' : 'Earlier'}
                                  </span>
                                )}
                                {item.isUnavailable && (
                                  <span className="text-[9px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 px-1.5 py-0.2 rounded uppercase">
                                    {isGu ? 'હાજર નથી' : 'Unavailable'}
                                  </span>
                                )}
                              </div>

                              {/* Inline Editable Unit Rate for this bill! */}
                              <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] font-semibold text-slate-400">
                                    {isGu ? 'ભાવ: ₹' : 'Rate: ₹'}
                                  </span>
                                  <input
                                    type="number"
                                    step="any"
                                    min={0}
                                    title="Edit selling price for this bill"
                                    value={item.unitPrice === 0 ? '' : item.unitPrice}
                                    placeholder="0"
                                    onChange={(e) => onUpdatePrice(item.key, e.target.value === '' ? 0 : parseFloat(e.target.value) || 0)}
                                    className="w-16 px-1.5 py-0.5 text-xs font-bold text-blue-700 bg-blue-50/80 border border-blue-200 rounded focus:bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                                  />
                                </div>

                                {/* Currently Unavailable Toggle Button */}
                                <button
                                  type="button"
                                  onClick={() => onToggleUnavailable && onToggleUnavailable(item.key)}
                                  className={`text-[9.5px] font-bold px-1.5 py-0.5 rounded transition-all cursor-pointer ${item.isUnavailable
                                    ? 'bg-amber-200/80 text-amber-900 border border-amber-400'
                                    : 'bg-slate-100 text-slate-500 hover:text-slate-800 hover:bg-slate-200 border border-slate-200'
                                    }`}
                                  title={isGu ? 'હાજર નથી માર્ક કરો' : 'Mark as currently unavailable'}
                                >
                                  {item.isUnavailable ? (isGu ? '✓ હાજર નથી' : '✓ Marked Unavailable') : (isGu ? '+ હાજર નથી' : '+ Unavailable')}
                                </button>

                                {/* Include / Exclude Price Sub-Option when Unavailable */}
                                {item.isUnavailable && (
                                  <label className="inline-flex items-center gap-1 text-[9.5px] font-bold text-amber-900 bg-white px-1.5 py-0.5 rounded border border-amber-300 cursor-pointer shadow-2xs">
                                    <input
                                      type="checkbox"
                                      checked={item.includeUnavailablePrice !== false}
                                      onChange={() => onToggleIncludePrice && onToggleIncludePrice(item.key)}
                                      className="rounded border-amber-400 text-amber-600 focus:ring-0 h-3 w-3 cursor-pointer"
                                    />
                                    <span>{item.includeUnavailablePrice !== false ? (isGu ? 'ભાવ ગણવો' : 'Include ₹ in bill') : (isGu ? 'ભાવ ₹0 (બાકાત)' : 'Exclude ₹ (₹0)')}</span>
                                  </label>
                                )}
                              </div>
                            </div>

                            {/* Quantity Stepper with Direct Numeric Typing */}
                            <QuantityStepperInput
                              quantity={item.quantity}
                              onUpdateQuantity={(delta) => onUpdateQuantity(item.key, delta)}
                              onSetQuantity={onSetQuantity ? (qty) => onSetQuantity(item.key, qty) : undefined}
                              lang={isGu ? 'gu' : 'en'}
                              theme="light"
                            />

                            {/* Line Total */}
                            <div className="text-right shrink-0 min-w-16">
                              {item.isUnavailable && item.includeUnavailablePrice === false ? (
                                <div>
                                  <span className="font-bold text-slate-400 text-xs tabular-nums line-through block">
                                    ₹{(item.quantity * item.unitPrice).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                  </span>
                                  <span className="block text-[9.5px] font-black text-red-600">
                                    ₹0.00 ({isGu ? 'બાકાત' : 'Excluded'})
                                  </span>
                                </div>
                              ) : (
                                <div>
                                  <span className="font-black text-slate-900 text-xs sm:text-sm tabular-nums block">
                                    ₹{(item.quantity * item.unitPrice).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                  </span>
                                  {item.isUnavailable && (
                                    <span className="block text-[9px] font-bold text-amber-700">
                                      ({isGu ? 'સામેલ' : 'Included'})
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ));

              if (!hasEarlier) {
                return <div className="space-y-2.5">{renderGroups(groupedItems, 'all')}</div>;
              }

              const currentList = items.filter((i) => !i.isPreviousPurchase);
              const earlierList = items.filter((i) => Boolean(i.isPreviousPurchase));
              const currentSectionGroups = groupItemsByProduct(currentList);
              const earlierSectionGroups = groupItemsByProduct(earlierList);
              const currentSectionTotal = currentSectionGroups.reduce((s, g) => s + g.totalAmount, 0);
              const earlierSectionTotal = earlierSectionGroups.reduce((s, g) => s + g.totalAmount, 0);

              return (
                <>
                  {currentList.length > 0 && (
                    <div className="rounded-xl border border-blue-200 bg-blue-50/20 p-2 space-y-2">
                      <div className="flex items-center justify-between px-1 text-[11px] font-black uppercase tracking-wide text-blue-800">
                        <span>{isGu ? 'ચાલુ ખરીદી' : 'Current Purchase'} ({currentList.length})</span>
                        <span className="font-mono">₹{currentSectionTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="space-y-2">{renderGroups(currentSectionGroups, 'current')}</div>
                    </div>
                  )}

                  {earlierList.length > 0 && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50/30 p-2 space-y-2">
                      <div className="flex items-center justify-between px-1 text-[11px] font-black uppercase tracking-wide text-amber-800">
                        <span>{isGu ? 'અગાઉની ખરીદી' : 'Earlier Purchase'} ({earlierList.length})</span>
                        <span className="font-mono">₹{earlierSectionTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                      </div>
                      <div className="space-y-2">{renderGroups(earlierSectionGroups, 'earlier')}</div>
                    </div>
                  )}
                </>
              );
            })()}
          </div>
        )}
      </div>

      {/* 4.5 Dedicated Bill Note & Delivery Note Section (Compact & Collapsible) */}
      <div className="px-3 py-1 bg-slate-50 border-t border-slate-200 shrink-0 font-sans">
        {isNoteExpanded || customRemarks.trim() || isDeliveryNote ? (
          <div className="space-y-2 py-1">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-blue-600" />
                <span>{isGu ? 'બિલ ખાસ નોંધ / વિગત (વૈકલ્પિક)' : 'Bill Note / Remarks (Optional)'}</span>
              </label>

              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-white border border-slate-200 text-[10.5px] font-bold text-slate-700 hover:border-blue-300 cursor-pointer transition-colors shadow-2xs">
                  <input
                    type="checkbox"
                    checked={isDeliveryNote}
                    onChange={(e) => setIsDeliveryNote(e.target.checked)}
                    className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <span className={isDeliveryNote ? 'text-blue-700 font-extrabold' : 'text-slate-600'}>
                    {isGu ? 'ડિલિવરી નોંધ' : 'Delivery Note'}
                  </span>
                </label>
                {!customRemarks.trim() && !isDeliveryNote && (
                  <button
                    type="button"
                    onClick={() => setIsNoteExpanded(false)}
                    className="text-[10px] text-slate-400 hover:text-slate-600 font-bold px-1"
                    title="Close"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>

            {/* Delivery Note Dropdown & Receiver Name Section */}
            {isDeliveryNote && (
              <div className="p-2 rounded-lg bg-blue-50/70 border border-blue-200/90 space-y-1.5 animate-in fade-in duration-150">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-blue-900">
                    {isGu ? 'ડિલિવરી કોણ લઈ રહ્યું છે?' : 'Who is taking delivery?'}
                  </span>
                  <select
                    value={deliveryType}
                    onChange={(e) => setDeliveryType(e.target.value as 'SELF' | 'OTHER')}
                    className="px-2 py-0.5 text-base sm:text-xs font-bold rounded-lg border border-blue-300 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="SELF">{isGu ? 'ગ્રાહક પોતે (Self)' : 'Self (Customer)'}</option>
                    <option value="OTHER">{isGu ? 'અન્ય વ્યક્તિ (Other Person)' : 'Other Person'}</option>
                  </select>
                </div>

                {deliveryType === 'SELF' ? (
                  <div className="p-1 rounded-md bg-white border border-blue-100 flex items-center justify-between text-xs">
                    <span className="text-[10.5px] text-slate-500 font-semibold">{isGu ? 'લેનાર:' : 'Receiver:'}</span>
                    <span className="font-extrabold text-blue-900 truncate">
                      {activeProfile?.customer.name || (isGu ? 'ગ્રાહક (પોતે)' : 'Customer (Self)')}
                    </span>
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    <label className="block text-[10px] font-bold text-slate-600">
                      {isGu ? 'ડિલિવરી લેનાર વ્યક્તિનું નામ:' : "Receiver's Name (Other Person):"}
                    </label>
                    <input
                      type="text"
                      value={deliveryReceiverName}
                      onChange={(e) => setDeliveryReceiverName(e.target.value)}
                      placeholder={isGu ? 'દા.ત. વિજયભાઈ (ડ્રાઈવર / પાર્ટનર)' : 'e.g. Vijay (Driver / Staff)'}
                      className="w-full px-2 py-1 text-base sm:text-xs rounded-lg border border-blue-300 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                  </div>
                )}
              </div>
            )}

            <textarea
              rows={2}
              value={customRemarks}
              onChange={(e) => setCustomRemarks(e.target.value)}
              placeholder={
                isGu
                  ? isDeliveryNote
                    ? 'વધારાની સૂચના કે વિગત (વૈકલ્પિક)...'
                    : 'બિલમાં છાપવા માટે કોઈ ખાસ નોંધ કે ડિલિવરી વિગત ઉમેરો...'
                  : isDeliveryNote
                    ? 'Additional instructions or remarks (optional)...'
                    : 'Add special notes, delivery instructions or remarks (printed on invoice)...'
              }
              className="w-full p-2 text-xs rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 resize-none leading-relaxed"
            />
          </div>
        ) : (
          <div className="flex items-center justify-between py-0.5 text-xs text-slate-500">
            <button
              type="button"
              onClick={() => setIsNoteExpanded(true)}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold text-slate-600 hover:text-blue-600 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              <span>{isGu ? '+ ખાસ નોંધ ઉમેરો (વૈકલ્પિક)' : '+ Add Note / Remarks (Optional)'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsNoteExpanded(true);
                setIsDeliveryNote(true);
              }}
              className="text-[10.5px] font-bold text-slate-500 hover:text-blue-600 underline cursor-pointer"
            >
              {isGu ? 'ડિલિવરી નોંધ' : 'Delivery Note'}
            </button>
          </div>
        )}
      </div>

      {/* 5. Sticky Bottom Footer: Compact Calculation, Payment & Confirm */}
      <div className={`bg-slate-50 px-3 py-1.5 border-t border-slate-200/90 shrink-0 space-y-1.5 ${isModal ? 'pb-[max(1rem,env(safe-area-inset-bottom))]' : ''}`}>
        {/* Calculation summary */}
        <div className="space-y-0.5 text-[11px]">
          <div className="flex justify-between text-slate-600">
            <span>
              {isGu ? `સબટોટલ (${totalQuantity} નંગ):` : `Subtotal (${totalQuantity} units):`}
            </span>
            <span className="font-bold text-slate-900">
              ₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
          </div>

          <div className="flex justify-between items-center gap-2 text-slate-600">
            <span>
              {isGu ? 'અગાઉનું બેલેન્સ:' : 'Previous Balance:'}
            </span>

            {isEditingPrevDue && activeProfile && onEditPreviousDue ? (
              <div className="flex items-center gap-1">
                <span className="text-xs font-bold text-slate-600">₹</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min={Math.max(0, Number(previousBalance.toFixed(2)))}
                  value={prevDueDraft}
                  onChange={(e) => setPrevDueDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void applyManualPrevDue();
                    } else if (e.key === 'Escape') {
                      setIsEditingPrevDue(false);
                    }
                  }}
                  className="w-24 rounded-lg border border-blue-300 bg-white px-2 py-0.5 text-base sm:text-xs font-bold text-right text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="button"
                  disabled={isSavingPrevDue}
                  onClick={() => void applyManualPrevDue()}
                  className="p-1 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white disabled:opacity-50 cursor-pointer"
                  title={isGu ? 'સાચવો' : 'Save'}
                >
                  {isSavingPrevDue ? <Loader2 className="w-3 h-3 animate-spin" /> : <Check className="w-3 h-3" />}
                </button>
                <button
                  type="button"
                  disabled={isSavingPrevDue}
                  onClick={() => setIsEditingPrevDue(false)}
                  className="p-1 rounded-md bg-slate-200 hover:bg-slate-300 text-slate-700 disabled:opacity-50 cursor-pointer"
                  title={isGu ? 'રદ કરો' : 'Cancel'}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                {previousBalance > 0 ? (
                  <span className="font-bold text-red-600">
                    + ₹{previousBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })} ({isGu ? 'બાકી' : 'Due'})
                  </span>
                ) : previousBalance < 0 ? (
                  <span className="font-bold text-emerald-600">
                    - ₹{Math.abs(previousBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })} ({isGu ? 'જમા' : 'Credit'})
                  </span>
                ) : (
                  <span className="font-bold text-slate-700">₹0.00</span>
                )}
                {activeProfile && onEditPreviousDue && (
                  <button
                    type="button"
                    onClick={() => {
                      setPrevDueDraft(String(Math.max(0, Number(previousBalance.toFixed(2)))));
                      setIsEditingPrevDue(true);
                    }}
                    className="p-1 rounded-md bg-blue-50 hover:bg-blue-100 border border-blue-300 text-blue-700 transition-colors cursor-pointer shadow-2xs"
                    title={isGu ? 'અગાઉની બાકી રકમ એડિટ કરો' : 'Edit previous due amount'}
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex justify-between text-slate-900 font-extrabold border-t border-slate-200 pt-1 text-xs">
            <span>
              {isGu ? 'ચાલુ બિલની રકમ:' : 'Current Bill Total:'}
            </span>
            <span className="text-blue-700 text-[13px]">
              ₹{currentBillAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </span>
          </div>
        </div>

        {/* Compact Single-Row Payment Input + Method + Quick Pills */}
        <div className="flex items-center gap-1 pt-1 border-t border-slate-200">
          <div className="relative flex-1 min-w-0">
            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400 pointer-events-none">₹</span>
            <input
              type="number"
              step="any"
              min={0}
              title={isGu ? 'મળેલ રકમ (₹)' : 'Payment Received (₹)'}
              placeholder={isGu ? 'મળેલ રકમ' : 'Paid ₹'}
              value={paymentReceived}
              onChange={(e) => {
                const val = e.target.value;
                setPaymentReceived(val);
                const num = parseFloat(val) || 0;
                if (num > 0 && paymentMethod === 'PENDING') {
                  setPaymentMethod('CASH');
                } else if (num <= 0 && paymentMethod !== 'PENDING') {
                  setPaymentMethod('PENDING');
                }
              }}
              className="w-full pl-5 pr-1.5 py-1 text-xs font-black rounded-lg border border-slate-300 bg-white text-emerald-700 focus:outline-none focus:border-blue-500"
            />
          </div>

          <select
            value={paymentMethod}
            onChange={(e) => {
              const val = e.target.value as 'CASH' | 'UPI' | 'BANK_TRANSFER' | 'OTHER' | 'PENDING';
              setPaymentMethod(val);
              if (val === 'PENDING') {
                setPaymentReceived('0');
              }
            }}
            className="w-[82px] shrink-0 px-1.5 py-1 text-[11px] font-bold rounded-lg border border-slate-300 bg-white text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="CASH">{isGu ? 'રોકડ' : 'Cash'}</option>
            <option value="UPI">UPI</option>
            <option value="BANK_TRANSFER">{isGu ? 'બેંક' : 'Bank'}</option>
            <option value="PENDING">{isGu ? 'બાકી' : 'Pending'}</option>
            <option value="OTHER">{isGu ? 'અન્ય' : 'Other'}</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setPaymentReceived(String(totalPayable));
              if (totalPayable > 0 && paymentMethod === 'PENDING') {
                setPaymentMethod('CASH');
              } else if (totalPayable <= 0) {
                setPaymentMethod('PENDING');
              }
            }}
            title={isGu ? `પૂરું (₹${totalPayable})` : `Full (₹${totalPayable})`}
            className={`px-2 py-1 rounded-lg text-[10.5px] font-extrabold border transition-all cursor-pointer shrink-0 whitespace-nowrap ${paymentMethod !== 'PENDING' && Number(paymentReceived) === totalPayable && totalPayable > 0
              ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300'
              }`}
          >
            {isGu ? 'પૂરું' : 'Full'}
          </button>

          <button
            type="button"
            onClick={() => {
              setPaymentReceived('0');
              setPaymentMethod('PENDING');
            }}
            title={isGu ? 'બાકી (₹0)' : 'Nil (₹0)'}
            className={`px-2 py-1 rounded-lg text-[10.5px] font-extrabold border transition-all cursor-pointer shrink-0 whitespace-nowrap ${paymentMethod === 'PENDING'
              ? 'bg-rose-600 text-white border-rose-700 shadow-xs'
              : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-300'
              }`}
          >
            {isGu ? 'બાકી' : 'Nil'}
          </button>
        </div>

        {/* Compact Final Balance Box */}
        <div
          className={`px-2.5 py-1 rounded-lg border shadow-2xs ${finalBalance > 0
            ? 'bg-red-50/75 border-red-200 text-slate-900'
            : finalBalance < 0
              ? 'bg-emerald-50/75 border-emerald-200 text-slate-900'
              : 'bg-blue-50/75 border-blue-200 text-slate-900'
            }`}
        >
          <div className="flex justify-between items-baseline">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
              {finalBalance > 0
                ? (isGu ? 'આખરી બાકી (Due):' : 'Final Due:')
                : finalBalance < 0
                  ? (isGu ? 'આખરી જમા (Credit):' : 'Final Credit:')
                  : (isGu ? '✓ સંપૂર્ણ ચૂકવેલ છે:' : '✓ Fully Paid:')}
            </span>
            <span
              className={`text-sm sm:text-[15px] font-black tabular-nums ${finalBalance > 0
                ? 'text-red-700'
                : finalBalance < 0
                  ? 'text-emerald-700'
                  : 'text-slate-900'
                }`}
            >
              ₹{Math.abs(finalBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              {finalBalance > 0 ? (isGu ? ' (બાકી)' : ' (Due)') : finalBalance < 0 ? (isGu ? ' (જમા)' : ' (Cr)') : ''}
            </span>
          </div>
        </div>

        {/* Action Buttons: Slip Mode OR Save Pending Slip + Review & Confirm Bill */}
        {isSlipMode ? (
          <div className="flex items-stretch gap-1.5">
            {onToggleSlipMode && (
              <button
                type="button"
                onClick={onToggleSlipMode}
                disabled={isSavingChallan}
                className="px-3 py-2.5 rounded-xl font-extrabold text-xs border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 flex items-center justify-center gap-1 transition-all active:scale-95 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                <span>{isGu ? 'બંધ કરો' : 'Close'}</span>
              </button>
            )}
            {onSavePendingChallan && (
              <button
                type="button"
                onClick={onSavePendingChallan}
                disabled={!activeProfile || items.length === 0 || isSavingChallan}
                className={`flex-1 py-2.5 px-4 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md transition-all active:scale-95 cursor-pointer ${!activeProfile || items.length === 0 || isSavingChallan
                  ? 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-600/20'
                  }`}
              >
                {isSavingChallan ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <BookmarkPlus className="w-4 h-4" />
                )}
                <span>{isGu ? 'ચલણ સાચવો અને બંધ કરો' : 'Save Slip & Close'}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-stretch gap-1.5">
            {onSavePendingChallan && (
              <button
                type="button"
                onClick={onSavePendingChallan}
                disabled={!activeProfile || items.length === 0 || isSavingChallan}
                title={isGu ? 'આ માલ બાકી ચલણ તરીકે સાચવો (આવતીકાલના બિલ માટે)' : 'Save goods as Pending Challan for tomorrow\'s bill'}
                className={`px-2.5 py-2 rounded-xl font-extrabold text-[11px] flex items-center justify-center gap-1 border transition-all active:scale-95 cursor-pointer shrink-0 ${!activeProfile || items.length === 0 || isSavingChallan
                  ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
                  }`}
              >
                {isSavingChallan ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <BookmarkPlus className="w-3.5 h-3.5" />
                )}
                <span>{isGu ? 'ચલણ સાચવો' : 'Save Slip'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onReviewBill}
              disabled={!activeProfile || items.length === 0}
              className={`flex-1 py-2.5 px-4 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-md transition-all active:scale-95 cursor-pointer ${!activeProfile || items.length === 0
                ? 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20'
                }`}
            >
              <span>
                {isGu ? 'બિલ તપાસો અને કન્ફર્મ કરો' : 'Review & Confirm Bill'}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Owner Bill Column Print Settings Modal (Configurable columns for customer print/PDF) */}
      {isColumnSettingsOpen && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200">
          <div
            className="fixed inset-0"
            onClick={() => setIsColumnSettingsOpen(false)}
          />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-10 flex flex-col animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-50 via-white to-slate-50 border-b border-slate-200 px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shadow-2xs">
                  <Settings className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-extrabold text-sm text-slate-900 leading-tight">
                    {isGu ? 'ગ્રાહક બિલ પ્રિન્ટ કોલમ સેટિંગ' : 'Customer Bill Print Columns'}
                  </h4>
                  <p className="text-[11px] text-slate-500 font-semibold leading-tight">
                    {isGu ? 'ગ્રાહકને આપવાના બિલમાં કઈ કોલમ્સ રાખવી તે પસંદ કરો' : 'Choose which columns to print on customer invoices'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsColumnSettingsOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* General Settings: Bill Language & Print Style */}
            <div className="p-3.5 border-b border-slate-200 bg-slate-50/80 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Languages className="w-4 h-4 text-blue-600 shrink-0" />
                  <div>
                    <span className="font-extrabold text-xs text-slate-900 block">
                      {isGu ? 'બિલ ભાષા (Bill Language)' : 'Bill Language'}
                    </span>
                    <span className="text-[10.5px] text-slate-500">
                      {isGu ? 'પ્રિન્ટ અને સ્ક્રીન પર ભાષા પસંદ કરો' : 'Language for print & display'}
                    </span>
                  </div>
                </div>
                <div className="inline-flex rounded-lg bg-white p-0.5 border border-slate-300 shadow-2xs shrink-0">
                  <button
                    type="button"
                    onClick={() => setBillLang('en')}
                    className={`px-2.5 py-1 rounded text-xs font-black transition-all cursor-pointer ${billLang === 'en'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                      }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillLang('gu')}
                    className={`px-2.5 py-1 rounded text-xs font-black transition-all cursor-pointer ${billLang === 'gu'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                      }`}
                  >
                    ગુજરાતી
                  </button>
                </div>
              </div>

              {/* PDF Column Layout: Single Column vs Double Column */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200/70">
                <div className="flex items-center gap-2">
                  <Columns2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <div>
                    <span className="font-extrabold text-xs text-slate-900 block">
                      {isGu ? 'બિલ કૉલમ લેઆઉટ (PDF Layout)' : 'Invoice PDF Layout'}
                    </span>
                    <span className="text-[10.5px] text-slate-500">
                      {isGu ? 'વધુ આઇટમ્સ એક જ પેજમાં સમાવવા ડબલ કૉલમ પસંદ કરો' : 'Use 2 Columns to fit more items on 1 page'}
                    </span>
                  </div>
                </div>
                <div className="inline-flex rounded-lg bg-white p-0.5 border border-slate-300 shadow-2xs shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSetLayoutMode('single')}
                    className={`px-2.5 py-1 rounded text-xs font-black transition-all cursor-pointer ${pdfLayoutMode === 'single'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                      }`}
                  >
                    {isGu ? '૧-કૉલમ' : '1 Column'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetLayoutMode('double')}
                    className={`px-2.5 py-1 rounded text-xs font-black transition-all cursor-pointer ${pdfLayoutMode === 'double'
                      ? 'bg-blue-600 text-white shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                      }`}
                  >
                    {isGu ? '૨-કૉલમ (ડબલ)' : '2 Columns'}
                  </button>
                </div>
              </div>
            </div>

            {/* Column Options List */}
            <div className="p-4 space-y-2.5 max-h-[50vh] overflow-y-auto">
              {/* Option: Unit Rate (Highlighted with prominent banner - exact user request!) */}
              <div className={`p-3 rounded-xl border transition-all ${!columnSettings.showRate ? 'bg-amber-50/80 border-amber-300' : 'bg-white border-slate-200 hover:border-slate-300'}`}>
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={columnSettings.showRate}
                    onChange={() => toggleColumn('showRate')}
                    className="mt-0.5 w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-xs text-slate-900">
                        {isGu ? 'ભાવ / યુનિટ દર (Unit Rate)' : 'Unit Rate (Per piece wholesale price)'}
                      </span>
                      {!columnSettings.showRate ? (
                        <span className="text-[10px] font-black bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded">
                          {isGu ? 'છુપાવેલ (Hidden)' : 'Hidden'}
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-slate-500">
                          {isGu ? 'દેખાશે' : 'Visible'}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      {isGu
                        ? 'જો તમે ગ્રાહકને નંગનો ભાવ છુપાવવા માંગતા હોવ તો આ અનચેક કરો. બિલમાં ફક્ત નામ, વેરિઅન્ટ, જથ્થો અને કુલ રકમ જ છપાશે.'
                        : 'Uncheck if you do not want to show per-piece wholesale rate to customer. Only Name, Variant, Quantity, and Amount will be printed.'}
                    </p>
                  </div>
                </label>
              </div>

              {/* Option: Variant / Pack */}
              <div className="p-2.5 rounded-xl border border-slate-200 hover:border-slate-300 bg-white transition-all">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={columnSettings.showVariant}
                    onChange={() => toggleColumn('showVariant')}
                    className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="font-extrabold text-xs text-slate-900">
                      {isGu ? 'વેરિઅન્ટ / પેકિંગ (Variant / Pack)' : 'Variant / Pack'}
                    </span>
                    <span className="text-[10.5px] text-slate-500 ml-2">
                      {isGu ? '(દા.ત. 1 Pack, 20 pcs)' : '(e.g. 1 Pack, 20 pcs)'}
                    </span>
                  </div>
                </label>
              </div>

              {/* Option: Serial Number / Index */}
              <div className="p-2.5 rounded-xl border border-slate-200 hover:border-slate-300 bg-white transition-all">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={columnSettings.showIndex}
                    onChange={() => toggleColumn('showIndex')}
                    className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="font-extrabold text-xs text-slate-900">
                      {isGu ? 'ક્રમ નંબર (# / Sr. No)' : 'Serial Number (# / Sr. No)'}
                    </span>
                  </div>
                </label>
              </div>

              {/* Option: Product Name */}
              <div className="p-2.5 rounded-xl border border-slate-200 hover:border-slate-300 bg-white transition-all">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={columnSettings.showProduct}
                    onChange={() => toggleColumn('showProduct')}
                    className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="font-extrabold text-xs text-slate-900">
                      {isGu ? 'પ્રોડક્ટનું નામ (Product Name)' : 'Product Name'}
                    </span>
                  </div>
                </label>
              </div>

              {/* Option: Quantity */}
              <div className="p-2.5 rounded-xl border border-slate-200 hover:border-slate-300 bg-white transition-all">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={columnSettings.showQty}
                    onChange={() => toggleColumn('showQty')}
                    className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="font-extrabold text-xs text-slate-900">
                      {isGu ? 'જથ્થો / નંગ (Quantity)' : 'Quantity (Qty)'}
                    </span>
                  </div>
                </label>
              </div>

              {/* Option: Amount */}
              <div className="p-2.5 rounded-xl border border-slate-200 hover:border-slate-300 bg-white transition-all">
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={columnSettings.showAmount}
                    onChange={() => toggleColumn('showAmount')}
                    className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="font-extrabold text-xs text-slate-900">
                      {isGu ? 'કુલ રકમ (Total Amount)' : 'Total Amount'}
                    </span>
                  </div>
                </label>
              </div>

              {/* GST Settings Section: Our Shop GST */}
              <div className="pt-2 border-t border-slate-200 space-y-2.5">
                <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-indigo-700">
                  {isGu ? 'દુકાનનો GST નંબર (બિલમાં પ્રિન્ટ માટે)' : 'Shop GST Number (For Invoice PDF)'}
                </p>

                {/* Our GST Number */}
                <div className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2">
                  <label className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={gstSettings.showOurGst}
                      onChange={(e) => updateGstSettings({ showOurGst: e.target.checked })}
                      className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
                    />
                    <span className="font-extrabold text-xs text-slate-900">
                      {isGu ? 'અમારો GST નંબર બતાવો (Our GSTIN)' : 'Show Our GST Number (Our GSTIN)'}
                    </span>
                  </label>
                  <input
                    type="text"
                    value={gstSettings.ourGstNumber}
                    onChange={(e) => updateGstSettings({ ourGstNumber: e.target.value.toUpperCase() })}
                    placeholder={isGu ? 'દા.ત. 24XXXXX1234X1Z5' : 'e.g. 24XXXXX1234X1Z5'}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base sm:text-xs font-mono font-bold text-slate-900 uppercase placeholder:font-sans placeholder:normal-case focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* Live Table Header Preview */}
            <div className="bg-slate-50 border-t border-slate-200 px-4 py-2.5">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 mb-1.5">
                {isGu ? 'પ્રિન્ટ ટેબલ પ્રિવ્યુ:' : 'Print Table Header Preview:'}
              </p>
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 overflow-x-auto pb-0.5">
                {columnSettings.showIndex && (
                  <span className="px-2 py-0.5 bg-white border border-slate-200 rounded shrink-0 shadow-2xs">#</span>
                )}
                {columnSettings.showProduct && (
                  <span className="px-2 py-0.5 bg-white border border-slate-200 rounded shrink-0 shadow-2xs">Product</span>
                )}
                {columnSettings.showVariant && (
                  <span className="px-2 py-0.5 bg-white border border-slate-200 rounded shrink-0 shadow-2xs">Variant</span>
                )}
                {columnSettings.showQty && (
                  <span className="px-2 py-0.5 bg-white border border-slate-200 rounded shrink-0 shadow-2xs">Qty</span>
                )}
                {columnSettings.showRate && (
                  <span className="px-2 py-0.5 bg-white border border-slate-200 rounded shrink-0 shadow-2xs">Rate</span>
                )}
                {columnSettings.showAmount && (
                  <span className="px-2 py-0.5 bg-white border border-slate-200 rounded shrink-0 shadow-2xs">Amount</span>
                )}
              </div>
            </div>

            {/* Footer Buttons */}
            <div className="border-t border-slate-200 p-3 bg-white flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={resetColumns}
                className="flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 px-3 py-2 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{isGu ? 'બધા રીસેટ' : 'Reset All'}</span>
              </button>

              <button
                type="button"
                onClick={() => setIsColumnSettingsOpen(false)}
                className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow-sm hover:shadow transition-all cursor-pointer"
              >
                {isGu ? 'સાચવો / પૂર્ણ (Done)' : 'Done'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
