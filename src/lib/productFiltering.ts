export interface FilterAndSortOptions {
  search?: string;
  category?: string;
  categoryOrderMap?: Map<string, number>;
  filterGroupMap?: Record<string, string>;
  status?: 'ALL' | 'ACTIVE' | 'INACTIVE';
  minPrice?: number | null;
  maxPrice?: number | null;
  mrp?: number | string | null;
  minMrp?: number | null;
  maxMrp?: number | null;
  missingImage?: boolean;
  missingVariants?: boolean;
  missingGujaratiName?: boolean;
  missingPrice?: boolean;
  sortBy?: 'default' | 'name-asc' | 'name-desc' | 'price-asc' | 'price-desc' | 'newest';
}

function extractNumeric(val: any): number | null {
  if (typeof val === 'number') return isNaN(val) ? null : val;
  if (!val) return null;
  const cleaned = String(val).replace(/[^0-9.]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
}

function parseVariants(variants: any, filterActiveOnly: boolean = false): any[] {
  if (!variants) return [];
  let list: any[] = [];
  if (Array.isArray(variants)) list = variants;
  else if (typeof variants === 'string') {
    try {
      const parsed = JSON.parse(variants);
      list = Array.isArray(parsed) ? parsed : [];
    } catch {
      list = [];
    }
  }
  if (filterActiveOnly) {
    return list.filter((v: any) => v && v.isActive !== false && v.isActive !== 'false');
  }
  return list;
}

export function filterAndSortProducts<T extends {
  id?: string;
  name?: string | null;
  nameGu?: string | null;
  description?: string | null;
  category?: string | null;
  imageUrl?: string | null;
  price?: number | null;
  variants?: any;
  isActive?: boolean;
  createdAt?: string | Date;
}>(products: T[], options: FilterAndSortOptions): T[] {
  const {
    search = '',
    category = '',
    categoryOrderMap,
    filterGroupMap,
    status = 'ALL',
    minPrice,
    maxPrice,
    mrp,
    minMrp,
    maxMrp,
    missingImage = false,
    missingVariants = false,
    missingGujaratiName = false,
    missingPrice = false,
    sortBy = 'default',
  } = options;

  const filtered = products.filter((p) => {
    const hasSearch = Boolean(search && search.trim());

    // 1. Active / Inactive Status Filter (Owner only filter)
    const isOwnerFilter = status && status !== 'ALL';
    const filterActiveVarsOnly = !isOwnerFilter;

    if (isOwnerFilter) {
      const isAct = p.isActive !== false;
      if (status === 'ACTIVE' && !isAct) return false;
      if (status === 'INACTIVE' && isAct) return false;
    }

    // 1.5 Owner Data-Quality Filters (No Image, No Variants, No Gujarati Name, No Price)
    if (missingImage && p.imageUrl && String(p.imageUrl).trim() !== '') return false;
    if (missingVariants && parseVariants(p.variants, false).length > 0) return false;
    if (missingGujaratiName && p.nameGu && String(p.nameGu).trim() !== '') return false;
    if (missingPrice) {
      const vars = parseVariants(p.variants, false);
      if (vars.length > 0) {
        const hasMissingVarPrice = vars.some((v) => {
          const rawP = v?.price !== undefined && v?.price !== null ? String(v.price).trim() : '';
          return Boolean(v?.priceNotAvailable) || rawP === '' || rawP.toUpperCase() === 'N/A';
        });
        if (!hasMissingVarPrice) return false;
      } else if (p.price !== null && p.price !== undefined) {
        return false;
      }
    }

    // 2. Category filter: Applied when selected (matches exact category OR its Parent Filter Group).
    if (!hasSearch && category) {
      const prodCat = p.category || '';
      const prodGroup = filterGroupMap?.[prodCat];
      if (prodCat !== category && prodGroup !== category) return false;
    }

    // 3. Wholesale Price Range Filter
    const hasPriceFilter = (minPrice != null && minPrice > 0) || (maxPrice != null && maxPrice > 0);
    if (hasPriceFilter) {
      const vars = parseVariants(p.variants, filterActiveVarsOnly);
      const prices: number[] = [];
      if (typeof p.price === 'number' && !isNaN(p.price)) {
        prices.push(p.price);
      }
      vars.forEach((v) => {
        const vp = extractNumeric(v.price);
        if (vp != null) prices.push(vp);
      });

      if (prices.length === 0) return false;

      const hasMatchingPrice = prices.some((pr) => {
        if (minPrice != null && minPrice > 0 && pr < minPrice) return false;
        if (maxPrice != null && maxPrice > 0 && pr > maxPrice) return false;
        return true;
      });

      if (!hasMatchingPrice) return false;
    }

    // 4. MRP Filter (Specific MRP e.g. ₹5, ₹10, or minMrp - maxMrp range)
    const hasMrpFilter = (mrp != null && mrp !== '') || (minMrp != null && minMrp > 0) || (maxMrp != null && maxMrp > 0);
    if (hasMrpFilter) {
      const vars = parseVariants(p.variants, filterActiveVarsOnly);
      const mrpList: number[] = [];
      const prodMrp = extractNumeric((p as any).mrp);
      if (prodMrp != null) mrpList.push(prodMrp);

      vars.forEach((v) => {
        const rawMrp = v.perPieceMrp ?? v.mrp;
        const num = extractNumeric(rawMrp);
        if (num != null) mrpList.push(num);
      });

      if (mrpList.length === 0) return false;

      if (mrp != null && mrp !== '') {
        const targetMrp = typeof mrp === 'number' ? mrp : extractNumeric(mrp);
        if (targetMrp != null && !mrpList.includes(targetMrp)) {
          return false;
        }
      }

      const hasRange = (minMrp != null && minMrp > 0) || (maxMrp != null && maxMrp > 0);
      if (hasRange) {
        const hasMatchingMrp = mrpList.some((m) => {
          if (minMrp != null && minMrp > 0 && m < minMrp) return false;
          if (maxMrp != null && maxMrp > 0 && m > maxMrp) return false;
          return true;
        });
        if (!hasMatchingMrp) return false;
      }
    }

    // 5. Search query filter (matches Product Name, Gujarati Name, Wholesale Rate/Price, Description, Variant Name & Variant Wholesale Rate)
    if (hasSearch) {
      const q = search.trim().toLowerCase();
      const cleanNumericQ = q.replace(/[₹\s,]/g, '');
      const numQ = cleanNumericQ ? parseFloat(cleanNumericQ) : null;
      const isPureNumber = numQ !== null && !isNaN(numQ) && /^\d+(\.\d+)?$/.test(cleanNumericQ);

      const nameMatch = p.name?.toLowerCase().includes(q);
      const nameGuMatch = p.nameGu?.toLowerCase().includes(q);
      const descMatch = p.description?.toLowerCase().includes(q);

      // Search by Wholesale Rate / Price on Product Base Price
      let priceMatch = false;
      if (typeof p.price === 'number' && !isNaN(p.price)) {
        if (isPureNumber && (p.price === numQ || String(p.price).includes(cleanNumericQ))) {
          priceMatch = true;
        } else if (String(p.price).includes(q)) {
          priceMatch = true;
        }
      }

      let variantMatch = false;
      if (p.variants) {
        const vars = parseVariants(p.variants, filterActiveVarsOnly);
        variantMatch = vars.some((v: any) => {
          if (v?.name?.toLowerCase().includes(q)) return true;
          if (v?.nameGu?.toLowerCase().includes(q)) return true;
          // Search by Wholesale Rate / Price on Variant Price
          const vPrice = extractNumeric(v?.price);
          if (vPrice !== null) {
            if (isPureNumber && (vPrice === numQ || String(vPrice).includes(cleanNumericQ))) return true;
            if (String(vPrice).includes(q)) return true;
          }
          if (v?.pieces && String(v.pieces).toLowerCase().includes(q)) return true;
          if (v?.pcs && String(v.pcs).toLowerCase().includes(q)) return true;
          return false;
        });
      }
      return Boolean(nameMatch || nameGuMatch || descMatch || priceMatch || variantMatch);
    }

    return true;
  });

  // Helper to count parsed variants
  const getVariantCount = (p: { variants?: any }): number => {
    const vars = parseVariants(p.variants);
    return vars.length;
  };

  // Helper to get lowest wholesale price for price sorting
  const getMinPrice = (p: { price?: number | null; variants?: any }): number => {
    const prices: number[] = [];
    if (typeof p.price === 'number' && !isNaN(p.price)) prices.push(p.price);
    parseVariants(p.variants, false).forEach((v) => {
      const vp = extractNumeric(v?.price);
      if (vp != null) prices.push(vp);
    });
    return prices.length > 0 ? Math.min(...prices) : Number.MAX_SAFE_INTEGER;
  };

  if (sortBy === 'name-asc') {
    filtered.sort((a, b) =>
      (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' })
    );
    return filtered;
  }
  if (sortBy === 'name-desc') {
    filtered.sort((a, b) =>
      (b.name || '').localeCompare(a.name || '', undefined, { numeric: true, sensitivity: 'base' })
    );
    return filtered;
  }
  if (sortBy === 'price-asc') {
    filtered.sort((a, b) => getMinPrice(a) - getMinPrice(b));
    return filtered;
  }
  if (sortBy === 'price-desc') {
    filtered.sort((a, b) => {
      const pa = getMinPrice(a);
      const pb = getMinPrice(b);
      if (pa === Number.MAX_SAFE_INTEGER && pb === Number.MAX_SAFE_INTEGER) return 0;
      if (pa === Number.MAX_SAFE_INTEGER) return 1;
      if (pb === Number.MAX_SAFE_INTEGER) return -1;
      return pb - pa;
    });
    return filtered;
  }
  if (sortBy === 'newest') {
    filtered.sort((a, b) => {
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return tb - ta;
    });
    return filtered;
  }

  // Natural Wholesale Sorting:
  // 1. Category order first (defined in DB or alphabetical)
  // 2. In same category: Number of variants DESC (more variants first), then Product Name ASC
  filtered.sort((a, b) => {
    const orderA = a.category && categoryOrderMap?.has(a.category) ? categoryOrderMap.get(a.category)! : Number.MAX_SAFE_INTEGER;
    const orderB = b.category && categoryOrderMap?.has(b.category) ? categoryOrderMap.get(b.category)! : Number.MAX_SAFE_INTEGER;

    if (orderA !== orderB) return orderA - orderB;
    if ((a.category || '') !== (b.category || '')) return (a.category || '').localeCompare(b.category || '');

    // Within same category:
    // a) Number of variants DESC (products with more variants appear first)
    const countA = getVariantCount(a);
    const countB = getVariantCount(b);
    if (countA !== countB) {
      return countB - countA;
    }

    // b) Product Name ASC (alphabetical order)
    return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' });
  });

  return filtered;
}
