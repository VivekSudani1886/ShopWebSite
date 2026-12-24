'use client';

import { useMemo, useState } from 'react';
import type { Product } from '@prisma/client';
import { useLanguage } from '@/components/LanguageProvider';
import ProductCard from '@/components/public/ProductCard';
import { useGridColumns } from '@/components/common/useGridColumns';
import { computeRowCardLayout } from '@/lib/variantDisplay';

interface OwnerProductGridProps {
  products: (Product & { nameGu?: string | null })[];
  categoryGuMap?: Record<string, string>;
}

/**
 * Owner dashboard product grid with neighbor-aware variant expansion
 * so cards in every row keep uniform length and clean visual density.
 */
export default function OwnerProductGrid({
  products,
  categoryGuMap,
}: OwnerProductGridProps) {
  const { lang } = useLanguage();
  const { gridRef, cols } = useGridColumns(2);
  const [expandedRows, setExpandedRows] = useState<Record<string, boolean>>({});

  const rowLayoutMap = useMemo(
    () => computeRowCardLayout(products, cols, true, lang),
    [products, cols, lang]
  );

  return (
    <div
      ref={gridRef}
      className="grid gap-2.5 sm:gap-4 grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4 2xl:grid-cols-5"
    >
      {products.map((product, idx) => {
        const layout = rowLayoutMap[product.id];
        const safeCols = Math.max(1, cols);
        const rowKey = `${safeCols}:${Math.floor(idx / safeCols)}`;
        return (
          <ProductCard
            key={product.id}
            product={product}
            isAdmin={true}
            compact={true}
            categoryGuMap={categoryGuMap}
            maxVisibleVariants={layout?.maxVisibleVariants}
            reserveTwoLineTitle={layout?.reserveTwoLineTitle}
            isRowExpanded={Boolean(expandedRows[rowKey])}
            onToggleRowVariants={() =>
              setExpandedRows((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }))
            }
          />
        );
      })}
    </div>
  );
}

