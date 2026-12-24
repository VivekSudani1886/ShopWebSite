import nodemailer from 'nodemailer';
import { RESET_LINK_EXPIRY_MINUTES } from '@/lib/passwordPolicy';
import type { GeneratedPeriodReport } from '@/lib/monthlyReport';
import { createBillPrintToken, getAppBaseUrl } from '@/lib/billLinkToken';
import { getShopSettings } from '@/lib/shopSettingsServer';

function getGmailCredentials(): { user: string; pass: string } | null {
  const user = (
    process.env.SMTP_USER ||
    process.env.GMAIL_USER ||
    process.env.EMAIL_USER ||
    ''
  ).trim();
  const rawPass = (
    process.env.SMTP_PASS ||
    process.env.GMAIL_APP_PASSWORD ||
    process.env.EMAIL_PASS ||
    ''
  ).trim();
  const pass = rawPass.replace(/\s+/g, '');
  if (!user || !pass) {
    return null;
  }
  return { user, pass };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isGmailSenderConfigured(): boolean {
  return Boolean(getGmailCredentials());
}

interface ResetLinkEmailParams {
  to: string;
  username: string;
  resetUrl: string;
  expiresInMinutes?: number;
}

export async function sendOwnerPasswordResetLinkEmail({
  to,
  username,
  resetUrl,
  expiresInMinutes = RESET_LINK_EXPIRY_MINUTES,
}: ResetLinkEmailParams): Promise<void> {
  const creds = getGmailCredentials();
  if (!creds) {
    throw new Error('Gmail SMTP credentials are not configured.');
  }

  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT || '465');
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === 'true'
      : port === 465;
  const shop = await getShopSettings();
  const from = (process.env.SMTP_FROM || `${shop.shopNameEn} <${creds.user}>`).trim();

  const subject = `Reset your ${shop.shopNameEn} password`;
  const text = [
    `Hello ${username},`,
    '',
    `We received a request to reset your ${shop.shopNameEn} owner password.`,
    `Open this link within ${expiresInMinutes} minutes to set a new password:`,
    resetUrl,
    '',
    'If you did not request a password reset, you can safely ignore this email.',
  ].join('\n');

  const safeUsername = escapeHtml(username);
  const safeResetUrl = escapeHtml(resetUrl);

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <h2 style="margin: 0 0 8px; color: #0f172a; font-size: 20px;">Reset Your Password</h2>
      <p style="margin: 0 0 18px; color: #475569; font-size: 14px; line-height: 1.5;">
        Hello <strong>${safeUsername}</strong>, click the button below to choose a new password for your ${escapeHtml(shop.shopNameEn)} owner account.
      </p>
      <div style="margin: 22px 0; text-align: center;">
        <a
          href="${safeResetUrl}"
          style="display: inline-block; background-color: #1d4ed8; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 12px 24px; border-radius: 10px;"
        >
          Reset Password
        </a>
      </div>
      <p style="margin: 0 0 10px; color: #475569; font-size: 12px; line-height: 1.5;">
        Or copy and paste this link into your browser:<br />
        <a href="${safeResetUrl}" style="color: #1d4ed8; word-break: break-all;">${safeResetUrl}</a>
      </p>
      <p style="margin: 14px 0 6px; color: #475569; font-size: 12px;">
        This link expires in <strong>${expiresInMinutes} minutes</strong> and works once.
      </p>
      <p style="margin: 0; color: #64748b; font-size: 12px;">
        If you did not request a password reset, ignore this email — your password remains unchanged.
      </p>
    </div>
  `;

  await sendGmailMessage({ to, subject, text, html });
}

interface SendGmailMessageParams {
  to: string;
  subject: string;
  text: string;
  html: string;
  attachments?: Array<{
    filename: string;
    content: string;
    contentType?: string;
  }>;
}

async function sendGmailMessage({
  to,
  subject,
  text,
  html,
  attachments,
}: SendGmailMessageParams): Promise<void> {
  const creds = getGmailCredentials();
  if (!creds) {
    throw new Error('Gmail SMTP credentials are not configured.');
  }

  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT || '465');
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === 'true'
      : port === 465;
  const shop = await getShopSettings();
  const from = (process.env.SMTP_FROM || `${shop.shopNameEn} <${creds.user}>`).trim();

  const sendVia = async (smtpPort: number, smtpSecure: boolean) => {
    const transporter = nodemailer.createTransport({
      host,
      port: smtpPort,
      secure: smtpSecure,
      auth: creds,
    });
    await transporter.sendMail({
      from,
      to,
      subject,
      text,
      html,
      attachments,
    });
  };

  try {
    await sendVia(port, secure);
  } catch (err: unknown) {
    const errCode = (err as { code?: string })?.code;
    const isConnectionIssue =
      errCode === 'ETIMEDOUT' ||
      errCode === 'ECONNECTION' ||
      errCode === 'ESOCKET' ||
      errCode === 'ECONNREFUSED';

    if (!process.env.SMTP_PORT && port === 465 && isConnectionIssue) {
      await sendVia(587, false);
      return;
    }
    throw err;
  }
}

function formatINR(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export async function sendOwnerPeriodReportEmail({
  to,
  ownerName,
  report,
  isManual = false,
  lang = 'en',
}: {
  to: string;
  ownerName: string;
  report: GeneratedPeriodReport;
  isManual?: boolean;
  lang?: 'en' | 'gu';
}): Promise<void> {
  const shop = await getShopSettings();
  const { summary } = report;
  const isGu = lang === 'gu';
  const agencyName = isGu ? (shop.shopNameGu || shop.shopNameEn) : shop.shopNameEn;
  const reportTypeLabel = isGu
    ? isManual
      ? 'કસ્ટમ તારીખ રિપોર્ટ'
      : 'માસિક ઓટો રિપોર્ટ'
    : isManual
      ? 'Custom Date Report'
      : 'Monthly Auto Report';
  const subject = `${agencyName} — ${reportTypeLabel}: ${summary.label} (IST)`;

  const textLines = isGu
    ? [
        `નમસ્તે ${ownerName},`,
        '',
        `${summary.label} (IST: ${summary.startDateStr} થી ${summary.endDateStr}) માટેનો ${agencyName} ${reportTypeLabel}:`,
        '',
        `કુલ બિલ: ${summary.totalBillsCount} (ચૂકવેલ: ${summary.paidBillsCount}, અંશત: ${summary.partialBillsCount}, બાકી: ${summary.pendingBillsCount})`,
        `કુલ બિલ રકમ: ${formatINR(summary.totalBilledAmount)}`,
        `આવેલ રકમ: ${formatINR(summary.totalPaymentsCollected)} (${summary.totalPaymentsCount} પેમેન્ટ)`,
        `  - રોકડ: ${formatINR(summary.cashCollected)} | ઓનલાઇન/UPI: ${formatINR(summary.onlineCollected)}`,
        `કુલ બાકી રકમ (બધા ગ્રાહકો): ${formatINR(summary.totalOutstandingDue)} (${summary.customersWithDueCount} ગ્રાહકો)`,
        `એડવાન્સ જમા રકમ: ${formatINR(summary.totalAdvanceCredit)}`,
        '',
        `બનાવેલ સમય (IST): ${summary.generatedAtIST}`,
      ]
    : [
        `Hello ${ownerName},`,
        '',
        `Here is your ${agencyName} ${reportTypeLabel} for ${summary.label} (IST: ${summary.startDateStr} to ${summary.endDateStr}).`,
        '',
        `Total Bills: ${summary.totalBillsCount} (Paid: ${summary.paidBillsCount}, Partial: ${summary.partialBillsCount}, Pending: ${summary.pendingBillsCount})`,
        `Total Billed Amount: ${formatINR(summary.totalBilledAmount)}`,
        `Payments Collected: ${formatINR(summary.totalPaymentsCollected)} (${summary.totalPaymentsCount} payments)`,
        `  - Cash: ${formatINR(summary.cashCollected)} | Online/UPI: ${formatINR(summary.onlineCollected)}`,
        `Total Outstanding Due (All Customers): ${formatINR(summary.totalOutstandingDue)} (${summary.customersWithDueCount} customers)`,
        `Total Advance Credit (Jama): ${formatINR(summary.totalAdvanceCredit)}`,
        '',
        `Generated at (IST): ${summary.generatedAtIST}`,
      ];

  const customerRowsHtml =
    summary.customerWiseRows.length > 0
      ? summary.customerWiseRows
          .map((c, idx) => {
            const rowBg = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
            const balanceHtml =
              c.totalDue > 0
                ? `<span style="display:inline-block;padding:2px 7px;border-radius:999px;background:#fef2f2;color:#dc2626;font-weight:700;font-size:11px;white-space:nowrap;">${isGu ? 'બાકી' : 'Due'} ${formatINR(c.totalDue)}</span>`
                : c.totalCredit > 0
                  ? `<span style="display:inline-block;padding:2px 7px;border-radius:999px;background:#ecfdf5;color:#059669;font-weight:700;font-size:11px;white-space:nowrap;">${isGu ? 'જમા' : 'Credit'} ${formatINR(c.totalCredit)}</span>`
                  : `<span style="display:inline-block;padding:2px 7px;border-radius:999px;background:#f1f5f9;color:#64748b;font-weight:600;font-size:11px;white-space:nowrap;">${isGu ? 'ચૂકવેલ' : 'Settled'}</span>`;

            return `
          <tr style="background:${rowBg};">
            <td style="padding:11px 12px; border-bottom:1px solid #e2e8f0; vertical-align:top; width:64%;">
              <div style="font-weight:700; font-size:13.5px; color:#0f172a; word-break:break-word; overflow-wrap:anywhere;">${escapeHtml(c.name)}</div>
              <div style="font-size:11.5px; color:#64748b; margin-top:2px;">${escapeHtml(c.phone)} &bull; ${c.periodBillsCount} ${isGu ? 'બિલ' : 'Bills'}</div>
              <div style="font-size:12px; color:#334155; margin-top:4px; line-height:1.45;">
                ${isGu ? 'બિલ' : 'Billed'}: <strong style="color:#0f172a;">${formatINR(c.periodBilledAmount)}</strong>
                &nbsp;&nbsp;|&nbsp;&nbsp;
                ${isGu ? 'જમા' : 'Paid'}: <strong style="color:#047857;">${formatINR(c.periodPaidAmount)}</strong>
              </div>
            </td>
            <td style="padding:11px 12px; border-bottom:1px solid #e2e8f0; text-align:right; vertical-align:middle; width:36%;">
              ${balanceHtml}
            </td>
          </tr>`;
          })
          .join('')
      : `<tr><td colspan="2" style="padding:16px; text-align:center; color:#64748b; font-size:13px;">${
          isGu
            ? 'આ સમયગાળા માટે કોઈ ગ્રાહક વ્યવહાર કે બાકી રકમ નથી.'
            : 'No customer activity or open balances for this period.'
        }</td></tr>`;

  const baseUrl = getAppBaseUrl();
  const detailedRowsHtml =
    summary.detailedEntries.length > 0
      ? summary.detailedEntries
          .slice(0, 100)
          .map((e, idx) => {
            const rowBg = idx % 2 === 1 ? '#f8fafc' : '#ffffff';
            const afterColor = e.afterTotalDue > 0 ? '#dc2626' : '#059669';
            const downloadBtnHtml =
              e.entryType === 'BILL' && e.billId
                ? `<div style="margin-top:7px;"><a href="${escapeHtml(`${baseUrl}/api/bills/${encodeURIComponent(e.billId)}/print?token=${encodeURIComponent(createBillPrintToken(e.billId))}&lang=${lang}`)}" target="_blank" style="display:inline-block;padding:5px 12px;border-radius:6px;background:#2563eb;color:#ffffff;text-decoration:none;font-size:11.5px;font-weight:700;">${isGu ? 'બિલ ડાઉનલોડ કરો' : 'Download Bill'}</a></div>`
                : '';
            return `
          <tr style="background:${rowBg};">
            <td style="padding:12px; border-bottom:1px solid #e2e8f0; vertical-align:top; width:58%;">
              <div style="font-weight:700; font-size:13.5px; color:#0f172a; word-break:break-word; overflow-wrap:anywhere;">${escapeHtml(e.customerName)}</div>
              <div style="font-size:11.5px; color:#64748b; margin-top:2px;">${escapeHtml(e.dateTimeIST)}</div>
              <div style="font-size:11.5px; color:#334155; margin-top:4px; line-height:1.4;">
                <span style="font-weight:700; color:#1e293b; word-break:break-all; overflow-wrap:anywhere;">${escapeHtml(e.refNumber)}</span>
                <br />
                <span style="display:inline-block; margin-top:2px; padding:1px 6px; border-radius:4px; background:#f1f5f9; color:#475569; font-size:10.5px; font-weight:700;">${escapeHtml(e.entryType)}${e.paymentMethod ? ` • ${escapeHtml(e.paymentMethod)}` : ''}</span>
              </div>
              ${downloadBtnHtml}
            </td>
            <td style="padding:12px; border-bottom:1px solid #e2e8f0; text-align:right; vertical-align:top; width:42%; font-size:12px; line-height:1.6;">
              ${e.billAmount > 0 ? `<div style="color:#0f172a;">${isGu ? 'બિલ' : 'Bill'}: <strong>${formatINR(e.billAmount)}</strong></div>` : ''}
              ${e.paidAmount > 0 ? `<div style="color:#047857;">${isGu ? 'ચૂકવેલ' : 'Paid'}: <strong>${formatINR(e.paidAmount)}</strong></div>` : ''}
              <div style="color:#64748b;">${isGu ? 'પહેલાં' : 'Before'}: <span>${formatINR(e.dueAtThatTime)}</span></div>
              <div style="color:${afterColor}; font-weight:800; font-size:12.5px; margin-top:2px;">${isGu ? 'બાદમાં બાકી' : 'After Due'}: <span>${formatINR(e.afterTotalDue)}</span></div>
            </td>
          </tr>`;
          })
          .join('')
      : `<tr><td colspan="2" style="padding:16px; text-align:center; color:#64748b; font-size:13px;">${
          isGu ? 'આ સમયગાળામાં કોઈ વિગતવાર વ્યવહાર નથી.' : 'No detailed transactions in this period.'
        }</td></tr>`;

  const html = `
    <!DOCTYPE html>
    <html lang="${lang}">
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      </head>
      <body style="margin:0; padding:10px; background:#f8fafc; font-family:Arial, Helvetica, 'Noto Sans Gujarati', sans-serif; color:#0f172a;">
        <div style="width:100%; max-width:760px; margin:0 auto; border:1px solid #cbd5e1; border-radius:12px; overflow:hidden; background:#ffffff; box-sizing:border-box;">
          <div style="background:#0f172a; padding:18px 20px; color:#ffffff;">
            <p style="margin:0 0 4px; font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; color:#93c5fd;">
              ${agencyName} &bull; ${escapeHtml(reportTypeLabel)} (IST)
            </p>
            <h2 style="margin:0; color:#ffffff; font-size:20px; line-height:1.25;">${escapeHtml(summary.label)}</h2>
            <p style="margin:5px 0 0; color:#cbd5e1; font-size:12px;">
              ${isGu ? 'સમયગાળો' : 'Period'}: ${escapeHtml(summary.startDateStr)} ${isGu ? 'થી' : 'to'} ${escapeHtml(summary.endDateStr)} (IST)
            </p>
          </div>

          <div style="padding:16px;">
            <p style="margin:0 0 14px; color:#334155; font-size:14px; line-height:1.5;">
              ${isGu
                ? `નમસ્તે <strong>${escapeHtml(ownerName)}</strong>, અહીં તમારો સંપૂર્ણ વેપાર સારાંશ અને ગ્રાહક ખાતાવહી છે.`
                : `Hello <strong>${escapeHtml(ownerName)}</strong>, here is your business summary &amp; customer ledger.`}
            </p>

            <table role="presentation" style="width:100%; border-collapse:separate; border-spacing:8px; margin:0 0 16px; table-layout:fixed;">
              <tr>
                <td style="padding:12px; border:1px solid #e2e8f0; border-radius:10px; background:#f8fafc; width:50%; vertical-align:top;">
                  <div style="font-size:10.5px; color:#64748b; text-transform:uppercase; font-weight:700;">${isGu ? 'કુલ બિલ' : 'Billed'} (${summary.totalBillsCount})</div>
                  <div style="font-size:16px; color:#0f172a; font-weight:800; margin-top:4px; word-break:break-word;">${formatINR(summary.totalBilledAmount)}</div>
                  <div style="font-size:11px; color:#475569; margin-top:4px; line-height:1.4;">${isGu ? `ચૂકવેલ ${summary.paidBillsCount} &bull; અંશત ${summary.partialBillsCount} &bull; બાકી ${summary.pendingBillsCount}` : `Paid ${summary.paidBillsCount} &bull; Part ${summary.partialBillsCount} &bull; Due ${summary.pendingBillsCount}`}</div>
                </td>
                <td style="padding:12px; border:1px solid #a7f3d0; border-radius:10px; background:#ecfdf5; width:50%; vertical-align:top;">
                  <div style="font-size:10.5px; color:#047857; text-transform:uppercase; font-weight:700;">${isGu ? 'આવેલ રકમ' : 'Collected'} (${summary.totalPaymentsCount})</div>
                  <div style="font-size:16px; color:#065f46; font-weight:800; margin-top:4px; word-break:break-word;">${formatINR(summary.totalPaymentsCollected)}</div>
                  <div style="font-size:11px; color:#047857; margin-top:4px; line-height:1.4;">${isGu ? `રોકડ ${formatINR(summary.cashCollected)}<br/>ઓનલાઇન ${formatINR(summary.onlineCollected)}` : `Cash ${formatINR(summary.cashCollected)}<br/>Online ${formatINR(summary.onlineCollected)}`}</div>
                </td>
              </tr>
              <tr>
                <td style="padding:12px; border:1px solid #fecaca; border-radius:10px; background:#fef2f2; width:50%; vertical-align:top;">
                  <div style="font-size:10.5px; color:#b91c1c; text-transform:uppercase; font-weight:700;">${isGu ? 'બાકી રકમ' : 'Pending Due'} (${summary.customersWithDueCount})</div>
                  <div style="font-size:16px; color:#dc2626; font-weight:800; margin-top:4px; word-break:break-word;">${formatINR(summary.totalOutstandingDue)}</div>
                </td>
                <td style="padding:12px; border:1px solid #bfdbfe; border-radius:10px; background:#eff6ff; width:50%; vertical-align:top;">
                  <div style="font-size:10.5px; color:#1d4ed8; text-transform:uppercase; font-weight:700;">${isGu ? 'જમા રકમ' : 'Advance Credit'}</div>
                  <div style="font-size:16px; color:#1e40af; font-weight:800; margin-top:4px; word-break:break-word;">${formatINR(summary.totalAdvanceCredit)}</div>
                </td>
              </tr>
            </table>

            <h3 style="margin:0 0 8px; font-size:13px; text-transform:uppercase; letter-spacing:0.04em; color:#334155;">${isGu ? 'ગ્રાહક મુજબ વિગત' : 'Customer-Wise Breakdown'}</h3>
            <table role="presentation" style="width:100%; border-collapse:collapse; border:1px solid #e2e8f0; margin-bottom:20px; table-layout:fixed;">
              <thead>
                <tr style="background:#f1f5f9;">
                  <th style="padding:9px 12px; text-align:left; font-size:11px; color:#475569; text-transform:uppercase; width:64%;">${isGu ? 'ગ્રાહક / કુલ' : 'Customer / Totals'}</th>
                  <th style="padding:9px 12px; text-align:right; font-size:11px; color:#475569; text-transform:uppercase; width:36%;">${isGu ? 'બેલેન્સ' : 'Balance'}</th>
                </tr>
              </thead>
              <tbody>
                ${customerRowsHtml}
              </tbody>
            </table>

            <h3 style="margin:0 0 8px; font-size:13px; text-transform:uppercase; letter-spacing:0.04em; color:#334155;">${isGu ? 'વિગતવાર ખાતાવહી' : 'Detailed Ledger Entries'}</h3>
            <table role="presentation" style="width:100%; border-collapse:collapse; border:1px solid #e2e8f0; margin-bottom:16px; table-layout:fixed;">
              <thead>
                <tr style="background:#f1f5f9;">
                  <th style="padding:9px 12px; text-align:left; font-size:11px; color:#475569; text-transform:uppercase; width:58%;">${isGu ? 'ગ્રાહક / રેફ #' : 'Customer / Ref'}</th>
                  <th style="padding:9px 12px; text-align:right; font-size:11px; color:#475569; text-transform:uppercase; width:42%;">${isGu ? 'રકમ' : 'Amounts'}</th>
                </tr>
              </thead>
              <tbody>
                ${detailedRowsHtml}
              </tbody>
            </table>

            <p style="margin:0; font-size:11.5px; color:#64748b; border-top:1px solid #e2e8f0; padding-top:12px;">
              ${isGu ? 'બનાવેલ સમય' : 'Generated at'}: ${escapeHtml(summary.generatedAtIST)} (IST) &bull; ${agencyName}
            </p>
          </div>
        </div>
      </body>
    </html>
  `;

  await sendGmailMessage({
    to,
    subject,
    text: textLines.join('\n'),
    html,
  });
}
