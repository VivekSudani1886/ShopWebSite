import { NextRequest, NextResponse } from 'next/server';
import prisma, { hasPrismaField } from '@/lib/prisma';
import {
  generateISTPeriodReport,
  getPreviousISTMonthRange,
} from '@/lib/monthlyReport';
import {
  isGmailSenderConfigured,
  sendOwnerPeriodReportEmail,
} from '@/lib/ownerMailer';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  if (!process.env.DATABASE_URL?.trim()) {
    return NextResponse.json({
      ok: false,
      skipped: true,
      reason: 'DATABASE_URL is not configured.',
    });
  }

  const cronSecret = (process.env.CRON_SECRET || '').trim();
  if (cronSecret) {
    const authHeader = req.headers.get('authorization') || '';
    if (authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === 'production') {
    return NextResponse.json(
      { error: 'CRON_SECRET is not configured' },
      { status: 500 }
    );
  }

  if (!isGmailSenderConfigured()) {
    return NextResponse.json(
      { error: 'Gmail SMTP credentials are not configured' },
      { status: 500 }
    );
  }

  const range = getPreviousISTMonthRange();

  const hasLangField = hasPrismaField('Owner', 'monthlyReportLang');
  const recipients = await prisma.owner.findMany({
    where: {
      isActive: true,
      monthlyReportEnabled: true,
      email: { not: null },
      OR: [
        { lastMonthlyReportMonth: null },
        { lastMonthlyReportMonth: { not: range.monthKey } },
      ],
    },
    select: {
      id: true,
      username: true,
      email: true,
      ...(hasLangField ? { monthlyReportLang: true } : {}),
    },
  });

  const langByOwnerId = new Map<string, 'en' | 'gu'>();
  if (!hasLangField && recipients.length > 0) {
    try {
      const rawLangs = await prisma.$queryRaw<Array<{ id: string; monthlyReportLang: string | null }>>`
        SELECT "id", "monthlyReportLang" FROM "Owner" WHERE "monthlyReportEnabled" = true
      `;
      rawLangs.forEach((r) => {
        langByOwnerId.set(r.id, r.monthlyReportLang === 'gu' ? 'gu' : 'en');
      });
    } catch {}
  }

  if (recipients.length === 0) {
    return NextResponse.json({
      success: true,
      month: range.monthKey,
      sentCount: 0,
      message: 'No subscribed active owners pending for this month.',
    });
  }

  const report = await generateISTPeriodReport(range);
  const sentTo: string[] = [];
  const failed: Array<{ email: string; error: string }> = [];

  for (const owner of recipients) {
    const email = owner.email?.trim();
    if (!email) continue;

    const ownerLang: 'en' | 'gu' = hasLangField
      ? ((owner as { monthlyReportLang?: string }).monthlyReportLang === 'gu' ? 'gu' : 'en')
      : (langByOwnerId.get(owner.id) || 'en');

    try {
      await sendOwnerPeriodReportEmail({
        to: email,
        ownerName: owner.username,
        report,
        isManual: false,
        lang: ownerLang,
      });

      await prisma.owner.update({
        where: { id: owner.id },
        data: { lastMonthlyReportMonth: range.monthKey },
      });

      sentTo.push(email);
    } catch (err: unknown) {
      failed.push({
        email,
        error: err instanceof Error ? err.message : 'Failed to send email',
      });
    }
  }

  await prisma.activityLog.create({
    data: {
      userEmail: 'system-cron',
      action: 'MONTHLY_REPORT_SENT',
      details: {
        month: range.monthKey,
        sentTo,
        failed,
      },
    },
  });

  return NextResponse.json({
    success: failed.length === 0,
    month: range.monthKey,
    sentCount: sentTo.length,
    sentTo,
    failed,
  });
}
