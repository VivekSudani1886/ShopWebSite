'use client';

import { useCallback, useState } from 'react';
import { ImageOff, Loader2 } from 'lucide-react';
import { getOptimizedImageUrl } from '@/lib/variantDisplay';

interface LoadingProductImageProps {
  src?: string | null;
  alt: string;
  optimizeCloudinary?: boolean;
  emptyLabel?: string;
  imgClassName?: string;
  spinnerSizeClassName?: string;
  lazy?: boolean;
}

interface LoadingProductImageInnerProps {
  resolvedSrc: string;
  alt: string;
  emptyLabel?: string;
  imgClassName: string;
  spinnerSizeClassName: string;
  lazy: boolean;
}

function EmptyImagePlaceholder({ emptyLabel }: { emptyLabel?: string }) {
  return (
    <div className="flex flex-col items-center justify-center font-medium text-slate-400 text-xs gap-1.5 py-6">
      <ImageOff className="h-6 w-6 text-slate-300" />
      {emptyLabel && <span>{emptyLabel}</span>}
    </div>
  );
}

function LoadingProductImageInner({
  resolvedSrc,
  alt,
  emptyLabel,
  imgClassName,
  spinnerSizeClassName,
  lazy,
}: LoadingProductImageInnerProps) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>('loading');

  // Resolve cached images cleanly after mount/ref attach without synchronous setState inside useEffect
  const imgCallbackRef = useCallback((node: HTMLImageElement | null) => {
    if (node && node.complete && node.naturalWidth > 0) {
      queueMicrotask(() => setStatus('loaded'));
    }
  }, []);

  if (status === 'error') {
    return <EmptyImagePlaceholder emptyLabel={emptyLabel} />;
  }

  return (
    <>
      {status === 'loading' && (
        <div
          className="absolute inset-0 z-10 flex items-center justify-center bg-slate-50/90 pointer-events-none select-none"
          aria-hidden="true"
        >
          <div className="h-10 w-10 rounded-full bg-white/95 border border-slate-200/80 shadow-xs flex items-center justify-center">
            <Loader2 className={`${spinnerSizeClassName} text-blue-600 animate-spin`} />
          </div>
        </div>
      )}

      <img
        ref={imgCallbackRef}
        src={resolvedSrc}
        alt={alt}
        loading={lazy ? 'lazy' : undefined}
        decoding="async"
        onLoad={() => setStatus('loaded')}
        onError={() => setStatus('error')}
        className={`${imgClassName} transition-all duration-200 ${
          status === 'loaded' ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
        }`}
      />
    </>
  );
}

/**
 * Shared product image renderer showing an animated loading spinner until the image resolves
 * cleanly from network or cache, with graceful ImageOff fallback when missing or broken.
 */
export default function LoadingProductImage({
  src,
  alt,
  optimizeCloudinary = false,
  emptyLabel,
  imgClassName = 'h-full w-full object-contain',
  spinnerSizeClassName = 'h-5 w-5',
  lazy = true,
}: LoadingProductImageProps) {
  const cleanSrc = src?.trim() || '';
  const resolvedSrc = optimizeCloudinary ? getOptimizedImageUrl(cleanSrc) : cleanSrc;

  if (!resolvedSrc) {
    return <EmptyImagePlaceholder emptyLabel={emptyLabel} />;
  }

  return (
    <LoadingProductImageInner
      key={resolvedSrc}
      resolvedSrc={resolvedSrc}
      alt={alt}
      emptyLabel={emptyLabel}
      imgClassName={imgClassName}
      spinnerSizeClassName={spinnerSizeClassName}
      lazy={lazy}
    />
  );
}

