import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import {
  getBillingCustomers,
  getBillingProducts,
} from '@/lib/billingActions';
import { getOrderedCategories, getCategoryGuMap, getCategoryFilterGroups } from '@/lib/categories';
import { getBillForFullEditAction } from '@/lib/billEditActions';
import BillingDashboardClient from '@/components/owner/billing/BillingDashboardClient';
import type { Metadata } from 'next';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Billing & Customer Ledger',
  description: 'Wholesale product billing, previous balance calculation, and PDF invoices.',
};

export default async function OwnerBillingPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string; editBillId?: string }>;
}) {
  await requireAdmin();

  const resolvedParams = searchParams ? await searchParams : {};
  if (resolvedParams?.tab === 'history') {
    redirect('/owner/billing/history');
  }

  const editBillPromise = resolvedParams?.editBillId
    ? getBillForFullEditAction(resolvedParams.editBillId)
    : Promise.resolve(null);

  // Only load live billing data (Billing History lives on its own /owner/billing/history route)
  const [customers, products, categories, categoryGuMap, filterGroups, editBillRes] =
    await Promise.all([
      getBillingCustomers(),
      getBillingProducts(),
      getOrderedCategories(),
      getCategoryGuMap(),
      getCategoryFilterGroups(),
      editBillPromise,
    ]);

  return (
    <BillingDashboardClient
      initialCustomers={customers}
      products={products}
      categories={categories}
      categoryGuMap={categoryGuMap}
      filterGroupMap={filterGroups.filterGroupMap}
      filterGroupGuMap={filterGroups.filterGroupGuMap}
      initialEditBill={editBillRes?.success ? editBillRes.bill || null : null}
    />
  );
}
