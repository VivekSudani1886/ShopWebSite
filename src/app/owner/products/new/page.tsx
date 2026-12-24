import { getOrderedCategories, getCategoryGuMap } from '@/lib/categories';
import NewProductForm from '@/components/owner/NewProductForm';

export default async function NewProductPage() {
  const [categories, categoryGuMap] = await Promise.all([
    getOrderedCategories(),
    getCategoryGuMap(),
  ]);
  return <NewProductForm categories={categories} categoryGuMap={categoryGuMap} />;
}
