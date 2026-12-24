import { getAllCatalogProducts } from '@/lib/catalogActions';
import CatalogPrintView from '@/components/public/CatalogPrintView';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Product Price List (PDF)',
  description: 'Complete wholesale product price list with variants in English and Gujarati.',
};

export const dynamic = 'force-dynamic';

export default async function CatalogPdfPage() {
  const data = await getAllCatalogProducts();

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 font-sans print:bg-white print:min-h-0 print:p-0 print:m-0">
      <CatalogPrintView initialData={data} />
    </div>
  );
}
