'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { Download, Columns2, FileText, X, ImageIcon, Loader2, CheckCircle2, Bluetooth, Printer } from 'lucide-react';
import { InvoiceData, downloadInvoicePdf, downloadInvoiceImage, prewarmInvoiceImage, BillLanguage, InvoiceLayoutMode } from '@/lib/invoicePdfGenerator';
import { printViaBluetoothThermal, openThermalPrintWindow } from '@/lib/bluetoothThermalPrint';
import { toast } from 'sonner';

interface InvoiceDownloadModalProps {
  isOpen: boolean;
  onClose: () => void;
  invoiceData: InvoiceData | null;
  billNumber?: string;
  customerName?: string;
}

export default function InvoiceDownloadModal({
  isOpen,
  onClose,
  invoiceData,
  billNumber,
  customerName,
}: InvoiceDownloadModalProps) {
  const shop = useShopSettings();
  const [downloadingImageLang, setDownloadingImageLang] = useState<BillLanguage | null>(null);
  const [downloadedImageLang, setDownloadedImageLang] = useState<BillLanguage | null>(null);
  const [isPrintingBluetooth, setIsPrintingBluetooth] = useState(false);
  const [thermalPaperWidth, setThermalPaperWidth] = useState<58 | 80>(58);

  useEffect(() => {
    if (!isOpen || !invoiceData) return;
    const mode: InvoiceLayoutMode = (invoiceData.items?.length || 0) > 10 ? 'double' : 'single';
    prewarmInvoiceImage({ ...invoiceData, shop, language: 'en', layoutMode: mode });
    prewarmInvoiceImage({ ...invoiceData, shop, language: 'gu', layoutMode: mode });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, invoiceData?.billNumber, shop]);

  if (!isOpen || !invoiceData) return null;

  const displayBillNumber = (billNumber || invoiceData.billNumber).replace(/^#/, '');
  const displayCustomer = customerName || invoiceData.customerName;
  const isLargeItemCount = (invoiceData.items?.length || 0) > 10;

  const handleDownloadImage = async (lang: BillLanguage) => {
    setDownloadingImageLang(lang);
    setDownloadedImageLang(null);
    try {
      const copiedPhone = await downloadInvoiceImage({
        ...invoiceData,
        shop,
        language: lang,
        layoutMode: isLargeItemCount ? 'double' : 'single',
      });
      setDownloadedImageLang(lang);
      toast.success(
        copiedPhone
          ? `Saved Bill PNG (${lang === 'gu' ? 'ગુજરાતી' : 'English'}) & copied ${copiedPhone}!`
          : `Saved Bill #${displayBillNumber} as PNG Image (${lang === 'gu' ? 'ગુજરાતી' : 'English'})`
      );
      setTimeout(() => {
        setDownloadedImageLang(null);
        onClose();
      }, 650);
    } catch (err) {
      console.error('Error downloading invoice image:', err);
      toast.error('Failed to generate invoice image.');
    } finally {
      setDownloadingImageLang(null);
    }
  };

  const handleDownload = (lang: BillLanguage, mode: InvoiceLayoutMode) => {
    try {
      const copiedPhone = downloadInvoicePdf({
        ...invoiceData,
        shop,
        language: lang,
        layoutMode: mode,
      });
      const modeLabel = mode === 'double' ? 'Double Column' : 'Single Column';
      const langLabel = lang === 'gu' ? 'ગુજરાતી' : 'English';
      toast.success(
        copiedPhone
          ? `Downloaded Bill #${displayBillNumber} (${langLabel} • ${modeLabel}) & copied ${copiedPhone}!`
          : `Downloaded Bill #${displayBillNumber} (${langLabel} • ${modeLabel})`
      );
      onClose();
    } catch (err) {
      console.error('Error downloading invoice PDF:', err);
      toast.error('Failed to download invoice PDF');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-150">
      <div className="fixed inset-0" onClick={onClose} />
      <div className="relative z-10 w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white rounded-3xl p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-150">
        {/* Header with KSA Logo & Clean Bill Number */}
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 px-2 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center shrink-0 shadow-2xs">
              <Image
                src={shop.logoUrl || '/logo.png'}
                alt={shop.shopNameEn}
                width={48}
                height={20}
                className="h-5 w-auto object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h4 className="text-sm sm:text-base font-black text-slate-900 leading-tight">
                  Download Invoice PDF
                </h4>
              </div>
              {displayCustomer && (
                <p className="text-xs font-bold text-slate-700 truncate mt-0.5">
                  {displayCustomer}
                </p>
              )}
              <p className="text-[10.5px] text-slate-500 font-mono break-all mt-0.5 leading-snug">
                #{displayBillNumber}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Smart Auto-selected notice */}
        {isLargeItemCount && (
          <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs font-semibold flex items-center gap-2 text-left">
            <Columns2 className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Bill has {invoiceData.items.length} items — Double Column fits cleanly on 1 page.</span>
          </div>
        )}

        {/* 2x2 Grid of 4 Download Cards */}
        <div className="grid grid-cols-2 gap-3 text-left">
          {/* 1. Single Column English */}
          <button
            type="button"
            onClick={() => handleDownload('en', 'single')}
            className="group p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-slate-900 hover:border-slate-900 hover:text-white transition-all shadow-2xs hover:shadow-md active:scale-98 flex flex-col justify-between gap-3 cursor-pointer text-left"
          >
            <div className="flex items-center justify-between w-full">
              <span className="w-8 h-8 rounded-xl bg-white group-hover:bg-white/15 border border-slate-200 group-hover:border-white/20 flex items-center justify-center text-slate-700 group-hover:text-white transition-colors">
                <FileText className="w-4 h-4" />
              </span>
              <span className="text-[9.5px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700 group-hover:bg-white/20 group-hover:text-white transition-colors">
                Standard
              </span>
            </div>
            <div>
              <p className="text-xs sm:text-sm font-black text-slate-900 group-hover:text-white leading-snug">
                Single Column
              </p>
              <p className="text-[11px] font-semibold text-slate-500 group-hover:text-slate-300 mt-0.5 flex items-center gap-1">
                <Download className="w-3 h-3" />
                <span>English PDF</span>
              </p>
            </div>
          </button>

          {/* 2. Single Column Gujarati */}
          <button
            type="button"
            onClick={() => handleDownload('gu', 'single')}
            className="group p-3.5 rounded-2xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-700 hover:border-emerald-700 hover:text-white transition-all shadow-2xs hover:shadow-md active:scale-98 flex flex-col justify-between gap-3 cursor-pointer text-left"
          >
            <div className="flex items-center justify-between w-full">
              <span className="w-8 h-8 rounded-xl bg-white group-hover:bg-white/15 border border-emerald-200 group-hover:border-white/20 flex items-center justify-center text-emerald-700 group-hover:text-white transition-colors">
                <FileText className="w-4 h-4" />
              </span>
              <span className="text-[9.5px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 group-hover:bg-white/20 group-hover:text-white transition-colors">
                ગુજરાતી
              </span>
            </div>
            <div>
              <p className="text-xs sm:text-sm font-black text-slate-900 group-hover:text-white leading-snug">
                સિંગલ કૉલમ
              </p>
              <p className="text-[11px] font-semibold text-emerald-700 group-hover:text-emerald-100 mt-0.5 flex items-center gap-1">
                <Download className="w-3 h-3" />
                <span>ગુજરાતી PDF</span>
              </p>
            </div>
          </button>

          {/* 3. Double Column English */}
          <button
            type="button"
            onClick={() => handleDownload('en', 'double')}
            className="group p-3.5 rounded-2xl border border-indigo-200 bg-indigo-50/60 hover:bg-indigo-700 hover:border-indigo-700 hover:text-white transition-all shadow-2xs hover:shadow-md active:scale-98 flex flex-col justify-between gap-3 cursor-pointer text-left"
          >
            <div className="flex items-center justify-between w-full">
              <span className="w-8 h-8 rounded-xl bg-white group-hover:bg-white/15 border border-indigo-200 group-hover:border-white/20 flex items-center justify-center text-indigo-700 group-hover:text-white transition-colors">
                <Columns2 className="w-4 h-4" />
              </span>
              <span className="text-[9.5px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 group-hover:bg-white/20 group-hover:text-white transition-colors">
                {isLargeItemCount ? 'Recommended' : '1 Page'}
              </span>
            </div>
            <div>
              <p className="text-xs sm:text-sm font-black text-slate-900 group-hover:text-white leading-snug">
                Double Column
              </p>
              <p className="text-[11px] font-semibold text-indigo-700 group-hover:text-indigo-100 mt-0.5 flex items-center gap-1">
                <Download className="w-3 h-3" />
                <span>English Compact</span>
              </p>
            </div>
          </button>

          {/* 4. Double Column Gujarati */}
          <button
            type="button"
            onClick={() => handleDownload('gu', 'double')}
            className="group p-3.5 rounded-2xl border border-teal-200 bg-teal-50/60 hover:bg-teal-700 hover:border-teal-700 hover:text-white transition-all shadow-2xs hover:shadow-md active:scale-98 flex flex-col justify-between gap-3 cursor-pointer text-left"
          >
            <div className="flex items-center justify-between w-full">
              <span className="w-8 h-8 rounded-xl bg-white group-hover:bg-white/15 border border-teal-200 group-hover:border-white/20 flex items-center justify-center text-teal-700 group-hover:text-white transition-colors">
                <Columns2 className="w-4 h-4" />
              </span>
              <span className="text-[9.5px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 group-hover:bg-white/20 group-hover:text-white transition-colors">
                {isLargeItemCount ? 'ભલામણ કરેલ' : '૧ પેજ'}
              </span>
            </div>
            <div>
              <p className="text-xs sm:text-sm font-black text-slate-900 group-hover:text-white leading-snug">
                ડબલ કૉલમ
              </p>
              <p className="text-[11px] font-semibold text-teal-700 group-hover:text-teal-100 mt-0.5 flex items-center gap-1">
                <Download className="w-3 h-3" />
                <span>ગુજરાતી કોમ્પેક્ટ</span>
              </p>
            </div>
          </button>
        </div>

        {/* Single Image (PNG) Download for WhatsApp */}
        <div className="pt-1 border-t border-slate-100 space-y-1.5">
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 text-center">
            Single Image (PNG • For WhatsApp)
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={downloadingImageLang !== null}
              onClick={() => handleDownloadImage('en')}
              className={`py-2 px-3 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 transition-all duration-200 cursor-pointer active:scale-95 ${
                downloadedImageLang === 'en'
                  ? 'border-emerald-400 bg-emerald-600 text-white shadow-sm animate-in zoom-in-95'
                  : downloadingImageLang === 'en'
                  ? 'border-amber-400 bg-amber-100 text-amber-900 animate-pulse'
                  : 'border-amber-200 bg-amber-50/70 hover:bg-amber-600 hover:border-amber-600 hover:text-white text-amber-900 disabled:opacity-50'
              }`}
            >
              {downloadedImageLang === 'en' ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 animate-in zoom-in-95" />
                  <span>Downloaded ✓</span>
                </>
              ) : downloadingImageLang === 'en' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Image (English)</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={downloadingImageLang !== null}
              onClick={() => handleDownloadImage('gu')}
              className={`py-2 px-3 rounded-xl border font-bold text-xs flex items-center justify-center gap-1.5 transition-all duration-200 cursor-pointer active:scale-95 ${
                downloadedImageLang === 'gu'
                  ? 'border-emerald-400 bg-emerald-600 text-white shadow-sm animate-in zoom-in-95'
                  : downloadingImageLang === 'gu'
                  ? 'border-amber-400 bg-amber-100 text-amber-900 animate-pulse'
                  : 'border-amber-200 bg-amber-50/70 hover:bg-amber-600 hover:border-amber-600 hover:text-white text-amber-900 disabled:opacity-50'
              }`}
            >
              {downloadedImageLang === 'gu' ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 animate-in zoom-in-95" />
                  <span>ડાઉનલોડ થયું ✓</span>
                </>
              ) : downloadingImageLang === 'gu' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>બિલ બને છે...</span>
                </>
              ) : (
                <>
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>ચિત્ર (ગુજરાતી PNG)</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Bluetooth / Thermal Receipt Print (English & Gujarati) */}
        <div className="pt-1 border-t border-slate-100 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Bluetooth / Thermal Printer
            </p>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-[10px] font-extrabold">
              <button
                type="button"
                onClick={() => setThermalPaperWidth(58)}
                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                  thermalPaperWidth === 58
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                58mm
              </button>
              <button
                type="button"
                onClick={() => setThermalPaperWidth(80)}
                className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
                  thermalPaperWidth === 80
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                80mm
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isPrintingBluetooth}
              onClick={async () => {
                if (!invoiceData) return;
                setIsPrintingBluetooth(true);
                try {
                  const payload = { ...invoiceData, shop, language: 'en' as BillLanguage };
                  const res = await printViaBluetoothThermal(payload, thermalPaperWidth);
                  if (res.success) {
                    toast.success(`Printed English receipt (${thermalPaperWidth}mm) on Bluetooth printer!`);
                  } else if (res.fallbackNeeded) {
                    toast.info(res.error || `Opening ${thermalPaperWidth}mm thermal print view...`);
                    openThermalPrintWindow(payload, thermalPaperWidth);
                  } else if (res.error) {
                    toast.error(res.error);
                  }
                } finally {
                  setIsPrintingBluetooth(false);
                }
              }}
              className="py-2 px-2.5 rounded-xl border border-sky-200 bg-sky-50/80 hover:bg-sky-600 hover:border-sky-600 hover:text-white text-sky-900 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
            >
              {isPrintingBluetooth ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Bluetooth className="w-3.5 h-3.5" />
              )}
              <span>Bluetooth (EN)</span>
            </button>
            <button
              type="button"
              disabled={isPrintingBluetooth}
              onClick={async () => {
                if (!invoiceData) return;
                setIsPrintingBluetooth(true);
                try {
                  const payload = { ...invoiceData, shop, language: 'gu' as BillLanguage };
                  const res = await printViaBluetoothThermal(payload, thermalPaperWidth);
                  if (res.success) {
                    toast.success(`ગુજરાતી રસીદ (${thermalPaperWidth}mm) બ્લૂટૂથ પ્રિન્ટર પર પ્રિન્ટ થઈ!`);
                  } else if (res.fallbackNeeded) {
                    toast.info(res.error || `Opening Gujarati ${thermalPaperWidth}mm thermal print view...`);
                    openThermalPrintWindow(payload, thermalPaperWidth);
                  } else if (res.error) {
                    toast.error(res.error);
                  }
                } finally {
                  setIsPrintingBluetooth(false);
                }
              }}
              className="py-2 px-2.5 rounded-xl border border-emerald-200 bg-emerald-50/80 hover:bg-emerald-600 hover:border-emerald-600 hover:text-white text-emerald-900 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95 disabled:opacity-50"
            >
              {isPrintingBluetooth ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Bluetooth className="w-3.5 h-3.5" />
              )}
              <span>બ્લૂટૂથ (ગુજરાતી)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!invoiceData) return;
                const ok = openThermalPrintWindow({ ...invoiceData, shop, language: 'en' }, thermalPaperWidth);
                if (!ok) toast.error('Popup blocked. Allow popups to print thermal receipt.');
              }}
              className="py-1.5 px-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-800 hover:border-slate-800 hover:text-white text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Thermal (EN)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (!invoiceData) return;
                const ok = openThermalPrintWindow({ ...invoiceData, shop, language: 'gu' }, thermalPaperWidth);
                if (!ok) toast.error('Popup blocked. Allow popups to print thermal receipt.');
              }}
              className="py-1.5 px-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-800 hover:border-slate-800 hover:text-white text-slate-800 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>થર્મલ (ગુજરાતી)</span>
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl border border-slate-200 bg-white text-slate-600 text-xs font-bold hover:bg-slate-100 transition-colors cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
