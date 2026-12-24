import { DEFAULT_SHOP_SETTINGS, type ShopSettingsData } from '@/lib/shopSettings';

export interface CustomerStatementPdfPayload {
  title: string;
  subtitle?: string;
  filename: string;
  shop?: ShopSettingsData;
  customerInfo?: {
    name: string;
    phone?: string | null;
    address?: string | null;
  };
  summaryCards: Array<{
    label: string;
    value: string;
    subtext?: string;
    tone?: 'neutral' | 'blue' | 'red' | 'green' | 'amber';
  }>;
  columns: string[];
  numericCols?: number[];
  rows: Array<string[]>;
  rowDateKeys?: string[];
  footerRow?: string[];
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatCellHtml(cell: string): string {
  const trimmed = String(cell || '').trim();
  const upper = trimmed.toUpperCase();

  if (upper === 'BILL') {
    return '<span class="pill pill-bill">BILL</span>';
  }
  if (upper === 'INVOICE') {
    return '<span class="pill pill-inv">INVOICE</span>';
  }
  if (upper === 'PAYMENT') {
    return '<span class="pill pill-pay">PAYMENT</span>';
  }
  if (trimmed.startsWith('Due ')) {
    return `<span class="pill-amt pill-due">${escapeHtml(trimmed)}</span>`;
  }
  if (trimmed.startsWith('Adv ') || trimmed.startsWith('Credit ')) {
    return `<span class="pill-amt pill-adv">${escapeHtml(trimmed)}</span>`;
  }
  return escapeHtml(cell);
}

export function openPrintableReportPdf(payload: CustomerStatementPdfPayload): void {
  if (typeof window === 'undefined') return;

  const summaryHtml = payload.summaryCards
    .map((c) => {
      const toneClass =
        c.tone === 'red'
          ? 'kpi-red'
          : c.tone === 'green'
            ? 'kpi-green'
            : c.tone === 'blue'
              ? 'kpi-blue'
              : c.tone === 'amber'
                ? 'kpi-amber'
                : 'kpi-neutral';
      return `
        <div class="kpi ${toneClass}">
          <div class="kpi-label">${escapeHtml(c.label)}</div>
          <div class="kpi-val">${escapeHtml(c.value)}</div>
          ${c.subtext ? `<div class="kpi-sub">${escapeHtml(c.subtext)}</div>` : ''}
        </div>
      `;
    })
    .join('');

  const customerBlockHtml = payload.customerInfo
    ? `
      <div class="cust-box">
        <div class="cust-name">${escapeHtml(payload.customerInfo.name)}</div>
        <div class="cust-meta">
          ${
            payload.customerInfo.phone
              ? `<div class="cust-line"><span class="cust-lbl">Phone:</span> ${escapeHtml(payload.customerInfo.phone)}</div>`
              : ''
          }
          ${
            payload.customerInfo.address
              ? `<div class="cust-line"><span class="cust-lbl">Address:</span> ${escapeHtml(payload.customerInfo.address)}</div>`
              : ''
          }
        </div>
      </div>
    `
    : '';

  const numericSet = new Set(payload.numericCols || []);
  const headHtml = payload.columns
    .map((col, idx) => `<th class="${numericSet.has(idx) ? 'num' : ''}">${escapeHtml(col)}</th>`)
    .join('');

  let lastDateKey: string | null = null;
  let isGreyGroup = false;

  const bodyHtml =
    payload.rows.length === 0
      ? `<tr><td colspan="${payload.columns.length}" style="text-align:center;padding:20px;color:#64748b;">No records in this period.</td></tr>`
      : payload.rows
          .map((r, idx) => {
            const rawKey = payload.rowDateKeys?.[idx] ?? (r[0] || '').split(',')[0].trim();
            const isNewDate = lastDateKey !== null && rawKey !== lastDateKey;
            if (lastDateKey === null || rawKey !== lastDateKey) {
              if (lastDateKey !== null) {
                isGreyGroup = !isGreyGroup;
              }
              lastDateKey = rawKey;
            }
            const rowClass = `${isGreyGroup ? 'row-grey' : 'row-white'}${isNewDate ? ' row-date-sep' : ''}`;
            return `<tr class="${rowClass}">${r
              .map((cell, cIdx) => `<td class="${numericSet.has(cIdx) ? 'num' : ''}">${formatCellHtml(cell)}</td>`)
              .join('')}</tr>`;
          })
          .join('');

  const footerHtml = payload.footerRow
    ? `<tfoot><tr class="row-total">${payload.footerRow
        .map((cell, cIdx) => `<td class="${numericSet.has(cIdx) ? 'num' : ''}">${formatCellHtml(cell)}</td>`)
        .join('')}</tr></tfoot>`
    : '';

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(payload.filename)}</title>
  <style>
    @page { size: A4; margin: 11mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 0;
      font-size: 11px;
      line-height: 1.4;
    }
    .header {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 12px 16px;
      margin-bottom: 10px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .brand {
      font-size: 17px;
      font-weight: 900;
      letter-spacing: -0.01em;
      color: #0f172a;
      line-height: 1.2;
    }
    .brand-sub {
      font-size: 9.5px;
      color: #64748b;
      margin-top: 2px;
      font-weight: 600;
    }
    .header-right { text-align: right; }
    .report-pill {
      display: inline-block;
      background: #eff6ff;
      color: #1d4ed8;
      border: 1px solid #bfdbfe;
      border-radius: 999px;
      padding: 3px 11px;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.02em;
    }
    .meta { font-size: 9px; color: #64748b; margin-top: 4px; }
    .sub-line { font-size: 10px; color: #475569; margin: 0 0 8px 4px; font-weight: 600; }
    .cust-box {
      border: 1px solid #dbeafe;
      background: #f8fbff;
      border-radius: 14px;
      padding: 9px 14px;
      margin-bottom: 10px;
    }
    .cust-name { font-size: 13px; font-weight: 800; color: #0f172a; margin-bottom: 3px; }
    .cust-meta { display: flex; flex-direction: column; gap: 1.5px; }
    .cust-line { font-size: 10px; color: #334155; }
    .cust-lbl { font-weight: 700; color: #64748b; }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(${Math.min(Math.max(payload.summaryCards.length, 1), 4)}, 1fr);
      gap: 8px;
      margin-bottom: 10px;
    }
    .kpi {
      border: 1px solid #e2e8f0;
      border-radius: 14px;
      padding: 8px 12px;
      background: #f8fafc;
    }
    .kpi-red { border-color: #fecdd3; background: #fff5f6; }
    .kpi-red .kpi-label { color: #be123c; }
    .kpi-red .kpi-val { color: #e11d48; }
    .kpi-green { border-color: #bbf7d0; background: #f2fdf7; }
    .kpi-green .kpi-label { color: #15803d; }
    .kpi-green .kpi-val { color: #15803d; }
    .kpi-blue { border-color: #bfdbfe; background: #f4f8ff; }
    .kpi-blue .kpi-label { color: #1d4ed8; }
    .kpi-blue .kpi-val { color: #1e40af; }
    .kpi-amber { border-color: #fde68a; background: #fffcf0; }
    .kpi-amber .kpi-label { color: #b45309; }
    .kpi-amber .kpi-val { color: #b45309; }
    .kpi-label {
      font-size: 8.5px;
      font-weight: 800;
      text-transform: uppercase;
      color: #64748b;
      letter-spacing: 0.04em;
    }
    .kpi-val { font-size: 13.5px; font-weight: 900; margin-top: 2px; font-family: ui-monospace, monospace; }
    .kpi-sub { font-size: 8.5px; color: #64748b; margin-top: 2px; font-weight: 600; }
    .table-wrap {
      border: 1px solid #cbd5e1;
      border-radius: 14px;
      overflow: hidden;
      background: #ffffff;
    }
    table { width: 100%; border-collapse: collapse; }
    th {
      background: #f1f5f9;
      color: #334155;
      font-size: 8.5px;
      font-weight: 800;
      text-transform: uppercase;
      text-align: left;
      padding: 8px 9px;
      border-bottom: 1.5px solid #cbd5e1;
      border-right: 1px solid #e2e8f0;
      letter-spacing: 0.04em;
      white-space: nowrap;
    }
    th:last-child { border-right: none; }
    th.num, td.num {
      text-align: right;
      font-family: ui-monospace, monospace;
      white-space: nowrap;
    }
    td {
      padding: 6.5px 9px;
      border-bottom: 1px solid #e2e8f0;
      font-size: 9.8px;
      vertical-align: middle;
      color: #1e293b;
    }
    tr.row-white td { background: #ffffff; }
    tr.row-grey td { background: #f1f5f9; }
    tr.row-date-sep td { border-top: 1.5px solid #cbd5e1; }
    tr.row-total td {
      background: #f8fafc;
      border-top: 1.5px solid #94a3b8;
      border-bottom: none;
      font-weight: 800;
      font-size: 10px;
      padding: 8px 9px;
      color: #0f172a;
    }
    .pill {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 8.5px;
      font-weight: 800;
      letter-spacing: 0.03em;
    }
    .pill-bill { background: #fee2e2; color: #b91c1c; border: 1px solid #fecaca; }
    .pill-inv { background: #f3e8ff; color: #6d28d9; border: 1px solid #ddd6fe; }
    .pill-pay { background: #dcfce7; color: #15803d; border: 1px solid #bbf7d0; }
    .pill-amt {
      display: inline-block;
      padding: 1.5px 7px;
      border-radius: 999px;
      font-size: 9px;
      font-weight: 800;
      font-family: ui-monospace, monospace;
    }
    .pill-due { background: #fff1f2; color: #be123c; border: 1px solid #fecdd3; }
    .pill-adv { background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">${escapeHtml(payload.shop?.shopNameEn || DEFAULT_SHOP_SETTINGS.shopNameEn)}</div>
      <div class="brand-sub">${escapeHtml(
        [payload.shop?.taglineEn || DEFAULT_SHOP_SETTINGS.taglineEn, [payload.shop?.city, payload.shop?.state].filter(Boolean).join(', ')]
          .filter(Boolean)
          .join(' • ')
      )}</div>
    </div>
    <div class="header-right">
      <div class="report-pill">${escapeHtml(payload.title)}</div>
      <div class="meta">Generated: ${escapeHtml(
        new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
      )} IST</div>
    </div>
  </div>
  ${payload.subtitle ? `<div class="sub-line">${escapeHtml(payload.subtitle)}</div>` : ''}
  ${customerBlockHtml}
  <div class="kpi-grid">${summaryHtml}</div>
  <div class="table-wrap">
    <table>
      <thead><tr>${headHtml}</tr></thead>
      <tbody>${bodyHtml}</tbody>
      ${footerHtml}
    </table>
  </div>
  </body>
</html>`;

  const existingFrame = document.getElementById('shop-print-report-frame');
  if (existingFrame) existingFrame.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'shop-print-report-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    iframe.remove();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    setTimeout(() => {
      iframe.remove();
    }, 500);
  };

  iframe.contentWindow.onafterprint = cleanup;
  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch {
      cleanup();
    }
  }, 200);
}
