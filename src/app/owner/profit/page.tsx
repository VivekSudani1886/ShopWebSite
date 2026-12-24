import { requireAdmin } from '@/lib/auth';
import { getProfitPerBillAction } from '@/lib/profitActions';
import ProfitPerBillClient from '@/components/owner/profit/ProfitPerBillClient';

export const dynamic = 'force-dynamic';

export default async function OwnerProfitPage() {
  await requireAdmin();
  const initialData = await getProfitPerBillAction({ dateRange: 'all' });

  return <ProfitPerBillClient initialData={initialData} />;
}
