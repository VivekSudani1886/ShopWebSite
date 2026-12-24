import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { getISTDateParts, getPreviousISTMonthRange } from '@/lib/monthlyReport';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';
import ReportsClient from '@/components/owner/reports/ReportsClient';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Reports | Owner Portal',
  description: 'Customer-wise detailed bills, transactions, dues, and CSV/Email exports in IST.',
};

export default async function OwnerReportsPage() {
  await requireAdmin();

  const customers = isDummyMode()
    ? getDummyStore().customers.map((c) => ({ id: c.id, name: c.name, phone: c.phone }))
    : process.env.DATABASE_URL?.trim()
    ? await prisma.customer.findMany({
        select: {
          id: true,
          name: true,
          phone: true,
        },
        orderBy: { name: 'asc' },
      })
    : [];
  const prevMonth = getPreviousISTMonthRange();
  const todayIST = getISTDateParts();

  return (
    <ReportsClient
      customers={customers}
      defaultReportDates={{
        lastMonthFrom: prevMonth.startDateStr,
        lastMonthTo: prevMonth.endDateStr,
        thisMonthFrom: `${todayIST.yyyyMm}-01`,
        today: todayIST.yyyyMmDd,
      }}
    />
  );
}
