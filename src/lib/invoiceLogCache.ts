import { unstable_cache } from 'next/cache';
import prisma from '@/lib/prisma';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';

const getCachedInvoiceBillIdArray = unstable_cache(
  async (): Promise<string[]> => {
    if (!process.env.DATABASE_URL?.trim()) {
      return [];
    }
    const invoiceLogs = await prisma.activityLog.findMany({
      where: { action: 'CREATE_INVOICE' },
      select: { details: true },
    });
    return invoiceLogs
      .map((log) => (log.details as { billId?: string } | null)?.billId)
      .filter((id): id is string => Boolean(id));
  },
  ['invoice-bill-ids'],
  { tags: ['bills'], revalidate: 300 }
);

export async function getInvoiceBillIdsCached(): Promise<Set<string>> {
  if (isDummyMode()) {
    return new Set(
      getDummyStore().bills.filter((b) => b.isInvoice).map((b) => b.id)
    );
  }
  const ids = await getCachedInvoiceBillIdArray();
  return new Set(ids);
}
