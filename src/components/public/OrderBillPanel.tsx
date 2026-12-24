'use client';

import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Receipt,
  Trash2,
  Plus,
  Minus,
  ShoppingBag,
  User,
  X,
  AlertCircle,
  Copy,
  Check,
  Download,
  FileText,
  Info,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { formatWhatsAppHref } from '@/lib/shopSettings';
import {
  groupCartItems,
  buildSimpleWhatsAppMessage
} from '@/lib/billImageGenerator';
import {
  downloadInvoicePdf,
  formatPdfFilename,
  BillLanguage,
  ensureEnglishDigits
} from '@/lib/invoicePdfGenerator';
import { toast } from 'sonner';
import QuantityStepperInput from '@/components/common/QuantityStepperInput';

interface CatalogProductLite {
  id: string;
  name: string;
  nameGu?: string | null;
  variants?: unknown;
}

interface OrderBillPanelProps {
  onClose?: () => void;
  isModal?: boolean;
  maxHeightPx?: string;
  catalogProducts?: CatalogProductLite[];
}

export default function OrderBillPanel({
  onClose,
  isModal = false,
  maxHeightPx,
  catalogProducts = [],
}: OrderBillPanelProps) {
  const { lang } = useLanguage();
  const shop = useShopSettings();
  const {
    items,
    customerInfo,
    setCustomerInfo,
    updateQuantity,
    setQuantity,
    clearCart,
    totalItems,
    totalAmount
  } = useCart();

  const [formErrors, setFormErrors] = useState<{ name?: string; phone?: string }>({});
  const [copied, setCopied] = useState(false);
  const [hasDownloadedPdf, setHasDownloadedPdf] = useState(false);
  const [isLangModalOpen, setIsLangModalOpen] = useState(false);
  const [isCustomerCollapsed, setIsCustomerCollapsed] = useState(() => Boolean(customerInfo.name.trim()));
  const [lastEstNumber, setLastEstNumber] = useState<string>('');

  const handleInputChange = (field: 'name' | 'phone' | 'address' | 'note', value: string) => {
    const cleanValue = field === 'phone' ? ensureEnglishDigits(value) : value;
    setCustomerInfo((prev) => ({ ...prev, [field]: cleanValue }));
    if (formErrors[field as 'name' | 'phone']) {
      setFormErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  // Enrich cart items with live DB nameGu & variant nameGu so even previously saved localStorage items reflect live DB translations
  const resolvedItems = useMemo(() => {
    if (!catalogProducts || catalogProducts.length === 0) return items;

    const byId = new Map<string, CatalogProductLite>();
    const byName = new Map<string, CatalogProductLite>();
    for (const p of catalogProducts) {
      byId.set(p.id, p);
      if (p.name) byName.set(p.name, p);
    }

    return items.map((item) => {
      const dbProd = byId.get(item.productId) || byName.get(item.rawProductName || item.productName);
      if (!dbProd) return item;

      let parsedVars: Array<{ name?: string; nameGu?: string | null }> = [];
      if (Array.isArray(dbProd.variants)) {
        parsedVars = dbProd.variants as Array<{ name?: string; nameGu?: string | null }>;
      } else if (typeof dbProd.variants === 'string') {
        try {
          const parsed = JSON.parse(dbProd.variants);
          if (Array.isArray(parsed)) parsedVars = parsed;
        } catch {
          parsedVars = [];
        }
      }

      let resolvedVariantGu = item.variantNameGu ?? null;
      if (
        typeof item.variantIndex === 'number' &&
        item.variantIndex >= 0 &&
        parsedVars[item.variantIndex]?.nameGu
      ) {
        resolvedVariantGu = parsedVars[item.variantIndex].nameGu ?? null;
      } else if (parsedVars.length > 0) {
        const rawVar = item.rawVariantName || item.variantName;
        const matchedVar = parsedVars.find((v) => v?.name && v.name === rawVar);
        if (matchedVar?.nameGu) {
          resolvedVariantGu = matchedVar.nameGu;
        }
      }

      return {
        ...item,
        productNameGu: dbProd.nameGu ?? item.productNameGu ?? null,
        variantNameGu: resolvedVariantGu,
      };
    });
  }, [items, catalogProducts]);

  const groupedProducts = useMemo(() => {
    return groupCartItems(resolvedItems, lang);
  }, [resolvedItems, lang]);

  const validateInputs = (): boolean => {
    const errors: { name?: string; phone?: string } = {};

    if (!customerInfo.name.trim()) {
      errors.name = lang === 'gu' ? 'કૃપા કરીને તમારું નામ અથવા દુકાનનું નામ લખો' : 'Please enter your name or shop name';
    }

    if (!customerInfo.phone.trim() || customerInfo.phone.replace(/\D/g, '').length < 10) {
      errors.phone = lang === 'gu' ? 'માન્ય 10 અંકનો મોબાઇલ નંબર લખો' : 'Enter valid 10-digit mobile number';
    }

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      setIsCustomerCollapsed(false);
      return false;
    }
    return true;
  };

  const handleSendToOwnerWhatsApp = () => {
    const waBase = formatWhatsAppHref(shop.whatsapp || shop.phone);
    if (!waBase) {
      toast.error(lang === 'gu' ? 'દુકાનનો વોટ્સએપ નંબર સેટ કરેલ નથી' : 'Shop WhatsApp number is not configured');
      return;
    }

    if (items.length === 0) {
      const greeting =
        lang === 'gu'
          ? 'નમસ્તે, મને ઓર્ડર અંગે માહિતી જોઈએ છે.'
          : 'Hello, I would like to enquire about your products.';
      window.open(`${waBase}?text=${encodeURIComponent(greeting)}`, '_blank');
      return;
    }

    const cleanName = customerInfo.name.trim();
    if (!cleanName) {
      setFormErrors((prev) => ({
        ...prev,
        name: lang === 'gu' ? 'કૃપા કરીને તમારું નામ અથવા દુકાનનું નામ લખો' : 'Please enter your name or shop name',
      }));
      setIsCustomerCollapsed(false);
      toast.error(lang === 'gu' ? 'કૃપા કરીને તમારું નામ દાખલ કરો' : 'Please enter your name or shop name');
      return;
    }

    const refNum =
      lastEstNumber ||
      formatPdfFilename(cleanName, customerInfo.phone.trim(), new Date(), true).replace(/\.pdf$/i, '');

    const shortMsg =
      lang === 'gu'
        ? `# ${refNum}\nનામ: ${cleanName}\nઆઇટમ્સની સંખ્યા: ${totalItems}\nકુલ બિલ: ₹${totalAmount.toLocaleString('en-IN')}`
        : `# ${refNum}\nName: ${cleanName}\nNo. of items: ${totalItems}\nTotal Bill: ₹${totalAmount.toLocaleString('en-IN')}`;

    window.open(`${waBase}?text=${encodeURIComponent(shortMsg)}`, '_blank');
  };

  const handleDownloadPdf = (pdfLang: BillLanguage = lang) => {
    if (!validateInputs()) return;
    if (items.length === 0) return;

    const cleanName = customerInfo.name.trim();
    const cleanPhone = customerInfo.phone.trim();
    const cleanAddress = customerInfo.address.trim() || undefined;

    const now = new Date();
    const estFilename = formatPdfFilename(
      cleanName,
      cleanPhone,
      now,
      true
    );
    const estBillNumber = estFilename.replace(/\.pdf$/i, '');
    setLastEstNumber(estBillNumber);

    downloadInvoicePdf({
      billNumber: estBillNumber,
      shop,
      billDate: new Date(),
      customerName: cleanName,
      customerPhone: cleanPhone,
      customerAddress: cleanAddress,
      items: resolvedItems.map((i) => ({
        productName: i.productName,
        productNameGu: i.productNameGu,
        rawProductName: i.rawProductName || i.productName,
        variantName: i.variantName,
        variantNameGu: i.variantNameGu ?? null,
        rawVariantName: i.rawVariantName || i.variantName,
        pcs: i.pcs,
        mrp: i.mrp,
        quantity: i.quantity,
        unitPrice: i.price,
        totalPrice: i.quantity * i.price,
      })),
      subtotal: totalAmount,
      previousBalance: 0,
      currentBillAmount: totalAmount,
      paymentReceived: 0,
      finalBalance: totalAmount,
      paymentMethod: 'ORDER_ESTIMATE',
      notes: customerInfo.note?.trim() || undefined,
      language: pdfLang,
      layoutMode: resolvedItems.length > 15 ? 'double' : 'single',
      isEstimate: true,
    });

    setHasDownloadedPdf(true);
    toast.success(
      pdfLang === 'gu'
        ? 'એસ્ટીમેટ PDF તૈયાર છે! સેવ કરીને "માલિકને મોકલો" બટનથી વોટ્સએપ કરો.'
        : 'Estimation PDF ready! Save it, then tap "Send to Owner" to share via WhatsApp.'
    );
  };

  const handleCopyText = () => {
    if (resolvedItems.length === 0) return;
    const cleanName = customerInfo.name.trim();
    const cleanPhone = customerInfo.phone.trim();
    const refNum =
      lastEstNumber ||
      formatPdfFilename(cleanName || 'Customer', cleanPhone, new Date(), true).replace(/\.pdf$/i, '');

    const msg = buildSimpleWhatsAppMessage({
      customerInfo,
      items: resolvedItems,
      totalItems,
      totalAmount,
      lang,
      refNumber: refNum,
      shopNameEn: shop.shopNameEn,
      shopNameGu: shop.shopNameGu,
    });
    navigator.clipboard.writeText(msg).then(() => {
      setCopied(true);
      toast.success(lang === 'gu' ? 'માલની યાદી કોપી થઈ ગઈ!' : 'Requirement list copied to clipboard!');
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div
      className={`bg-white flex flex-col ${isModal
        ? 'h-full max-h-[84dvh] rounded-3xl overflow-hidden'
        : 'w-full h-full rounded-2xl border border-slate-200/90 shadow-xl overflow-hidden transition-shadow'
        }`}
      style={!isModal ? { height: '100%', minHeight: '100%', maxHeight: '100%' } : undefined}
    >
      {/* 1. Light Mode Header */}
      <div className="bg-gradient-to-r from-blue-50/90 via-white to-slate-50 border-b border-slate-200 text-slate-900 px-3.5 py-2.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 border border-blue-200/80 flex items-center justify-center shadow-2xs shrink-0">
            <Receipt className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className={`font-extrabold text-slate-900 tracking-tight leading-[1.45] truncate ${isModal ? 'text-sm sm:text-base' : 'text-[13px]'}`}>
              {lang === 'gu' ? 'જરૂરી માલની યાદી (અંદાજિત)' : 'Customer Order List (Approx.)'}
            </h3>
            <p className="text-[10.5px] text-slate-500 font-semibold leading-[1.4] truncate">
              {items.length === 0
                ? (lang === 'gu' ? 'કોઈ આઇટમ નથી' : 'No items yet')
                : `${groupedProducts.length} ${lang === 'gu' ? 'પ્રોડક્ટ' : 'products'} • ${totalItems} ${lang === 'gu' ? 'નંગ (પાકું બિલ નથી)' : 'units (Approx. list, not final bill)'}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => {
                clearCart();
                setHasDownloadedPdf(false);
              }}
              title={lang === 'gu' ? 'યાદી ખાલી કરો' : 'Clear List'}
              className="text-[11px] font-bold text-slate-500 hover:text-red-600 px-2 py-1 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
            >
              {lang === 'gu' ? 'ખાલી કરો' : 'Clear'}
            </button>
          )}

          {isModal && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* 2. Body: Pinned Customer Details + Full-Height Scrollable Ordered Products */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden" style={{ flex: '1 1 0%', minHeight: 0 }}>
        {/* Advisory Notice Strip */}
        <div className="shrink-0 px-3 pt-2.5 pb-1.5">
          <div className="px-2.5 py-1.5 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-900 text-[10.5px] leading-snug flex items-center gap-1.5 font-medium">
            <Info className="w-3.5 h-3.5 text-amber-600 shrink-0" />
            <span>
              {lang === 'gu'
                ? 'આ ગ્રાહકના જરૂરી માલની યાદી અને આશરે અંદાજિત કિંમત છે. બજાર ભાવ મુજબ ફેરફાર થઈ શકે છે.'
                : 'Customer requirement list & approximate costing. Daily rates may vary by wholesale market.'}
            </span>
          </div>
        </div>

        {/* Customer Information Form (Compact & Collapsible so Ordered Products always stays clearly visible) */}
        <div className="shrink-0 px-3.5 py-2 border-b border-slate-100 bg-slate-50/40">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-black text-slate-800 tracking-tight min-w-0">
              <User className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              <span className="truncate">{lang === 'gu' ? 'ગ્રાહક / દુકાનદારની વિગત' : 'Customer & Shop Details'}</span>
            </div>

            <button
              type="button"
              onClick={() => setIsCustomerCollapsed((prev) => !prev)}
              className="text-[10.5px] font-bold text-blue-600 hover:text-blue-700 bg-blue-50/80 hover:bg-blue-100/80 border border-blue-200/70 px-2 py-0.5 rounded-md flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
            >
              <span>
                {isCustomerCollapsed
                  ? (lang === 'gu' ? 'વિગત જુઓ' : 'Edit')
                  : (lang === 'gu' ? 'સંકોચો' : 'Hide')}
              </span>
              {isCustomerCollapsed ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            </button>
          </div>

          {isCustomerCollapsed ? (
            <button
              type="button"
              onClick={() => setIsCustomerCollapsed(false)}
              className="mt-1.5 w-full text-left px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-bold text-slate-700 truncate hover:border-blue-300 transition-colors cursor-pointer"
            >
              {customerInfo.name.trim() || customerInfo.phone.trim()
                ? `${customerInfo.name.trim() || (lang === 'gu' ? 'નામ બાકી' : 'No Name')}${customerInfo.phone.trim() ? ` • ${customerInfo.phone.trim()}` : ''}${customerInfo.address.trim() ? ` • ${customerInfo.address.trim()}` : ''}`
                : (lang === 'gu' ? 'ગ્રાહકનું નામ અને મોબાઇલ નંબર લખો...' : 'Tap to enter shop name & mobile number...')}
            </button>
          ) : (
            <div className="space-y-1.5 mt-1.5">
              <div>
                <label className="block text-[10.5px] font-bold text-slate-600 mb-1 leading-[1.45]">
                  {lang === 'gu' ? 'દુકાન અથવા તમારું નામ *' : 'Shop / Customer Name *'}
                </label>
                <input
                  type="text"
                  placeholder={lang === 'gu' ? 'દા.ત. શ્રી રામ પાન પાર્લર' : 'e.g. Shree Ram Pan Parlour'}
                  value={customerInfo.name}
                  onChange={(e) => handleInputChange('name', e.target.value)}
                  className={`w-full px-2.5 py-1.5 text-base sm:text-xs rounded-xl border bg-white focus:outline-none transition-all ${formErrors.name
                    ? 'border-red-400 ring-2 ring-red-400/20'
                    : 'border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20'
                    }`}
                />
                {formErrors.name && (
                  <p className="text-[10px] font-bold text-red-600 mt-0.5 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    {formErrors.name}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10.5px] font-bold text-slate-600 mb-1 leading-[1.45]">
                    {lang === 'gu' ? 'મોબાઇલ નંબર *' : 'Mobile Number *'}
                  </label>
                  <input
                    type="tel"
                    maxLength={10}
                    placeholder="98765xxxxx"
                    value={customerInfo.phone}
                    onChange={(e) => handleInputChange('phone', e.target.value)}
                    className={`w-full px-2.5 py-1.5 text-base sm:text-xs rounded-xl border bg-white focus:outline-none transition-all ${formErrors.phone
                      ? 'border-red-400 ring-2 ring-red-400/20'
                      : 'border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20'
                      }`}
                  />
                  {formErrors.phone && (
                    <p className="text-[10px] font-bold text-red-600 mt-0.5 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3 shrink-0" />
                      {formErrors.phone}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-[10.5px] font-bold text-slate-600 mb-1 leading-[1.45]">
                    {lang === 'gu' ? 'ગામ / સરનામું' : 'Area / Village'}
                  </label>
                  <input
                    type="text"
                    placeholder={lang === 'gu' ? 'મોરબી રોડ, રાજકોટ' : 'Morbi Road, Rajkot'}
                    value={customerInfo.address}
                    onChange={(e) => handleInputChange('address', e.target.value)}
                    className="w-full px-2.5 py-1.5 text-base sm:text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Grouped Order Items List (Expands cleanly into full remaining vertical height) */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden bg-slate-50/40" style={{ flex: '1 1 0%', minHeight: 0 }}>
          <div className="shrink-0 px-3.5 pt-2 pb-1.5 flex items-center justify-between text-xs font-black text-slate-800 tracking-tight bg-white border-b border-slate-100">
            <div className="flex items-center gap-1.5">
              <ShoppingBag className="w-3.5 h-3.5 text-blue-600" />
              <span>{lang === 'gu' ? 'ઓર્ડર કરેલ માલ' : 'Ordered Products'}</span>
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              {groupedProducts.length} {lang === 'gu' ? 'પ્રોડક્ટ' : 'items'}
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2 space-y-2" style={{ flex: '1 1 0%', minHeight: 0 }}>
            {items.length === 0 ? (
              <div className="py-6 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 px-3">
                <ShoppingBag className="w-7 h-7 text-slate-300 mx-auto mb-1" />
                <p className="text-xs font-bold text-slate-700">
                  {lang === 'gu' ? 'તમારી ઓર્ડર યાદી ખાલી છે' : 'Your estimate list is empty'}
                </p>
                <p className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5 max-w-xs mx-auto">
                  {lang === 'gu'
                    ? 'પ્રોડક્ટ્સ કાર્ડ પર "+ ઉમેરો" દબાવીને તમારા ઓર્ડર લિસ્ટમાં ઉમેરો.'
                    : 'Tap "+ Add" on any product card to add it to your requirement list.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 pr-0.5">
                {groupedProducts.map((group, pIdx) => (
                  <div
                    key={group.productId}
                    className="rounded-xl border border-slate-200/90 bg-white shadow-2xs overflow-hidden"
                  >
                    {/* Product Header */}
                    <div className="bg-slate-100/90 px-3 py-1.5 border-b border-slate-200 flex items-center justify-between gap-2">
                      <p className="font-extrabold text-slate-900 text-xs truncate">
                        {pIdx + 1}) {group.productName}
                      </p>
                      {group.items.length > 1 && (
                        <span className="text-[10px] font-bold text-slate-600 bg-white px-2 py-0.5 rounded border border-slate-200 shrink-0">
                          {group.items.length} {lang === 'gu' ? 'વેરિઅન્ટ' : 'variants'}
                        </span>
                      )}
                    </div>

                    {/* Variants Under This Product */}
                    <div className="divide-y divide-slate-100">
                      {group.items.map((v, vIdx) => (
                        <div
                          key={v.item.id}
                          className="p-2 flex items-center justify-between gap-2 text-xs hover:bg-slate-50/50 transition-colors"
                        >
                          <div className="min-w-0 flex-1 pl-1">
                            <p className="font-bold text-slate-800 text-[11px] sm:text-xs leading-snug">
                              {group.items.length > 1 ? `${vIdx + 1}) ` : ''}{v.variantLabel}
                            </p>
                            <p className="text-[11px] font-bold text-blue-700 mt-0.5">
                              ₹{v.price} <span className="text-slate-400 font-normal">/ {lang === 'gu' ? 'નંગ' : 'unit'}</span>
                            </p>
                          </div>

                          {/* Quantity Stepper with Direct Numeric Typing */}
                          <QuantityStepperInput
                            quantity={v.qty}
                            onUpdateQuantity={(delta) => updateQuantity(v.item.id, delta)}
                            onSetQuantity={(qty) => setQuantity(v.item.id, qty)}
                            lang={lang === 'gu' ? 'gu' : 'en'}
                            theme="light"
                          />

                          {/* Line Total */}
                          <div className="text-right shrink-0 min-w-[3rem]">
                            <span className="font-black text-slate-900 text-xs tabular-nums">
                              ₹{v.total.toLocaleString('en-IN')}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2.5 Dedicated Special Note Section (Independent Section, NOT inside product scroll) */}
      <div className="bg-slate-50/90 px-3.5 py-2 border-t border-slate-200/90 shrink-0 space-y-1 font-sans">
        <div className="flex items-center justify-between">
          <label className="text-[10.5px] font-bold text-slate-700 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-blue-600" />
            <span>{lang === 'gu' ? 'ખાસ નોંધ / અન્ય વસ્તુઓ (વૈકલ્પિક)' : 'Special Note / Extra Requirements (Optional)'}</span>
          </label>
          {customerInfo.note && (
            <button
              type="button"
              onClick={() => handleInputChange('note', '')}
              className="text-[10px] font-bold text-slate-400 hover:text-red-500 cursor-pointer"
            >
              {lang === 'gu' ? 'કાઢી નાખો' : 'Clear'}
            </button>
          )}
        </div>
        <textarea
          rows={1}
          value={customerInfo.note || ''}
          onChange={(e) => handleInputChange('note', e.target.value)}
          placeholder={
            lang === 'gu'
              ? 'જો લિસ્ટ સિવાય અન્ય કોઈ માલ જોઈતો હોય તો અહીં લખો...'
              : 'Extra items, specific brands, or delivery instructions...'
          }
          className="w-full px-2.5 py-1.5 text-xs rounded-xl border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-500 focus:border-blue-500 resize-none leading-relaxed transition-all"
        />
      </div>

      {/* 3. Sticky Bottom Footer Summary & Action Controls */}
      <div className={`bg-slate-50 px-3.5 py-2.5 border-t border-slate-200/90 shrink-0 space-y-1.5 ${isModal ? 'pb-[max(0.9rem,env(safe-area-inset-bottom))]' : ''}`}>
        <div className="flex items-baseline justify-between">
          <div>
            <span className="text-xs font-bold text-slate-700 block leading-tight">
              {lang === 'gu' ? 'આશરે અંદાજિત કિંમત:' : 'Approx. Estimated Cost:'}
            </span>
            <span className="text-[10px] text-slate-500 font-semibold">
              {lang === 'gu'
                ? '* આ પાકું બિલ નથી — બજારભાવ મુજબ ફેરફાર થઈ શકે છે'
                : '* Not a final bill — daily market rates apply'}
            </span>
          </div>
          <span className="text-lg sm:text-xl font-black text-slate-900 tabular-nums">
            ₹{totalAmount.toLocaleString('en-IN')}
          </span>
        </div>

        {/* Primary Action: 1. Get Estimation PDF (Bigger & Prominent) */}
        <button
          type="button"
          onClick={() => {
            if (validateInputs()) {
              setIsLangModalOpen(true);
            }
          }}
          disabled={items.length === 0}
          className={`w-full py-3.5 px-4 rounded-xl font-black text-sm flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer leading-snug ${items.length === 0
            ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
            : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/25'
            }`}
        >
          <Download className="w-5 h-5 shrink-0" />
          <span className="truncate">
            {lang === 'gu'
              ? '1. એસ્ટીમેટ PDF મેળવો'
              : '1. Get Estimation PDF'}
          </span>
        </button>

        {hasDownloadedPdf && items.length > 0 && (
          <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 text-center leading-snug">
            {lang === 'gu'
              ? 'PDF સેવ કર્યા પછી નીચે "માલિકને મોકલો" દબાવી વોટ્સએપમાં અટેચ કરો.'
              : 'PDF ready — save it, then tap "Send to Owner" & attach in WhatsApp.'}
          </div>
        )}

        {/* Secondary Row: 2. Send to Owner via WhatsApp & Copy List (Bigger & Taller) */}
        <div className="flex gap-2">
          {/* Send to Owner via WhatsApp */}
          <button
            type="button"
            onClick={handleSendToOwnerWhatsApp}
            className="flex-1 py-3 px-3.5 rounded-xl font-black text-xs sm:text-[13px] flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#20bd5a] text-white shadow-sm hover:shadow-md transition-all active:scale-95 cursor-pointer leading-snug"
            title={lang === 'gu' ? 'માલિકને વોટ્સએપ પર મોકલો' : 'Send estimate to owner on WhatsApp'}
          >
            <svg className="w-4.5 h-4.5 fill-current shrink-0" viewBox="0 0 24 24">
              <path d="M17.472 14.382c-.301-.15-1.782-.88-2.058-.98-.277-.1-.478-.15-.679.15-.201.3-.778.98-.954 1.18-.176.201-.352.226-.653.075-.301-.15-1.272-.469-2.423-1.496-.895-.798-1.5-1.785-1.676-2.086-.176-.301-.019-.464.132-.614.136-.135.301-.351.452-.527.15-.176.201-.301.301-.502.1-.201.05-.376-.025-.527-.075-.15-.678-1.633-.929-2.235-.245-.586-.494-.507-.678-.516l-.578-.01c-.201 0-.527.075-.803.376s-1.054 1.03-1.054 2.512 1.08 2.914 1.23 3.115c.15.201 2.125 3.245 5.15 4.552.719.31 1.28.496 1.718.635.722.23 1.379.197 1.899.12.579-.086 1.782-.728 2.033-1.431.251-.703.251-1.306.176-1.431-.075-.126-.276-.201-.577-.351zm-5.441 7.218c-1.848 0-3.66-.497-5.242-1.437l-.376-.223-3.896 1.022 1.04-3.797-.245-.39c-1.032-1.642-1.577-3.545-1.577-5.495 0-5.672 4.615-10.287 10.28-10.287 5.67 0 10.28 4.615 10.28 10.287 0 5.672-4.61 10.287-10.28 10.287z" />
            </svg>
            <span className="truncate">
              {lang === 'gu' ? '2. માલિકને વોટ્સએપ મોકલો' : '2. Send to Owner'}
            </span>
          </button>

          {/* Copy Plain Text */}
          <button
            type="button"
            onClick={handleCopyText}
            disabled={items.length === 0}
            className={`py-3 px-3.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 border transition-all active:scale-95 cursor-pointer shrink-0 ${items.length === 0
              ? 'border-slate-200 text-slate-400 cursor-not-allowed'
              : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700 shadow-xs'
              }`}
            title={lang === 'gu' ? 'માલની યાદી કોપી કરો' : 'Copy requirement list'}
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-emerald-600" />
                <span className="text-emerald-700 font-extrabold">{lang === 'gu' ? 'કોપી!' : 'Copied'}</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-slate-500" />
                <span>{lang === 'gu' ? 'યાદી કોપી' : 'Copy'}</span>
              </>
            )}
          </button>
        </div>

        <p className="text-[9.5px] text-center text-slate-400 leading-tight">
          {lang === 'gu'
            ? `* ગ્રાહકના જરૂરી માલની યાદી અને આશરે અંદાજિત કિંમત. ભાવ બજાર મુજબ બદલાઈ શકે છે. ${shop.ownerNameGu || shop.ownerNameEn || shop.shopNameGu || shop.shopNameEn}${shop.phone ? ` (${shop.phone})` : ''} દ્વારા કન્ફર્મ કરવામાં આવશે.`
            : `* Customer requirement list & approximate costing. Rates may vary according to market. Finalized by ${shop.ownerNameEn || shop.shopNameEn}${shop.phone ? ` (${shop.phone})` : ''}.`}
        </p>
      </div>

      {/* Language Selection Modal for Customer PDF Download (Portaled to body above sticky search/header bars) */}
      {isLangModalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
            <div className="fixed inset-0" onClick={() => setIsLangModalOpen(false)} />
            <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-10 animate-in zoom-in-95 duration-150 p-5 text-center font-sans space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto border border-blue-100 shadow-2xs">
                <FileText className="w-6 h-6" />
              </div>

              <div>
                <h3 className="text-base font-black text-slate-900 leading-tight">
                  {lang === 'gu' ? 'PDF ભાષા પસંદ કરો' : 'Select PDF Language'}
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  {customerInfo.name.trim() || (lang === 'gu' ? 'ગ્રાહક' : 'Customer')} • {totalItems} {lang === 'gu' ? 'નંગ' : 'units'} • ₹{totalAmount.toLocaleString('en-IN')}
                </p>
              </div>

              <div className="space-y-2 pt-1">
                {/* Option 1: Gujarati PDF Download */}
                <button
                  type="button"
                  onClick={() => {
                    handleDownloadPdf('gu');
                    setIsLangModalOpen(false);
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center justify-center gap-2 shadow-sm shadow-blue-600/20 transition-all active:scale-98 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>ગુજરાતી PDF ડાઉનલોડ કરો</span>
                </button>

                {/* Option 2: English PDF Download */}
                <button
                  type="button"
                  onClick={() => {
                    handleDownloadPdf('en');
                    setIsLangModalOpen(false);
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-black flex items-center justify-center gap-2 shadow-sm transition-all active:scale-98 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download English PDF</span>
                </button>

                {/* Cancel */}
                <button
                  type="button"
                  onClick={() => setIsLangModalOpen(false)}
                  className="w-full py-2 px-4 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 text-xs font-bold transition-colors cursor-pointer"
                >
                  {lang === 'gu' ? 'રદ કરો' : 'Cancel'}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
