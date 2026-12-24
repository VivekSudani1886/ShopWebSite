import Header from '@/components/public/Header';
import Footer from '@/components/public/Footer';
import HeroSection from '@/components/public/HeroSection';
import OwnerInfoCard from '@/components/public/OwnerInfoCard';
import HowToOrderSection from '@/components/public/HowToOrderSection';
import PublicCatalogClient from '@/components/public/PublicCatalogClient';
import ScrollToTop from '@/components/public/ScrollToTop';
import { getActiveOrderedCategories, getCategoryGuMap, getCategoryFilterGroups } from '@/lib/categories';
import { getAllActiveProductsCached } from '@/lib/products';

// Enable Incremental Static Regeneration (ISR) to cache the page at the global edge CDN
// Re-generated in the background every 60s or on-demand whenever owner adds/edits products
export const revalidate = 60;

export default async function HomePage() {
  // Keep HomePage cookie-free so Vercel Edge CDN serves cached ISR HTML instantly
  const isLoggedIn = false;

  // Fetch cached categories and products at build / ISR time
  const [categories, categoryGuMap, filterGroups, rawProducts] = await Promise.all([
    getActiveOrderedCategories(),
    getCategoryGuMap(),
    getCategoryFilterGroups(),
    getAllActiveProductsCached(),
  ]);

  // Fallback: If categories table returns empty, derive unique categories from products
  const finalCategories =
    categories.length > 0
      ? categories
      : Array.from(new Set(rawProducts.map((p) => p.category).filter(Boolean) as string[])).sort((a, b) =>
          a.localeCompare(b)
        );

  // Dynamic metrics calculation for hero section
  const totalProducts = rawProducts.length;
  const totalCategories = finalCategories.length;

  const totalVariants = rawProducts.reduce((sum, p) => {
    if (Array.isArray(p.variants) && p.variants.length > 0) {
      return sum + p.variants.length;
    }
    return sum + (p.price != null ? 1 : 0);
  }, 0);

  const brandSet = new Set<string>();
  for (const p of rawProducts) {
    const name = (p.name || '').trim();
    if (!name) continue;
    const lower = name.toLowerCase();
    let b = '';
    if (lower.startsWith('goldflake') || lower.startsWith('gold flake')) b = 'Gold Flake';
    else if (lower.startsWith('foursquare') || lower.startsWith('four square')) b = 'Four Square';
    else if (lower.startsWith('gold stug')) b = 'Gold Stug';
    else if (lower.startsWith('mahak silver')) b = 'Mahak Silver';
    else if (lower.startsWith('parle')) b = 'Parle';
    else if (lower.startsWith('britannia')) b = 'Britannia';
    else if (lower.startsWith('cadbury')) b = 'Cadbury';
    else if (lower.startsWith('sunfeast')) b = 'Sunfeast';
    else if (lower.startsWith('baghban')) b = 'Baghban';
    else if (lower.startsWith('marlboro')) b = 'Marlboro';
    else if (lower.startsWith('sabras')) b = 'Sabras';
    else if (lower.startsWith('555') || lower.includes('555')) b = '555';
    else {
      b = name.split(/\s+/)[0];
    }
    if (b) brandSet.add(b.toLowerCase());
  }
  const totalBrands = brandSet.size;

  return (
    <div className="public-page-zoom flex min-h-screen flex-col bg-white text-slate-900 font-sans pb-16 md:pb-0">
      <Header isLoggedIn={isLoggedIn} />
      <HeroSection
        metrics={{
          products: totalProducts,
          categories: totalCategories,
          variants: totalVariants,
          brands: totalBrands,
        }}
      />
      {/* 3. New Compact Owner Information Card (Mobile Only) */}
      <OwnerInfoCard />

      {/* 3.5 Quick 4-Step Ordering Guide (Mobile & Desktop) */}
      <HowToOrderSection />

      {/* 4. Main Interactive Catalog Section */}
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
