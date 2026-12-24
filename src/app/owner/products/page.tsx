import { requireAdmin } from '@/lib/auth';
import { getAllProductsCached } from '@/lib/products';
import { getOrderedCategories, getCategoryGuMap, getCategoryFilterGroups } from '@/lib/categories';
import OwnerProductsSectionClient from '@/components/owner/OwnerProductsSectionClient';
import ScrollToTop from '@/components/public/ScrollToTop';
import type { Metadata } from 'next';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Manage Products',
  description: 'Add, edit, or deactivate wholesale products and categories.',
};

export default async function OwnerProductsPage() {
  await requireAdmin();
  const [rawProducts, categories, categoryGuMap, filterGroups] = await Promise.all([
    getAllProductsCached(),
    getOrderedCategories(),
    getCategoryGuMap(),
    getCategoryFilterGroups(),
  ]);

  return (
    <div className="space-y-4 font-sans">
      <OwnerProductsSectionClient
        initialProducts={rawProducts}
        categories={categories}
        categoryGuMap={categoryGuMap}
        filterGroupMap={filterGroups.filterGroupMap}
        filterGroupGuMap={filterGroups.filterGroupGuMap}
      />
      <ScrollToTop />
    </div>
  );
}
