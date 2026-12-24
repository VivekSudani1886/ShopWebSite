'use server';

import prisma, { hasPrismaField } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';
import { invalidateOwnerCaches } from '@/lib/ownerSession';
import { uploadImageToCloudinaryOrLocal } from '@/lib/cloudinary';
import {
  generateISTPeriodReport,
  getCustomISTDateRange,
} from '@/lib/monthlyReport';
import {
  isGmailSenderConfigured,
  sendOwnerPeriodReportEmail,
} from '@/lib/ownerMailer';

export async function updateOwnerProfilePhoto(ownerId: string, imageUrl: string) {
  const currentUser = await requireAdmin();

  if (!ownerId) {
    throw new Error('Owner ID is required');
  }

  if (currentUser.id !== ownerId && !currentUser.isPrimary) {
    throw new Error('Unauthorized: You can only update your own profile photo.');
  }

  if (isDummyMode()) {
    const target = getDummyStore().owners.find((o) => o.id === ownerId);
    if (target) target.image = imageUrl;
    return { success: true, imageUrl };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error('Database is not configured yet.');
  }

  // Update the Owner record with the new image URL
  await prisma.owner.update({
    where: { id: ownerId },
    data: { image: imageUrl },
  });

  invalidateOwnerCaches(ownerId);
  return { success: true, imageUrl };
}

export async function uploadImageDirect(formData: FormData) {
  await requireAdmin();

  const file = formData.get('file') as File | null;
  if (!file || file.size === 0) {
    throw new Error('No file provided');
  }

  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);
  const liveUrl = await uploadImageToCloudinaryOrLocal(buffer, file.name || 'profile.jpg');

  return { url: liveUrl };
}

export async function toggleMonthlyReportAction(enabled: boolean) {
  const currentUser = await requireAdmin();

  if (enabled && !currentUser.email?.trim()) {
    return {
      success: false,
      error: 'No email address is linked to your owner account. Add an email first.',
    };
  }

  if (isDummyMode()) {
    return { success: true as const, monthlyReportEnabled: Boolean(enabled) };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false as const, error: 'Database is not configured yet.' };
  }

  await prisma.owner.update({
    where: { id: currentUser.id },
    data: { monthlyReportEnabled: Boolean(enabled) },
  });

  invalidateOwnerCaches(currentUser.id);
  return { success: true, monthlyReportEnabled: Boolean(enabled) };
}

export async function updateMonthlyReportLangAction(lang: 'en' | 'gu') {
  const currentUser = await requireAdmin();
  const normalizedLang: 'en' | 'gu' = lang === 'gu' ? 'gu' : 'en';

  if (isDummyMode()) {
    return { success: true as const, monthlyReportLang: normalizedLang };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { success: false as const, error: 'Database is not configured yet.', monthlyReportLang: normalizedLang };
  }

  if (hasPrismaField('Owner', 'monthlyReportLang')) {
    await prisma.owner.update({
      where: { id: currentUser.id },
      data: { monthlyReportLang: normalizedLang } as Record<string, unknown>,
    });
  } else {
    await prisma.$executeRaw`
      UPDATE "Owner" SET "monthlyReportLang" = ${normalizedLang}, "updatedAt" = NOW() WHERE "id" = ${currentUser.id}
    `;
  }

  invalidateOwnerCaches(currentUser.id);
  return { success: true, monthlyReportLang: normalizedLang };
}

export async function sendCustomDateReportAction(fromDate: string, toDate: string) {
  const currentUser = await requireAdmin();

  const toEmail = currentUser.email?.trim();
  if (!toEmail) {
    return {
      success: false,
      error: 'No email address is linked to your owner account.',
    };
  }

  if (!process.env.DATABASE_URL?.trim()) {
    return {
      success: false,
      error: 'Database is not configured yet.',
    };
  }

  if (!isGmailSenderConfigured()) {
    return {
      success: false,
      error: 'Email sender is not configured. Set SMTP_USER and SMTP_PASS in .env.',
    };
  }

  try {
    const range = getCustomISTDateRange(fromDate, toDate);
    const report = await generateISTPeriodReport(range);

    await sendOwnerPeriodReportEmail({
      to: toEmail,
      ownerName: currentUser.username,
      report,
      isManual: true,
    });

    await prisma.activityLog.create({
      data: {
        userEmail: toEmail,
        action: 'MANUAL_REPORT_SENT',
        details: {
          fromDate: range.startDateStr,
          toDate: range.endDateStr,
          totalBills: report.summary.totalBillsCount,
          totalPayments: report.summary.totalPaymentsCount,
        },
      },
    });

    return {
      success: true,
      sentTo: toEmail,
      summary: {
        label: report.summary.label,
        totalBillsCount: report.summary.totalBillsCount,
        totalBilledAmount: report.summary.totalBilledAmount,
        totalPaymentsCollected: report.summary.totalPaymentsCollected,
        totalOutstandingDue: report.summary.totalOutstandingDue,
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Failed to send report email.',
    };
  }
}
