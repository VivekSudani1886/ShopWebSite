import Header from '@/components/public/Header';
import Footer from '@/components/public/Footer';
import HowToOrderSection from '@/components/public/HowToOrderSection';
import PublicCatalogClient from '@/components/public/PublicCatalogClient';
import ScrollToTop from '@/components/public/ScrollToTop';
import { getActiveOrderedCategories, getCategoryGuMap, getCategoryFilterGroups } from '@/lib/categories';
import { getAllActiveProductsCached } from '@/lib/products';

export const revalidate = 60;

export default async function ProductsPage() {
  // Keep ProductsPage cookie-free so Vercel Edge CDN serves cached ISR HTML instantly
  const isLoggedIn = false;

  // Fetch cached categories and products
  const [categories, categoryGuMap, filterGroups, rawProducts] = await Promise.all([
    getActiveOrderedCategories(),
    getCategoryGuMap(),
    getCategoryFilterGroups(),
    getAllActiveProductsCached(),
  ]);

  // Derive unique categories from products if categories table is empty
  const finalCategories =
    categories.length > 0
      ? categories
      : Array.from(new Set(rawProducts.map((p) => p.category).filter(Boolean) as string[])).sort((a, b) =>
          a.localeCompare(b)
        );

  return (
    <div className="public-page-zoom flex min-h-screen flex-col bg-white text-slate-900 font-sans pb-16 md:pb-0">
      <Header isLoggedIn={isLoggedIn} />
      
      {/* Dedicated Products Page (No HeroSection on this page) */}
      <HowToOrderSection />
      <PublicCatalogClient
        categories={finalCategories}
        categoryGuMap={categoryGuMap}
        filterGroupMap={filterGroups.filterGroupMap}
        filterGroupGuMap={filterGroups.filterGroupGuMap}
        allProducts={rawProducts}
        isLoggedIn={isLoggedIn}
        isFullCatalogPage={true}
      />

      <Footer />
      <ScrollToTop />
    </div>
  );
}

