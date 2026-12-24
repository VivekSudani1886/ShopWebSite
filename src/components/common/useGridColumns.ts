'use client';

import { useCallback, useEffect, useState } from 'react';

/**
 * Measures the active CSS Grid column count via ResizeObserver so card rows
 * adapt dynamically to breakpoints (mobile 2-col, tablet/desktop 2/3/4-col) without SSR hydration mismatch.
 */
export function useGridColumns(defaultCols = 2) {
  const [gridElement, setGridElement] = useState<HTMLDivElement | null>(null);
  const [cols, setCols] = useState(defaultCols);

  const gridRef = useCallback((node: HTMLDivElement | null) => {
    setGridElement(node);
  }, []);

  useEffect(() => {
    if (!gridElement) return;

    const measure = () => {
      const template = window.getComputedStyle(gridElement).gridTemplateColumns;
      if (!template || template === 'none') return;
      const count = template.trim().split(/\s+/).length;
      if (count > 0) {
        setCols((prev) => (prev === count ? prev : count));
      }
    };

    measure();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(gridElement);
    return () => observer.disconnect();
  }, [gridElement]);

  return { gridRef, cols };
}

