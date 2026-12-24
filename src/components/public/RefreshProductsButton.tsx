'use client';

import { useState, useTransition, useEffect, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import { RotateCw, Check, AlertCircle } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { refreshEntireSite } from '@/app/actions';

interface RefreshProductsButtonProps {
  iconOnly?: boolean;
}

export default function RefreshProductsButton({ iconOnly }: RefreshProductsButtonProps) {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useLanguage();
  const [isPending, startTransition] = useTransition();
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const lockIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Automatically detect owner panel or use iconOnly prop
  const isOwnerPanel = iconOnly ?? (pathname ? pathname.startsWith('/owner') : false);

  // Clean up interval on unmount
  useEffect(() => {
    return () => {
      if (lockIntervalRef.current) {
        clearInterval(lockIntervalRef.current);
      }
    };
  }, []);

  // Check and restore scroll position if saved across page reloads/refreshes
  useEffect(() => {
    try {
      const savedScroll = sessionStorage.getItem('ksa_refresh_scroll_y');
      if (savedScroll !== null) {
        const y = Number(savedScroll);
        if (!isNaN(y) && y > 0) {
          window.scrollTo({ top: y, behavior: 'instant' });
          const mainContainer = document.querySelector('main.overflow-y-auto') as HTMLElement | null;
          const savedMainScroll = sessionStorage.getItem('ksa_refresh_main_scroll');
          if (mainContainer && savedMainScroll) {
            mainContainer.scrollTop = Number(savedMainScroll);
          }
          const timer = setTimeout(() => {
            window.scrollTo({ top: y, behavior: 'instant' });
            sessionStorage.removeItem('ksa_refresh_scroll_y');
            sessionStorage.removeItem('ksa_refresh_main_scroll');
          }, 300);
          return () => clearTimeout(timer);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleRefresh = () => {
    if (isPending) return;

    // 1. Record current exact scroll position (window and any scroll container)
    const currentScrollY = window.pageYOffset || document.documentElement.scrollTop || window.scrollY || 0;
    const mainContainer = document.querySelector('main.overflow-y-auto') as HTMLElement | null;
    const mainScrollTop = mainContainer ? mainContainer.scrollTop : 0;

    // 2. Persist in sessionStorage in case browser triggers navigation reload
    try {
      sessionStorage.setItem('ksa_refresh_scroll_y', String(currentScrollY));
      if (mainContainer) {
        sessionStorage.setItem('ksa_refresh_main_scroll', String(mainScrollTop));
      }
      if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
        window.history.scrollRestoration = 'manual';
      }
    } catch {
      // ignore storage errors
    }

    // 3. Pin scroll position continuously every 20ms across React server reconciliation
    if (lockIntervalRef.current) {
      clearInterval(lockIntervalRef.current);
    }

    const enforceScroll = () => {
      window.scrollTo({ top: currentScrollY, behavior: 'instant' });
      if (mainContainer && mainScrollTop > 0) {
        mainContainer.scrollTop = mainScrollTop;
      }
    };

    enforceScroll();
    lockIntervalRef.current = setInterval(enforceScroll, 20);

    setStatus('idle');

    startTransition(async () => {
      try {
        await refreshEntireSite();
        router.refresh();

        setStatus('success');

        // Keep enforcing scroll for 1.5 seconds so DOM replacement cannot reset scroll to 0
        setTimeout(() => {
          if (lockIntervalRef.current) {
            clearInterval(lockIntervalRef.current);
            lockIntervalRef.current = null;
          }
          enforceScroll();
          try {
            sessionStorage.removeItem('ksa_refresh_scroll_y');
            sessionStorage.removeItem('ksa_refresh_main_scroll');
          } catch {
            // ignore
          }
        }, 1500);

        setTimeout(() => {
          setStatus('idle');
        }, 2500);
      } catch (err) {
        console.error('Failed to refresh site:', err);
        if (lockIntervalRef.current) {
          clearInterval(lockIntervalRef.current);
          lockIntervalRef.current = null;
        }
        setStatus('error');
        setTimeout(() => {
          setStatus('idle');
        }, 3000);
      }
    });
  };

  // Render only logo/icon (circular button, NO text tag) across all screens
  return (
    <button
      type="button"
      onClick={handleRefresh}
      disabled={isPending}
      className={`group shrink-0 flex items-center justify-center h-10 w-10 sm:h-10.5 sm:w-10.5 box-border rounded-full shadow-lg transition-all active:scale-90 cursor-pointer border backdrop-blur-xs ${
        status === 'success'
          ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-500 ring-4 ring-emerald-500/20'
          : status === 'error'
          ? 'bg-red-600 hover:bg-red-700 text-white border-red-500 ring-4 ring-red-500/20'
          : 'bg-white/95 hover:bg-white text-slate-800 border-slate-200/90 hover:border-slate-300 ring-4 ring-slate-900/5 hover:text-blue-600'
      } ${isPending ? 'opacity-90 cursor-not-allowed' : ''}`}
      title={t('refreshProducts')}
      aria-label={t('refreshProducts')}
    >
      {isPending ? (
        <RotateCw className="h-4.5 w-4.5 sm:h-5 sm:w-5 animate-spin text-blue-600" />
      ) : status === 'success' ? (
        <Check className="h-4.5 w-4.5 sm:h-5 sm:w-5 text-white animate-in zoom-in-50 duration-200" />
      ) : status === 'error' ? (
        <AlertCircle className="h-4.5 w-4.5 sm:h-5 sm:w-5 text-white animate-in zoom-in-50 duration-200" />
      ) : (
        <RotateCw className="h-4.5 w-4.5 sm:h-5 sm:w-5 text-blue-600 group-hover:rotate-180 transition-transform duration-500" />
      )}
    </button>
  );
}

