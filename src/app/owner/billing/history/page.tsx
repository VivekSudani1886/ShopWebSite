import { requireAdmin } from '@/lib/auth';
import { getBillingHistory } from '@/lib/billingActions';
import BillingHistorySection from '@/components/owner/billing/BillingHistorySection';
import type { Metadata } from 'next';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Billing History',
  description: 'View billing history, search invoices, and download PDF bills.',
};

export default async function OwnerBillingHistoryPage() {
  const [, initialBills] = await Promise.all([
    requireAdmin(),
    getBillingHistory(),
  ]);

  return (
    <div className="space-y-4 font-sans">
      <BillingHistorySection initialBills={initialBills} />
    </div>
  );
}
