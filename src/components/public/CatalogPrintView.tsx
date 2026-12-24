'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Printer,
  ArrowLeft,
  Download,
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { formatLocationLabel, getLocalizedShopField } from '@/lib/shopSettings';
import { CatalogData, CatalogProduct } from '@/lib/catalogActions';
import {
  getProductName,
  getVariantName,
  getCategoryName,
  CatalogLang,
} from '@/lib/catalogTranslations';
import { directDownloadCatalog } from '@/lib/printCatalog';
import { paginateCatalog } from '@/lib/catalogPagination';

interface CatalogPrintViewProps {
  initialData: CatalogData;
}

export default function CatalogPrintView({ initialData }: CatalogPrintViewProps) {
  const { lang: siteLang } = useLanguage();
  const shop = useShopSettings();
  const [activeLang, setActiveLang] = useState<CatalogLang>(siteLang === 'gu' ? 'gu' : 'en');
  const printShopName = getLocalizedShopField(shop, activeLang);
  const printTagline = getLocalizedShopField(
    shop.taglineEn,
    shop.taglineGu,
    activeLang,
    activeLang === 'gu' ? 'જથ્થાબંધ અને છૂટક વેપારી' : 'Wholesale & Retail Store'
  );
  const printLoc = formatLocationLabel(shop);

  useEffect(() => {
    setActiveLang(siteLang === 'gu' ? 'gu' : 'en');
  }, [siteLang]);

  const handlePrint = () => {
    directDownloadCatalog(initialData, activeLang);
  };

  const isGujarati = activeLang === 'gu';

  const todayStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  // Group products by Category
  const groupedProducts: Record<string, CatalogProduct[]> = {};
  initialData.categories.forEach((cat) => {
    groupedProducts[cat] = [];
  });
  initialData.products.forEach((prod) => {
    const cat = prod.category || 'Other';
    if (!groupedProducts[cat]) groupedProducts[cat] = [];
    groupedProducts[cat].push(prod);
  });

  const paginatedPages = paginateCatalog(groupedProducts, initialData.categories);

  const renderCategoryCard = (catName: string, prods: CatalogProduct[]) => {
    const catDisplay = getCategoryName(catName, activeLang, initialData.categoryGuMap).toUpperCase();

    return (
      <div
        key={catName}
        className="catalog-card bg-white border border-slate-200 rounded-lg p-2 shadow-2xs mb-2"
        style={{
          border: '1px solid #e2e8f0',
          borderRadius: '4.5px',
          padding: '4.5px 7px',
          backgroundColor: '#ffffff',
          boxSizing: 'border-box',
          marginBottom: '2.2mm',
        }}
      >
        <div
          className="catalog-card-header bg-slate-900 text-white px-2 py-1 rounded flex items-center justify-between mb-1"
          style={{
            backgroundColor: '#0f172a',
            color: '#ffffff',
            padding: '3px 7px',
            borderRadius: '3.5px',
            marginBottom: '3px',
          }}
        >
          <span className="font-black text-[12.5px] uppercase tracking-wider text-white" style={{ color: '#ffffff', fontSize: '9.6pt' }}>
            {catDisplay}
          </span>
          <span
            className="text-[11px] font-mono font-bold bg-slate-800 text-slate-200 px-1.5 py-0.5 rounded-full"
            style={{ backgroundColor: '#1e293b', color: '#cbd5e1', fontSize: '8.4pt' }}
          >
            {prods.length} {isGujarati ? 'આઇટમ' : 'items'}
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {prods.map((product) => {
            const productDisplay = getProductName(product.name, activeLang, product.nameGu);

            return (
              <div key={product.id} className="product-item py-1 text-xs" style={{ padding: '2px 0', borderBottom: '1px solid #f1f5f9', breakInside: 'avoid', pageBreakInside: 'avoid' }}>
                <div className="font-extrabold text-slate-900 text-[12.5px] leading-snug" style={{ color: '#0f172a', fontWeight: 800, fontSize: '9.8pt', lineHeight: 1.25 }}>
                  {productDisplay}
                </div>

                {product.variants && product.variants.length > 0 ? (
                  <div className="mt-0.5 space-y-0.5 pl-1.5 border-l-2 border-blue-400" style={{ borderLeft: '2px solid #60a5fa', paddingLeft: '5px', marginTop: '1.5px' }}>
                    {product.variants.map((v, vIdx) => {
                      const variantDisplay = getVariantName(v.name, activeLang, v.nameGu);
                      const pcsVal = (v as any).pieces || (v as any).pcs;
                      const pcsText = pcsVal
                        ? (String(pcsVal).toLowerCase().includes('pc') || String(pcsVal).includes('નંગ')
                            ? String(pcsVal)
                            : `${pcsVal} ${isGujarati ? 'નંગ' : 'Pcs'}`)
                        : '';
                      const mrpVal = (v as any).perPieceMrp || (v as any).mrp;
                      const mrpText = mrpVal ? `${isGujarati ? 'MRP પ્રતિ નંગ' : 'MRP per Piece'}: ₹${String(mrpVal).replace(/^₹/, '')}` : '';
                      const metaParts = [pcsText, mrpText].filter(Boolean);
                      const fullVariantDisplay = metaParts.length > 0 ? `${variantDisplay} - ${metaParts.join(' • ')}` : variantDisplay;

                      return (
                        <div
                          key={vIdx}
                          className="flex items-end justify-between gap-1.5 text-[12px] leading-tight text-slate-700"
                          style={{ fontSize: '9pt', padding: '1.5px 0', lineHeight: 1.32 }}
                        >
                          <span className="font-medium flex-1 min-w-0 break-words" style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>
                            {fullVariantDisplay}
                          </span>
                          <span className="font-mono font-black text-blue-700 shrink-0 whitespace-nowrap" style={{ color: '#1d4ed8', fontWeight: 900, fontSize: '9.8pt' }}>
                            ₹{v.price}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex items-end justify-between gap-1.5 text-[12px] leading-tight text-slate-700 pl-1.5" style={{ fontSize: '9pt', padding: '1.5px 0' }}>
                    <span className="text-slate-500 italic text-[11px]" style={{ fontSize: '8.8pt' }}>
                      {isGujarati ? 'સ્ટાન્ડર્ડ પેક' : 'Standard Pack'}
                    </span>
                    <span className="font-mono font-black text-blue-700 shrink-0 whitespace-nowrap" style={{ color: '#1d4ed8', fontWeight: 900, fontSize: '9.8pt' }}>
                      {product.price ? `₹${product.price}` : (isGujarati ? 'પૂછપરછ મુજબ' : 'On inquiry')}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <>
      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 6mm 6mm 6mm 6mm;
          }
          *, *::before, *::after {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
            color-adjust: exact !important;
          }
          html, body {
            background-color: #ffffff !important;
            background: #ffffff !important;
            color: #0f172a !important;
            font-size: 10pt !important;
            line-height: 1.25 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .print-hide {
            display: none !important;
          }
          .print-page-wrapper {
            page-break-before: auto !important;
            page-break-after: always !important;
            break-after: page !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
            display: block !important;
            width: 100% !important;
            height: 283mm !important;
            max-height: 283mm !important;
            box-sizing: border-box !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: hidden !important;
            clear: both !important;
            background-color: #ffffff !important;
          }
          .print-page-wrapper:last-child {
            page-break-after: avoid !important;
            break-after: avoid !important;
          }
          .catalog-page {
            width: 100% !important;
            height: 100% !important;
            max-height: 100% !important;
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            margin: 0 !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: flex-start !important;
            box-sizing: border-box !important;
          }
          .catalog-column .catalog-card:last-child {
            margin-bottom: 0 !important;
          }
          a.map-link {
            color: #1d4ed8 !important;
            font-weight: 800 !important;
            text-decoration: underline !important;
          }
        }
      `}</style>

      {/* Top Floating Control Bar (Hidden when printing) */}
      <div className="sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800 p-2.5 sm:p-3 shadow-md print-hide print:hidden">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-start">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{isGujarati ? 'દુકાન પર પાછા જાઓ' : 'Back to Shop'}</span>
            </Link>

            {/* Language Selector */}
            <div className="inline-flex rounded-xl bg-white/10 p-1 border border-white/15 text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveLang('gu')}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${activeLang === 'gu'
                  ? 'bg-blue-600 text-white shadow-xs font-black'
                  : 'text-white/80 hover:text-white hover:bg-white/5'
                  }`}
              >
                ગુજરાતી
              </button>
              <button
                type="button"
                onClick={() => setActiveLang('en')}
                className={`px-3 py-1 rounded-lg transition-all cursor-pointer ${activeLang === 'en'
                  ? 'bg-blue-600 text-white shadow-xs font-black'
                  : 'text-white/80 hover:text-white hover:bg-white/5'
                  }`}
              >
                English
              </button>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs shadow-md transition-all active:scale-95 cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>{isGujarati ? 'પીડીએફ સેવ કરો / પ્રિન્ટ' : 'Save as PDF / Print'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Container */}
      <div className="min-h-screen bg-slate-100 p-2 sm:p-6 print:p-0 print:bg-white">
        <div
          id="catalog-print-area"
          className="max-w-4xl mx-auto space-y-5 print:space-y-0"
        >
          {paginatedPages.map((pageData) => (
            <div key={pageData.pageNumber} className="print-page-wrapper">
              <div
                className="catalog-page bg-white rounded-xl sm:rounded-2xl shadow-sm border border-slate-200/80 p-3 sm:p-5 text-slate-900 flex flex-col justify-start"
                style={{
                  minHeight: '283mm',
                  boxSizing: 'border-box',
                }}
              >
                {/* 1. EXECUTIVE PROPER HEADER */}
                <div
                  className="catalog-page-header pb-1.5 mb-1.5 border-b-2 border-slate-900 bg-white shrink-0"
                  style={{ borderBottom: '2px solid #0f172a', paddingBottom: '5px', marginBottom: '5px' }}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-950 uppercase leading-snug" style={{ color: '#020617', fontWeight: 900, fontSize: '20.5pt', lineHeight: 1.15 }}>
                        {printShopName}
                      </h1>
                      <div className="text-sm font-bold text-blue-700 uppercase tracking-wide mt-0.5" style={{ color: '#1d4ed8', fontWeight: 800, fontSize: '11pt', marginTop: '3px', lineHeight: 1.25 }}>
                        {printTagline}{printLoc && !isGujarati ? ` • ${printLoc}` : ''}
                      </div>
                    </div>
                    <div className="text-right whitespace-nowrap">
                      <span className="bg-blue-50 text-slate-900 border border-blue-300 font-black text-sm uppercase px-2.5 py-1 rounded-md tracking-wide inline-block" style={{ backgroundColor: '#eff6ff', color: '#0f172a', border: '1.5px solid #93c5fd', fontSize: '11pt', padding: '4px 10px', borderRadius: '6px' }}>
                        {isGujarati ? 'જથ્થાબંધ કેટલોગ' : 'PRODUCT CATALOG'}
                      </span>
                      <div className="text-xs font-mono text-slate-500 font-bold mt-0.5" style={{ fontSize: '10pt', marginTop: '3px' }}>
                        {todayStr}
                      </div>
                    </div>
                  </div>

                  {/* DIRECT CONTACT LIST BANNER */}
                  <div
                    className="mt-2 flex flex-wrap items-center justify-between bg-slate-50 border border-slate-200 rounded-md px-3 py-1.5 text-sm text-slate-800"
                    style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '5px', padding: '5px 12px', fontSize: '10.5pt', gap: '8px' }}
                  >
                    <div>
                      <span className="text-slate-500 font-medium">{isGujarati ? 'સંપર્ક: ' : 'Contact: '}</span>
                      <strong className="font-extrabold text-slate-950">{isGujarati ? 'જયેશભાઈ સુદાણી' : 'Jayeshbhai Sudani'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 font-medium">{isGujarati ? 'મોબાઇલ: ' : 'Mobile: '}</span>
                      <a href="tel:9879148900" className="text-blue-700 font-black hover:underline" style={{ color: '#1d4ed8', fontWeight: 900 }}>
                        9879148900
                      </a>
                    </div>
                    <div>
                      <span className="text-slate-500 font-medium">{isGujarati ? 'સરનામું: ' : 'Address: '}</span>
                      <strong className="font-bold text-slate-900">{isGujarati ? 'મોરબી રોડ, રાજકોટ ' : 'Morbi Road, Rajkot '}</strong>
                      <a
                        href="https://maps.app.goo.gl/xvK9SwPbsPZQBZU26"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="map-link text-blue-700 font-bold hover:underline underline ml-1"
                        style={{ color: '#1d4ed8', fontWeight: 800, textDecoration: 'underline' }}
                      >
                        (Google Maps Link)
                      </a>
                    </div>
                  </div>
                </div>

                {/* 2. TWO BALANCED COLUMNS */}
                <div className="catalog-grid flex gap-3 flex-1 min-h-0 items-start" style={{ display: 'flex', gap: '4mm', flex: '1 1 auto', minHeight: 0, alignItems: 'flex-start' }}>
                  <div className="catalog-column flex-1 flex flex-col" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                    {pageData.leftCategories.map((c) => renderCategoryCard(c.categoryName, c.products))}
                  </div>
                  <div className="catalog-column flex-1 flex flex-col" style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                    {pageData.rightCategories.map((c) => renderCategoryCard(c.categoryName, c.products))}
                  </div>
                </div>

                {/* 3. PROPER PINNED FOOTER (Always at bottom of A4) */}
                <div
                  className="catalog-page-footer w-full bg-white border-t border-slate-400 pt-1 mt-auto flex items-center justify-between text-slate-600 text-xs"
                  style={{
                    width: '100%',
                    backgroundColor: '#ffffff',
                    borderTop: '1.5px solid #94a3b8',
                    paddingTop: '2.5px',
                    paddingBottom: '1px',
                    marginTop: 'auto',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '8pt',
                    lineHeight: 1.15,
                    color: '#64748b',
                    boxSizing: 'border-box',
                  }}
                >
                  <div className="font-semibold text-slate-600" style={{ fontSize: '8pt' }}>
                    {isGujarati
                      ? '* જથ્થાબંધ ભાવ બજાર મુજબ બદલાઈ શકે છે. પૂર્વ સૂચના વિના દરમાં ફેરફાર થઈ શકે છે.'
                      : '* Wholesale prices are subject to market conditions. Rates may change without notice.'}
                  </div>
                  <div
                    className="font-mono text-xs font-bold text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-300 shrink-0 ml-2"
                    style={{
                      fontFamily: 'ui-monospace, monospace',
                      fontSize: '8.5pt',
                      fontWeight: 800,
                      color: '#0f172a',
                      backgroundColor: '#f1f5f9',
                      padding: '1.5px 7px',
                      borderRadius: '3px',
                      border: '1px solid #cbd5e1',
                    }}
                  >
                    {isGujarati
                      ? `પેજ ${pageData.pageNumber} / ${pageData.totalPages}`
                      : `Page ${pageData.pageNumber} of ${pageData.totalPages}`}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
