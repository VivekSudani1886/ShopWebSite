import { Suspense } from 'react';
import { requireAdmin } from '@/lib/auth';
import { getProfitPerBillAction } from '@/lib/profitActions';
import ProfitPerBillClient from '@/components/owner/profit/ProfitPerBillClient';
import LoadingModal from '@/components/common/LoadingModal';

export const dynamic = 'force-dynamic';

async function ProfitContent() {
  const initialData = await getProfitPerBillAction({ dateRange: 'all' });
  return <ProfitPerBillClient initialData={initialData} />;
}

export default async function OwnerProfitPage() {
  await requireAdmin();

  return (
    <Suspense fallback={<LoadingModal isRouteLoading />}>
      <ProfitContent />
    </Suspense>
  );
}
