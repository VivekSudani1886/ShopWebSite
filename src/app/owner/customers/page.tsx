import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import CustomerListClient from '@/components/owner/customers/CustomerListClient';
import { getCachedCustomersSummary } from '@/lib/customerActions';
import { getISTDateParts, getPreviousISTMonthRange } from '@/lib/monthlyReport';

export const dynamic = 'force-dynamic';

export default async function OwnerCustomersPage() {
  await requireAdmin();

  const [customers, portalRows] = await Promise.all([
    getCachedCustomersSummary(),
    process.env.DATABASE_URL?.trim()
      ? prisma.$queryRaw<
          Array<{
            id: string;
            portalEnabled: boolean;
            portalPinPlain: string | null;
            portalShareToken: string | null;
          }>
        >`SELECT "id", "portalEnabled", "portalPinPlain", "portalShareToken" FROM "Customer"`.catch(
          () => []
        )
      : Promise.resolve([]),
  ]);

  const portalMap = new Map(
    portalRows.map((r) => [
      r.id,
      {
        portalEnabled: Boolean(r.portalEnabled),
        portalPinPlain: r.portalPinPlain ?? null,
        portalShareToken: r.portalShareToken ?? null,
      },
    ])
  );

  const enrichedCustomers = customers.map((c) => {
    const p = portalMap.get(c.id);
    return {
      ...c,
      portalEnabled: p?.portalEnabled ?? false,
      portalPinPlain: p?.portalPinPlain ?? null,
      portalShareToken: p?.portalShareToken ?? null,
    };
  });

  const prevMonth = getPreviousISTMonthRange();
  const todayIST = getISTDateParts();

  return (
    <CustomerListClient
      initialCustomers={enrichedCustomers}
      defaultReportDates={{
        lastMonthFrom: prevMonth.startDateStr,
        lastMonthTo: prevMonth.endDateStr,
        thisMonthFrom: `${todayIST.yyyyMm}-01`,
        today: todayIST.yyyyMmDd,
      }}
    />
  );
}

