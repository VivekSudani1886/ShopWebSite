import { CatalogData, CatalogProduct } from './catalogActions';
import {
  getProductName,
  getVariantName,
  getCategoryName,
  CatalogLang,
} from './catalogTranslations';
import { paginateCatalog } from './catalogPagination';
import { DEFAULT_SHOP_SETTINGS, type ShopSettingsData } from './shopSettings';

export function generateCatalogHtml(
  data: CatalogData,
  lang: CatalogLang = 'gu',
  shop: ShopSettingsData = DEFAULT_SHOP_SETTINGS
): string {
  const isGujarati = lang === 'gu';
  const shopName = isGujarati ? (shop.shopNameGu || shop.shopNameEn) : shop.shopNameEn;
  const docTitle = isGujarati
    ? `${shopName} - પ્રોડક્ટ કેટલોગ`
    : `${shopName} - Product Catalog`;

  const todayStr = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date());

  // Group products by Category
  const groupedProducts: Record<string, CatalogProduct[]> = {};
  data.categories.forEach((cat) => {
    groupedProducts[cat] = [];
  });
  data.products.forEach((prod) => {
    const cat = prod.category || 'Other';
    if (!groupedProducts[cat]) groupedProducts[cat] = [];
    groupedProducts[cat].push(prod);
  });

  const pages = paginateCatalog(groupedProducts, data.categories);

  const renderCategoryCard = (catName: string, prods: CatalogProduct[]) => {
    const catDisplay = getCategoryName(catName, lang, data.categoryGuMap).toUpperCase();

    const productRows = prods
      .map((p) => {
        const pName = getProductName(p.name, lang, p.nameGu);
        const hasVariants = p.variants && p.variants.length > 0;

        let variantsHtml = '';
        if (hasVariants) {
          variantsHtml = p.variants
            .map((v) => {
              const vName = getVariantName(v.name, lang, v.nameGu);
              const pcsVal = v.pieces || v.pcs;
              const pcsText = pcsVal
                ? (String(pcsVal).toLowerCase().includes('pc') || String(pcsVal).includes('નંગ')
                    ? String(pcsVal)
                    : `${pcsVal} ${isGujarati ? 'નંગ' : 'Pcs'}`)
                : '';
              const mrpVal = v.perPieceMrp || v.mrp;
              const mrpText = mrpVal ? `${isGujarati ? 'MRP પ્રતિ નંગ' : 'MRP per Piece'}: ₹${String(mrpVal).replace(/^₹/, '')}` : '';
              const metaParts = [pcsText, mrpText].filter(Boolean);
              const fullVariantTitle = metaParts.length > 0 ? `${vName} - ${metaParts.join(' • ')}` : vName;

              return `
                <div class="variant-row" style="display:flex;align-items:flex-end;justify-content:space-between;gap:6px;font-size:9pt;color:#334155;padding:1.5px 0;line-height:1.32;border-bottom:1px dotted #cbd5e1;">
                  <span class="variant-name" style="flex:1;min-width:0;white-space:normal;word-break:break-word;overflow-wrap:break-word;font-weight:500;">
                    ${fullVariantTitle}
                  </span>
                  <span class="variant-price" style="font-family:ui-monospace,monospace;font-weight:900;color:#1d4ed8;font-size:9.8pt;white-space:nowrap;flex-shrink:0;">
                    ₹${v.price}
                  </span>
                </div>
              `;
            })
            .join('');
        } else {
          variantsHtml = `
            <div class="variant-row" style="display:flex;align-items:flex-end;justify-content:space-between;gap:6px;font-size:9pt;color:#334155;padding:1.5px 0;line-height:1.28;">
              <span class="variant-name" style="flex:1;min-width:0;white-space:normal;color:#64748b;font-style:italic;font-size:8.8pt;">
                ${isGujarati ? 'સ્ટાન્ડર્ડ પેક' : 'Standard Pack'}
              </span>
              <span class="variant-price" style="font-family:ui-monospace,monospace;font-weight:900;color:#1d4ed8;font-size:9.8pt;white-space:nowrap;flex-shrink:0;">
                ${p.price ? `₹${p.price}` : (isGujarati ? 'પૂછપરછ મુજબ' : 'On inquiry')}
              </span>
            </div>
          `;
        }

        return `
          <div class="product-item" style="padding:2px 0;border-bottom:1px solid #f1f5f9;break-inside:avoid;page-break-inside:avoid;">
            <div class="product-title" style="font-weight:800;font-size:9.8pt;color:#0f172a;line-height:1.25;white-space:normal;word-break:break-word;">
              ${pName}
            </div>
            <div class="variant-container" style="margin-top:1.5px;padding-left:5px;border-left:2px solid #60a5fa;">
              ${variantsHtml}
            </div>
          </div>
        `;
      })
      .join('');

    return `
      <div class="catalog-card" style="border:1px solid #cbd5e1;border-radius:4.5px;padding:4.5px 7px;background-color:#ffffff;box-sizing:border-box;margin-bottom:2.2mm;">
        <div class="catalog-card-header" style="background-color:#f1f5f9;color:#0f172a;border:1px solid #cbd5e1;padding:3px 7px;border-radius:3.5px;margin-bottom:3px;display:flex;align-items:center;justify-content:space-between;">
          <span style="font-weight:900;font-size:9.6pt;text-transform:uppercase;letter-spacing:0.03em;color:#0f172a;">
            ${catDisplay}
          </span>
          <span style="background-color:#ffffff;color:#0f172a;border:1px solid #cbd5e1;font-size:8.4pt;font-weight:bold;padding:1px 6px;border-radius:6px;font-family:ui-monospace,monospace;">
            ${prods.length} ${isGujarati ? 'આઇટમ' : 'items'}
          </span>
        </div>
        <div>
          ${productRows}
        </div>
      </div>
    `;
  };

  const pagesHtml = pages
    .map((pageData) => {
      const leftColHtml = pageData.leftCategories
        .map((cat) => renderCategoryCard(cat.categoryName, cat.products))
        .join('');

      const rightColHtml = pageData.rightCategories
        .map((cat) => renderCategoryCard(cat.categoryName, cat.products))
        .join('');

      const headerBadgeText = isGujarati ? 'જથ્થાબંધ કેટલોગ' : 'PRODUCT CATALOG';

      return `
        <div class="print-page-wrapper">
          <div class="catalog-page">
            <!-- 1. EXECUTIVE PROPER HEADER (Always at the top) -->
            <div class="catalog-page-header">
              <div class="header-top-row">
                <div class="header-brand">
                  <h1 class="header-brand-title">
                    ${isGujarati ? shopName : shopName.toUpperCase()}
                  </h1>
                  <div class="header-brand-sub">
                    ${isGujarati ? (shop.taglineGu || shop.taglineEn || '') : (shop.taglineEn || '')}
                  </div>
                </div>
                <div class="header-badge-box">
                  <span class="header-badge">
                    ${headerBadgeText}
                  </span>
                  <div class="header-date">
                    ${todayStr}
                  </div>
                </div>
              </div>

              <!-- DIRECT CONTACT LIST IN CLEAN EXECUTIVE BANNER -->
              <div class="header-contact-banner">
                ${(isGujarati ? (shop.ownerNameGu || shop.ownerNameEn) : shop.ownerNameEn) ? `<div class="contact-item">
                  <span class="contact-label">${isGujarati ? 'સંપર્ક / માલિક: ' : 'Contact: '}</span>
                  <strong class="contact-value">${isGujarati ? (shop.ownerNameGu || shop.ownerNameEn) : shop.ownerNameEn}</strong>
                </div>` : ''}
                ${shop.phone ? `<div class="contact-item">
                  <span class="contact-label">${isGujarati ? 'મોબાઇલ: ' : 'Mobile: '}</span>
                  <a href="tel:${shop.phone.replace(/[^\d+]/g, '')}" class="phone-link">${shop.phone}</a>
                </div>` : ''}
                ${(isGujarati ? (shop.addressGu || shop.addressEn) : shop.addressEn) ? `<div class="contact-item">
                  <span class="contact-label">${isGujarati ? 'સરનામું: ' : 'Address: '}</span>
                  <strong class="contact-value">${isGujarati ? (shop.addressGu || shop.addressEn) : shop.addressEn}</strong>
                  ${shop.mapLink ? `<a href="${shop.mapLink}" target="_blank" class="map-link">(Google Maps Link)</a>` : ''}
                </div>` : ''}
              </div>
            </div>

            <!-- 2. TWO BALANCED COLUMNS (Properly separated, zero mixing) -->
            <div class="catalog-grid">
              <div class="catalog-column">
                ${leftColHtml}
              </div>
              <div class="catalog-column">
                ${rightColHtml}
              </div>
            </div>

            <!-- 3. PROPER PINNED FOOTER (Always at bottom of A4) -->
            <div class="catalog-page-footer">
              <div class="footer-note">
                ${isGujarati
                  ? '* જથ્થાબંધ ભાવ બજાર મુજબ બદલાઈ શકે છે. પૂર્વ સૂચના વિના દરમાં ફેરફાર થઈ શકે છે.'
                  : '* Wholesale prices are subject to market conditions. Rates may change without notice.'}
              </div>
              <div class="footer-page-pill">
                ${isGujarati
                  ? `પેજ ${pageData.pageNumber} / ${pageData.totalPages}`
                  : `Page ${pageData.pageNumber} of ${pageData.totalPages}`}
              </div>
            </div>
          </div>
        </div>
      `;
    })
    .join('');

  return `
    <!DOCTYPE html>
    <html lang="${isGujarati ? 'gu' : 'en'}">
      <head>
        <meta charset="utf-8" />
        <title>${docTitle}</title>
        <style>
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
            font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Noto Sans Gujarati', 'Nirmala UI', 'Gujarati Sangam MN', 'Shruti', Helvetica, Arial, sans-serif;
            font-size: 10pt;
            line-height: 1.42;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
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
            display: flex !important;
            flex-direction: column !important;
            justify-content: flex-start !important;
            box-sizing: border-box !important;
            background-color: #ffffff !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          .catalog-page-header {
            border-bottom: 2px solid #0f172a !important;
            padding-bottom: 5px !important;
            margin-bottom: 5px !important;
            background: #ffffff !important;
            flex-shrink: 0 !important;
          }
          .header-top-row {
            display: flex !important;
            justify-content: space-between !important;
            align-items: flex-start !important;
          }
          .header-brand-title {
            font-size: 19pt !important;
            font-weight: 900 !important;
            letter-spacing: -0.01em !important;
            text-transform: uppercase !important;
            color: #020617 !important;
            line-height: 1.2 !important;
            margin: 0 !important;
          }
          .header-brand-sub {
            font-size: 10pt !important;
            font-weight: 800 !important;
            color: #1d4ed8 !important;
            text-transform: uppercase !important;
            letter-spacing: 0.03em !important;
            margin-top: 2px !important;
            line-height: 1.25 !important;
          }
          .header-badge-box {
            text-align: right !important;
            white-space: nowrap !important;
          }
          .header-badge {
            background-color: #eff6ff !important;
            color: #0f172a !important;
            border: 1.5px solid #93c5fd !important;
            font-weight: 900 !important;
            font-size: 10.5pt !important;
            text-transform: uppercase !important;
            letter-spacing: 0.04em !important;
            padding: 3.5px 9px !important;
            border-radius: 6px !important;
            display: inline-block !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .header-date {
            font-size: 9.5pt !important;
            font-family: ui-monospace, monospace !important;
            color: #64748b !important;
            font-weight: 700 !important;
            margin-top: 2px !important;
          }
          .header-contact-banner {
            margin-top: 5px !important;
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            flex-wrap: nowrap !important;
            background-color: #f8fafc !important;
            border: 1px solid #e2e8f0 !important;
            border-radius: 5px !important;
            padding: 4px 10px !important;
            font-size: 9.5pt !important;
            gap: 8px !important;
            white-space: nowrap !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .contact-item {
            color: #0f172a !important;
          }
          .contact-label {
            color: #64748b !important;
            font-weight: 600 !important;
          }
          .contact-value {
            font-weight: 800 !important;
            color: #020617 !important;
          }
          .phone-link {
            color: #1d4ed8 !important;
            font-weight: 900 !important;
            text-decoration: none !important;
          }
          .map-link {
            color: #1d4ed8 !important;
            font-weight: 800 !important;
            text-decoration: underline !important;
            margin-left: 2px !important;
          }
          .catalog-grid {
            display: flex !important;
            gap: 4mm !important;
            flex: 1 1 auto !important;
            min-height: 0 !important;
            align-items: flex-start !important;
          }
          .catalog-column {
            flex: 1 !important;
            min-width: 0 !important;
            display: flex !important;
            flex-direction: column !important;
          }
          .catalog-column .catalog-card:last-child {
            margin-bottom: 0 !important;
          }
          .variant-container .variant-row:last-child {
            border-bottom: none !important;
          }
          .catalog-page-footer {
            width: 100% !important;
            background-color: #ffffff !important;
            border-top: 1.5px solid #94a3b8 !important;
            padding-top: 3px !important;
            padding-bottom: 1px !important;
            margin-top: auto !important;
            display: flex !important;
            align-items: center !important;
            justify-content: space-between !important;
            font-size: 8pt !important;
            line-height: 1.15 !important;
            color: #64748b !important;
            box-sizing: border-box !important;
            flex-shrink: 0 !important;
          }
          .footer-note {
            font-weight: 600 !important;
            font-size: 8pt !important;
            color: #64748b !important;
          }
          .footer-page-pill {
            font-family: ui-monospace, monospace !important;
            font-size: 8.5pt !important;
            font-weight: 800 !important;
            color: #0f172a !important;
            background-color: #f1f5f9 !important;
            padding: 1.5px 7px !important;
            border-radius: 3px !important;
            border: 1px solid #cbd5e1 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        </style>
      </head>
      <body>
        ${pagesHtml}
      </body>
    </html>
  `;
}

/**
 * Direct print/download engine for wholesale catalog.
 * Injects HTML into a hidden iframe and immediately triggers print.
 * Directly opens the "Save as PDF" print dialog without opening any preview modal.
 */
export function directDownloadCatalog(
  data: CatalogData,
  lang: CatalogLang = 'gu',
  shop: ShopSettingsData = DEFAULT_SHOP_SETTINGS
) {
  if (typeof window === 'undefined') return;

  const html = generateCatalogHtml(data, lang, shop);

  const iframe = document.createElement('iframe');
  iframe.setAttribute(
    'style',
    'position:fixed;right:0;bottom:0;width:800px;height:1000px;border:0;opacity:0;pointer-events:none;z-index:-9999;'
  );
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentWindow?.document;
  if (!iframeDoc) {
    window.print();
    return;
  }

  iframeDoc.open();
  iframeDoc.write(html);
  iframeDoc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (e) {
      console.error('Print trigger error, falling back:', e);
      window.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 3000);
    }
  }, 350);
}
