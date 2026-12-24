'use client';

import React from 'react';
import { 
  X, 
  FileText, 
  ArrowRight, 
  Loader2, 
  ShoppingBag
} from 'lucide-react';
import { 
  BillLanguage, 
  formatProductForLanguage, 
  formatVariantForLanguage,
  ensureEnglishDigits
} from '@/lib/invoicePdfGenerator';

interface BillConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isConfirming: boolean;
  customerName: string;
  customerPhone: string;
  customerAddress?: string | null;
  items: any[];
  subtotal: number;
  previousBalance: number;
  currentBillAmount: number;
  paymentReceived: number;
  finalBalance: number;
  paymentMethod: string;
  billLang: BillLanguage;
  setBillLang: (lang: BillLanguage) => void;
}

export default function BillConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  isConfirming,
  customerName,
  customerPhone,
  customerAddress,
  items,
  subtotal,
  previousBalance,
  currentBillAmount,
  paymentReceived,
  finalBalance,
  paymentMethod,
  billLang,
  setBillLang,
}: BillConfirmationModalProps) {
  if (!isOpen) return null;

  const isGu = billLang === 'gu';

  const paymentMethodLabel = (() => {
    const pm = (paymentMethod || 'CASH').toUpperCase();
    if (isGu) {
      if (pm === 'CASH') return 'રોકડ (Cash)';
      if (pm === 'UPI') return 'યુપીઆઈ (UPI)';
      if (pm === 'BANK_TRANSFER') return 'બેંક (Bank)';
      if (pm === 'PENDING') return 'બાકી (Pending)';
      return 'અન્ય (Other)';
    }
    if (pm === 'CASH') return 'Cash';
    if (pm === 'UPI') return 'UPI / Online';
    if (pm === 'BANK_TRANSFER') return 'Bank Transfer';
    if (pm === 'PENDING') return 'Pending';
    return 'Other';
  })();

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150">
      <div 
        className="fixed inset-0" 
        onClick={isConfirming ? undefined : onClose} 
      />

      <div className="relative w-full max-w-xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-10 max-h-[92vh] flex flex-col animate-in zoom-in-95 duration-150 font-sans">
        {/* Light Mode Header */}
        <div className="bg-slate-50 border-b border-slate-200 text-slate-900 px-5 py-3.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-extrabold text-sm sm:text-base leading-tight text-slate-900">
                {isGu ? 'બિલ સમીક્ષા અને કન્ફર્મેશન' : 'Review & Confirm Bill'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {isGu ? 'બિલ અને બેલેન્સ હિસાબ ચકાસીને PDF બનાવો' : 'Verify items and balance adjustments before finalizing'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isConfirming}
            className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
          {/* Customer Box */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between flex-wrap gap-2">
            <div>
              <p className="text-[10px] uppercase font-bold text-slate-400">
                {isGu ? 'બિલ મેળવનાર ગ્રાહક' : 'Bill To Customer'}
              </p>
              <p className="text-sm font-black text-slate-900">{customerName}</p>
              <p className="text-[11px] text-slate-600 font-mono">
                {ensureEnglishDigits(customerPhone)} {customerAddress ? `• ${customerAddress}` : ''}
              </p>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg">
                {isGu ? `ચુકવણી: ${paymentMethodLabel}` : `Payment: ${paymentMethodLabel}`}
              </span>
            </div>
          </div>

          {/* Products Summary Table */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between font-bold text-slate-700">
              <div className="flex items-center gap-1.5">
                <ShoppingBag className="w-3.5 h-3.5 text-blue-600" />
                <span>
                  {isGu ? `પ્રોડક્ટ્સની યાદી (${items.length} આઇટમ્સ)` : `Product Items (${items.length})`}
                </span>
              </div>
              <span>{isGu ? 'કુલ રકમ' : 'Line Total'}</span>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden max-h-60 overflow-y-auto divide-y divide-slate-200">
              {(() => {
                const currentItems = items.filter((it) => !it.isPreviousPurchase);
                const earlierItems = items.filter((it) => Boolean(it.isPreviousPurchase));
                const calcSectionTotal = (list: any[]) =>
                  list.reduce((sum, it) => {
                    const excluded = Boolean(it.isUnavailable) && it.includeUnavailablePrice === false;
                    return sum + (excluded ? 0 : Number(it.quantity) * Number(it.unitPrice));
                  }, 0);

                const renderSection = (
                  list: any[],
                  title: string,
                  isEarlier: boolean
                ) => {
                  if (list.length === 0) return null;
                  const sectionTotal = calcSectionTotal(list);
                  return (
                    <div>
                      {(earlierItems.length > 0) && (
                        <div
                          className={`px-2.5 py-1.5 flex items-center justify-between text-[10.5px] font-black uppercase tracking-wide border-b ${
                            isEarlier
                              ? 'bg-amber-50 text-amber-900 border-amber-200'
                              : 'bg-blue-50 text-blue-900 border-blue-200'
                          }`}
                        >
                          <span>
                            {title} ({list.length})
                          </span>
                          <span className="font-mono">
                            ₹{sectionTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      )}
                      <div className="divide-y divide-slate-100">
                        {list.map((item, idx) => {
                          const prodName = formatProductForLanguage(
                            item.rawProductName || item.productName,
                            billLang,
                            item.productNameGu
                          );
                          const varName = formatVariantForLanguage(
                            item.rawVariantName || item.variantName,
                            item.pcs,
                            billLang,
                            item.variantNameGu,
                            item.mrp
                          );
                          const isUnavailable = Boolean(item.isUnavailable);
                          const isPriceExcluded = isUnavailable && item.includeUnavailablePrice === false;

                          return (
                            <div
                              key={`${isEarlier ? 'earlier' : 'current'}-${idx}`}
                              className={`p-2.5 flex items-center justify-between gap-2 ${
                                isUnavailable
                                  ? 'bg-amber-50/70 border-l-2 border-l-amber-500'
                                  : isEarlier
                                    ? 'bg-amber-50/25'
                                    : 'bg-white'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <p className="font-extrabold text-slate-900 truncate">
                                    {idx + 1}. {prodName}
                                  </p>
                                  {isUnavailable && (
                                    <span className="text-[9px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 px-1.5 py-0.2 rounded uppercase">
                                      {isGu ? 'હાજર નથી' : 'Unavailable'}
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-slate-500">
                                  {varName} • {item.quantity} × ₹{item.unitPrice}
                                </p>
                              </div>
                              <div className="shrink-0 text-right">
                                {isPriceExcluded ? (
                                  <div>
                                    <span className="text-[11px] text-slate-400 line-through">
                                      ₹{(item.quantity * item.unitPrice).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                    </span>
                                    <span className="block font-black text-red-600 text-xs">
                                      ₹0.00 ({isGu ? 'બાકાત' : 'Excluded'})
                                    </span>
                                  </div>
                                ) : (
                                  <div>
                                    <span className="font-black text-slate-900 text-sm">
                                      ₹{(item.quantity * item.unitPrice).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                    </span>
                                    {isUnavailable && (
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
                  );
                };

                return (
                  <>
                    {renderSection(currentItems, isGu ? 'ચાલુ ખરીદી' : 'Current Purchase', false)}
                    {renderSection(earlierItems, isGu ? 'અગાઉની ખરીદી' : 'Earlier Purchase', true)}
                  </>
                );
              })()}
            </div>
          </div>

          {/* Account Balance Calculations Box */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
            <div className="flex justify-between text-slate-600">
              <span>{isGu ? 'સબટોટલ (Subtotal):' : 'Subtotal:'}</span>
              <span className="font-bold text-slate-900">
                ₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div className="flex justify-between items-center text-slate-600">
              <span>{isGu ? 'અગાઉનું બેલેન્સ:' : 'Previous Balance:'}</span>
              <span className={`font-bold ${previousBalance > 0 ? 'text-red-600' : previousBalance < 0 ? 'text-emerald-600' : 'text-slate-900'}`}>
                {previousBalance > 0
                  ? `+ ₹${previousBalance.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (${isGu ? 'બાકી' : 'Due'})`
                  : previousBalance < 0
                  ? `- ₹${Math.abs(previousBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })} (${isGu ? 'જમા' : 'Credit'})`
                  : '₹0.00'}
              </span>
            </div>

            <div className="flex justify-between text-slate-800 font-bold border-t border-slate-200 pt-1.5">
              <span>{isGu ? 'ચાલુ બિલની રકમ:' : 'Current Bill Total:'}</span>
              <span className="text-blue-700 text-sm">
                ₹{currentBillAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
            </div>

            <div className="flex justify-between text-emerald-700 font-bold">
              <span>{isGu ? `મળેલ રકમ (${paymentMethodLabel}):` : `Payment Received (${paymentMethodLabel}):`}</span>
              <span>- ₹{paymentReceived.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
            </div>

            {/* Final Balance Highlight */}
            <div className={`p-2.5 rounded-lg border mt-2 flex items-center justify-between ${
              finalBalance > 0
                ? 'bg-red-50 border-red-200 text-red-900'
                : finalBalance < 0
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-blue-50 border-blue-200 text-blue-900'
            }`}>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider">
                  {finalBalance > 0 
                    ? (isGu ? 'આખરી બાકી રકમ (Final Due)' : 'Final Outstanding Due') 
                    : finalBalance < 0 
                    ? (isGu ? 'આખરી જમા રકમ (Final Credit)' : 'Final Advance Credit') 
                    : (isGu ? 'આખરી હિસાબ' : 'Final Balance')}
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {finalBalance > 0
                    ? (isGu ? 'આ બિલ પછી ગ્રાહક તરફ આટલી રકમ બાકી રહેશે' : 'Customer owes this amount after this bill')
                    : finalBalance < 0
                    ? (isGu ? 'આ બિલ પછી ગ્રાહક પાસે એડવાન્સ જમા રહેશે' : 'Customer will have advance credit balance')
                    : (isGu ? 'બિલ સંપૂર્ણ ચૂકવાઈ ગયેલ છે, કોઈ બાકી નથી' : 'Bill is fully paid with zero pending balance')}
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-base sm:text-lg font-black tabular-nums">
                  ₹{Math.abs(finalBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
                <span className="block text-[10px] font-bold">
                  {finalBalance > 0 
                    ? (isGu ? 'બાકી' : 'DUE') 
                    : finalBalance < 0 
                    ? (isGu ? 'એડવાન્સ' : 'ADVANCE') 
                    : (isGu ? '✓ સંપૂર્ણ ચૂકવેલ છે' : '✓ FULLY PAID')}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-3 sm:p-4 bg-slate-100 border-t border-slate-200 flex gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={isConfirming}
            className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
          >
            {isGu ? 'રદ કરો / સુધારો' : 'Cancel / Edit Bill'}
          </button>

          <button
            type="button"
            onClick={onConfirm}
            disabled={isConfirming}
            className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {isConfirming ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{isGu ? 'બિલ અને લેજર સેવ થઈ રહ્યું છે...' : 'Generating Bill & Ledger...'}</span>
              </>
            ) : (
              <>
                <span>
                  {isGu 
                    ? 'બિલ કન્ફર્મ કરો અને PDF બનાવો' 
                    : 'Confirm & Generate PDF'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Center Loading Modal Overlay while finalizing and generating bill */}
      {isConfirming && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[1px] animate-in fade-in duration-150">
          <div className="relative z-10 flex flex-col items-center justify-center w-52 h-36 bg-white/98 backdrop-blur-md rounded-2xl shadow-2xl border border-slate-200 text-center animate-in zoom-in-95 duration-150 px-4">
            <div className="p-3 rounded-xl bg-blue-50 text-blue-600 mb-2 border border-blue-100 shadow-2xs">
              <Loader2 className="h-6 w-6 animate-spin stroke-[2.5]" />
            </div>
            <p className="text-xs font-black text-slate-900 tracking-tight">
              {isGu ? 'બિલ સેવ થઈ રહ્યું છે...' : 'Creating Bill...'}
            </p>
            <p className="text-[10px] font-bold text-blue-600 mt-0.5">
              {isGu ? 'ખાતાવહી અપડેટ થાય છે...' : 'Updating Ledger...'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
