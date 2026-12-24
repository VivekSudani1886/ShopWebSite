'use client';

import { useEffect, useRef, useState } from 'react';

interface ResponsiveBrandTitleProps {
  fullText: string;
  shortText: string;
  className?: string;
}

export default function ResponsiveBrandTitle({
  fullText,
  shortText,
  className = '',
}: ResponsiveBrandTitleProps) {
  const containerRef = useRef<HTMLSpanElement>(null);
  const measureRef = useRef<HTMLSpanElement>(null);
  const [useShort, setUseShort] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    const measure = measureRef.current;
    if (!container || !measure) return;

    const updateFit = () => {
      const availableWidth = container.clientWidth;
      const neededWidth = measure.getBoundingClientRect().width;
      if (availableWidth > 0 && neededWidth > 0) {
        const shouldShorten = neededWidth > availableWidth - 2;
        setUseShort((prev) => (prev === shouldShorten ? prev : shouldShorten));
      }
    };

    const rafId = window.requestAnimationFrame(updateFit);
    const observer = new ResizeObserver(() => updateFit());
    observer.observe(container);
    observer.observe(measure);

    if (document.fonts?.ready) {
      void document.fonts.ready.then(updateFit);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [fullText]);

  return (
    <span
      ref={containerRef}
      className={`relative block min-w-0 whitespace-nowrap overflow-hidden ${className}`}
    >
      <span
        ref={measureRef}
        aria-hidden="true"
        className="pointer-events-none invisible absolute left-0 top-0 whitespace-nowrap"
      >
        {fullText}
      </span>
      <span>{useShort ? shortText : fullText}</span>
    </span>
  );
}

