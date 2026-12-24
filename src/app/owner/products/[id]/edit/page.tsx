import { notFound } from 'next/navigation';
import EditProductForm from '@/components/owner/EditProductForm';
import { getOrderedCategories, getCategoryGuMap } from '@/lib/categories';
import { getProductByIdFast } from '@/lib/products';

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;

  const [product, categories, categoryGuMap] = await Promise.all([
    getProductByIdFast(resolvedParams.id),
    getOrderedCategories(),
    getCategoryGuMap(),
  ]);

  if (!product) {
    notFound();
  }

  return <EditProductForm product={product} categories={categories} categoryGuMap={categoryGuMap} />;
}
