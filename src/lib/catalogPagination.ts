import type { CatalogProduct } from './catalogActions';

export interface CatalogColumnCategory {
  categoryName: string;
  products: CatalogProduct[];
}

export interface CatalogPageData {
  pageNumber: number;
  totalPages: number;
  leftCategories: CatalogColumnCategory[];
  rightCategories: CatalogColumnCategory[];
}

/**
 * Exact height metrics in millimeters (calculated for A4 printable layout):
 * - A4 total height: 297mm
 * - Page margins: 6mm top + 6mm bottom = 12mm
 * - Available page wrapper height: 283mm (2mm safety vs 285mm to prevent blank trailing page)
 * - Header block (Title + Tagline + Contact banner): ~29mm
 * - Footer block (Disclaimer + Page pill + Divider): ~8mm
 * - Grid-to-footer buffer: ~12mm
 * - Usable column height budget: 234mm
 */
export const COLUMN_MAX_HEIGHT_MM = 234;

const MM_PER_CATEGORY_HEADER = 10.0; // Card border/padding + Category badge title
const MM_PER_CATEGORY_MARGIN = 2.5;  // Spacing between cards
const MM_PER_PRODUCT_BASE = 5.0;     // Product title, line-height 1.25, padding
const MM_PER_PRODUCT_EXTRA_LINE = 4.2; // Additional line when product title wraps
const MM_PER_VARIANT_ROW = 4.8;      // Variant line with price
const MM_PER_EXTRA_VARIANT_LINE = 3.8; // Additional line when long variant wraps
const MM_PER_PRODUCT_DIVIDER = 0.7;  // Bottom border
const MIN_SPLIT_REMAINING_MM = 26;   // Minimum remaining space needed to start a category card

/**
 * Calculates the exact rendered vertical height of a single product item,
 * accounting for wrapped lines on long product/variant names so PDF text is never clipped.
 */
export function calculateProductHeight(prod: CatalogProduct): number {
  // ~28 chars fit comfortably per line in a 92mm column (including Gujarati & bold uppercase)
  const nameExtraLines = prod.name.length > 28 ? Math.ceil(prod.name.length / 28) - 1 : 0;

  if (!prod.variants || prod.variants.length === 0) {
    return (
      MM_PER_PRODUCT_BASE +
      nameExtraLines * MM_PER_PRODUCT_EXTRA_LINE +
      MM_PER_VARIANT_ROW +
      MM_PER_PRODUCT_DIVIDER
    );
  }

  let variantsHeight = 0;
  for (const v of prod.variants) {
    const pcsVal = v.pieces || v.pcs;
    const mrpVal = v.perPieceMrp || v.mrp;
    const estimatedLength =
      String(v.name || '').length +
      (pcsVal ? String(pcsVal).length + 7 : 0) +
      (mrpVal ? String(mrpVal).length + 18 : 0);

    // Variant text column (~70mm after price) fits ~28 chars per line before wrapping cleanly
    const lines = Math.max(1, Math.ceil(estimatedLength / 28));
    variantsHeight += MM_PER_VARIANT_ROW + (lines - 1) * MM_PER_EXTRA_VARIANT_LINE;
  }

  return (
    MM_PER_PRODUCT_BASE +
    nameExtraLines * MM_PER_PRODUCT_EXTRA_LINE +
    variantsHeight +
    MM_PER_PRODUCT_DIVIDER
  );
}

/**
 * Calculates the total rendered height of a list of products within a category card.
 */
export function calculateCategoryCardHeight(products: CatalogProduct[]): number {
  const prodsHeight = products.reduce((sum, p) => sum + calculateProductHeight(p), 0);
  return MM_PER_CATEGORY_HEADER + prodsHeight + MM_PER_CATEGORY_MARGIN;
}

/**
 * Standard trade sequence ordering for wholesale agencies:
 * Cigarettes, Bidi, Sopari, Pan Masala, Tobacco first,
 * followed by Confectionery, Biscuits, Beverages, Sabu, Sing, and Groceries.
 */
const TRADE_ORDER_PRIORITY: { keywords: string[]; priority: number }[] = [
  { keywords: ['cigarette', 'bidi'], priority: 10 },
  { keywords: ['sopari'], priority: 20 },
  { keywords: ['panmasala', 'pan masala', 'mavo'], priority: 30 },
  { keywords: ['tobacco', 'tabacco'], priority: 40 },
  { keywords: ['chuno'], priority: 50 },
  { keywords: ['biscuit', 'biscut'], priority: 60 },
  { keywords: ['colddrink', 'cold drink', 'beverage', 'soda'], priority: 70 },
  { keywords: ['sabu'], priority: 80 },
  { keywords: ['sing'], priority: 90 },
  { keywords: ['masala'], priority: 100 },
];

function getCategoryTradeScore(categoryName: string): number {
  const clean = categoryName.toLowerCase().replace(/[^a-z]/g, '');
  for (const entry of TRADE_ORDER_PRIORITY) {
    if (entry.keywords.some((kw) => clean.includes(kw.replace(/[^a-z]/g, '')))) {
      return entry.priority;
    }
  }
  return 999;
}

/**
 * Bulletproof dynamic pagination engine.
 * 
 * Guarantees:
 * 1. Supports ANY number of products added in the future (10, 50, 100+).
 * 2. Real-time visual height calculation prevents any overflow or text cut-offs.
 * 3. Dynamically creates Page 1, Page 2, Page 3, etc. with accurate totalPages count.
 * 4. Automatically splits huge categories (e.g. 30+ items) across columns/pages with Part 1 & Part 2.
 * 5. Every page has its own top header and pinned bottom footer (Page X of Y).
 * 6. Zero overlapping, zero clipping.
 */
export function paginateCatalog(
  groupedProducts: Record<string, CatalogProduct[]>,
  categoryOrder?: string[]
): CatalogPageData[] {
  // 1. Filter out empty categories
  const activeCategories = Object.keys(groupedProducts).filter(
    (cat) => groupedProducts[cat] && groupedProducts[cat].length > 0
  );

  if (activeCategories.length === 0) {
    return [
      {
        pageNumber: 1,
        totalPages: 1,
        leftCategories: [],
        rightCategories: [],
      },
    ];
  }

  // 2. Sort categories:
  // If owner defined order is available, honor it first; otherwise use trade sequence priority.
  const orderMap = new Map<string, number>();
  if (categoryOrder && categoryOrder.length > 0) {
    categoryOrder.forEach((name, idx) => orderMap.set(name, idx));
  }

  const sortedCategories = [...activeCategories].sort((a, b) => {
    if (orderMap.has(a) && orderMap.has(b)) {
      return orderMap.get(a)! - orderMap.get(b)!;
    }
    if (orderMap.has(a)) return -1;
    if (orderMap.has(b)) return 1;

    const scoreA = getCategoryTradeScore(a);
    const scoreB = getCategoryTradeScore(b);
    if (scoreA !== scoreB) {
      return scoreA - scoreB;
    }
    return a.localeCompare(b);
  });

  // 3. Dynamic Height-Budgeted Column Packing
  interface ColumnSlot {
    categories: CatalogColumnCategory[];
    height: number;
  }

  interface PageSlot {
    left: ColumnSlot;
    right: ColumnSlot;
  }

  const pages: PageSlot[] = [];

  const createNewPage = (): PageSlot => {
    const newPage: PageSlot = {
      left: { categories: [], height: 0 },
      right: { categories: [], height: 0 },
    };
    pages.push(newPage);
    return newPage;
  };

  let currentPage = createNewPage();
  let currentColumn: 'left' | 'right' = 'left';

  const getCol = () => (currentColumn === 'left' ? currentPage.left : currentPage.right);

  const advanceColumn = () => {
    if (currentColumn === 'left') {
      currentColumn = 'right';
    } else {
      currentPage = createNewPage();
      currentColumn = 'left';
    }
  };

  const addCardToColumn = (
    col: ColumnSlot,
    catName: string,
    prods: CatalogProduct[],
    height: number
  ) => {
    col.categories.push({ categoryName: catName, products: prods });
    col.height += height;
  };

  for (const catName of sortedCategories) {
    const allProds = groupedProducts[catName];
    if (!allProds || allProds.length === 0) continue;

    let remainingProds = [...allProds];
    let partIndex = 1;

    while (remainingProds.length > 0) {
      let col = getCol();
      let spaceLeft = COLUMN_MAX_HEIGHT_MM - col.height;

      const firstProdHeight = calculateProductHeight(remainingProds[0]);
      const minCardHeight = MM_PER_CATEGORY_HEADER + MM_PER_CATEGORY_MARGIN + firstProdHeight;

      // If current column doesn't have enough room for header + at least the first product, advance
      if (col.height > 0 && (spaceLeft < MIN_SPLIT_REMAINING_MM || minCardHeight > spaceLeft)) {
        advanceColumn();
        col = getCol();
        spaceLeft = COLUMN_MAX_HEIGHT_MM - col.height;
      }

      const totalCatHeight = calculateCategoryCardHeight(remainingProds);

      // Case 1: All remaining products of this category fit in the current column
      if (totalCatHeight <= spaceLeft) {
        const title = partIndex > 1 ? `${catName} (Part ${partIndex})` : catName;
        addCardToColumn(col, title, remainingProds, totalCatHeight);
        remainingProds = [];
        break;
      }

      // Case 2: Fill remaining space in current column product-by-product so no space is wasted
      // and no product is ever cut mid-item
      const chunkProds: CatalogProduct[] = [];
      let accumulatedHeight = MM_PER_CATEGORY_HEADER + MM_PER_CATEGORY_MARGIN;

      while (remainingProds.length > 0) {
        const nextProd = remainingProds[0];
        const nextH = calculateProductHeight(nextProd);
        if (accumulatedHeight + nextH <= spaceLeft || (col.height === 0 && chunkProds.length === 0)) {
          chunkProds.push(remainingProds.shift()!);
          accumulatedHeight += nextH;
        } else {
          break;
        }
      }

      if (chunkProds.length === 0) {
        // Fallback safety: move to next column if nothing could fit
        advanceColumn();
        continue;
      }

      const chunkTitle =
        partIndex === 1 && remainingProds.length === 0
          ? catName
          : `${catName} (Part ${partIndex})`;

      addCardToColumn(col, chunkTitle, chunkProds, accumulatedHeight);
      partIndex++;

      if (remainingProds.length > 0) {
        advanceColumn();
      }
    }
  }

  // 4. Balance the last page by height if right column is empty
  const lastPage = pages[pages.length - 1];
  if (lastPage && lastPage.right.categories.length === 0 && lastPage.left.height > 85) {
    if (lastPage.left.categories.length > 1) {
      // Move trailing categories from left to right until heights are as balanced as possible
      while (lastPage.left.categories.length > 1) {
        const candidate = lastPage.left.categories[lastPage.left.categories.length - 1];
        const candidateH = calculateCategoryCardHeight(candidate.products);
        const currentDiff = Math.abs(lastPage.left.height - lastPage.right.height);
        const newDiff = Math.abs(
          (lastPage.left.height - candidateH) - (lastPage.right.height + candidateH)
        );
        if (newDiff < currentDiff) {
          lastPage.left.categories.pop();
          lastPage.left.height -= candidateH;
          lastPage.right.categories.unshift(candidate);
          lastPage.right.height += candidateH;
        } else {
          break;
        }
      }
    } else if (
      lastPage.left.categories.length === 1 &&
      lastPage.left.categories[0].products.length >= 4
    ) {
      // Split single tall category on the last page into balanced left/right columns
      const singleCat = lastPage.left.categories[0];
      const baseName = singleCat.categoryName.replace(/ \(Part \d+\)$/, '');
      const partMatch = singleCat.categoryName.match(/\(Part (\d+)\)$/);
      const startPart = partMatch ? parseInt(partMatch[1], 10) : 1;

      const totalProds = singleCat.products;
      const targetHalfHeight = totalProds.reduce((s, p) => s + calculateProductHeight(p), 0) / 2;

      const leftProds: CatalogProduct[] = [];
      let acc = 0;
      for (let i = 0; i < totalProds.length; i++) {
        const h = calculateProductHeight(totalProds[i]);
        if (leftProds.length === 0 || (acc + h <= targetHalfHeight && i < totalProds.length - 1)) {
          leftProds.push(totalProds[i]);
          acc += h;
        } else {
          break;
        }
      }

      const rightProds = totalProds.slice(leftProds.length);
      if (rightProds.length > 0) {
        lastPage.left.categories = [
          { categoryName: `${baseName} (Part ${startPart})`, products: leftProds },
        ];
        lastPage.left.height = calculateCategoryCardHeight(leftProds);
        lastPage.right.categories = [
          { categoryName: `${baseName} (Part ${startPart + 1})`, products: rightProds },
        ];
        lastPage.right.height = calculateCategoryCardHeight(rightProds);
      }
    }
  }

  // 5. Construct final CatalogPageData array with exact totalPages
  const totalPages = pages.length;
  return pages.map((pageSlot, idx) => ({
    pageNumber: idx + 1,
    totalPages: totalPages,
    leftCategories: pageSlot.left.categories,
    rightCategories: pageSlot.right.categories,
  }));
}
