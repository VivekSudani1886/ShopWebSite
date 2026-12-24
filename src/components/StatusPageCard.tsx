'use client';

import { useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import {
  TriangleAlert,
  FileQuestion,
  ShieldAlert,
  RefreshCw,
  Home,
  ArrowLeft,
  PhoneCall,
  Globe,
  ChevronDown,
  ChevronUp,
  LayoutDashboard,
  ShoppingBag,
  LogIn,
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { formatTelHref, getLocalizedShopField } from '@/lib/shopSettings';

export type StatusPageVariant = 'error' | 'not-found' | 'unauthorized';

interface StatusPageCardProps {
  variant: StatusPageVariant;
  error?: Error & { digest?: string };
  reset?: () => void;
  embedded?: boolean;
  isOwnerContext?: boolean;
}

export default function StatusPageCard({
  variant,
  error,
  reset,
  embedded = false,
  isOwnerContext = false,
}: StatusPageCardProps) {
  const { lang, toggleLanguage } = useLanguage();
  const shop = useShopSettings();
  const router = useRouter();
  const [showDetails, setShowDetails] = useState(false);

  const isGu = lang === 'gu';
  const shopName = getLocalizedShopField(shop, lang);
  const shopLogo = shop.logoUrl || '/logo.svg';
  const displayPhone = shop.phone?.trim() || '+91 98765 43210';
  const phoneHref = formatTelHref(displayPhone);

  const config = {
    error: {
      badge: isGu ? 'ભૂલ આવી છે' : 'Application Error',
      badgeClass: 'bg-red-50 text-red-700 border-red-200',
      iconBg: 'bg-red-50 border-red-100 text-red-600',
      Icon: TriangleAlert,
      title: isGu ? 'કંઈક ખોટું થયું છે' : 'Something went wrong',
      description: isGu
        ? 'પેજ લોડ કરતી વખતે ટેકનિકલ સમસ્યા આવી છે. કૃપા કરીને ફરી પ્રયાસ કરો અથવા હોમ પેજ પર પાછા જાઓ.'
        : 'We ran into a temporary issue loading this page. Please try again or return to the home screen.',
    },
    'not-found': {
      badge: '404 • Not Found',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      iconBg: 'bg-blue-50 border-blue-100 text-blue-600',
      Icon: FileQuestion,
      title: isGu ? 'આ પેજ મળ્યું નથી' : 'Page Not Found',
      description: isGu
        ? 'તમે શોધી રહ્યા છો તે પેજ ઉપલબ્ધ નથી અથવા ખસેડવામાં આવ્યું છે. નીચેના વિકલ્પોમાંથી આગળ વધો.'
        : "The page you are looking for doesn't exist or may have been moved. Use the options below to continue.",
    },
    unauthorized: {
      badge: '401 • Restricted',
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      iconBg: 'bg-red-50 border-red-100 text-red-600',
      Icon: ShieldAlert,
      title: isGu ? 'પ્રવેશ મંજૂરી નથી' : 'Access Restricted',
      description: isGu
        ? 'આ વિભાગ જોવા માટે માલિકના ખાતાથી લૉગિન કરવું જરૂરી છે.'
        : 'You do not have permission to view this page. Please sign in with an authorized owner account.',
    },
  }[variant];

  const { Icon } = config;

  const handleRetry = () => {
    if (reset) {
      reset();
    }
    router.refresh();
  };

  return (
    <div
      className={
        embedded
          ? 'min-h-[62dvh] w-full flex items-center justify-center py-4 sm:py-8 px-1 pb-24 lg:pb-8 font-sans'
          : 'min-h-[100dvh] w-full flex flex-col bg-gradient-to-b from-slate-50 via-white to-slate-50 font-sans'
      }
    >
      {/* Compact Brand Header for Standalone Mobile & Desktop Error/404 Screens */}
      {!embedded && (
        <header className="h-12 sm:h-14 border-b border-slate-200/80 bg-white/95 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between sticky top-0 z-30">
          <Link href="/" className="flex items-center gap-2 min-w-0">
            <Image
              src={shopLogo}
              alt={shopName}
              width={70}
              height={32}
              className="h-7 sm:h-8 w-auto max-w-[70px] sm:max-w-[85px] rounded object-contain shadow-2xs shrink-0"
            />
            <span className="text-xs sm:text-sm font-extrabold tracking-tight text-slate-900 leading-normal py-0.5 break-words">
              {shopName}
            </span>
          </Link>

          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={phoneHref}
              className="h-8 w-8 rounded-full bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 flex items-center justify-center transition-colors"
              aria-label={`Call ${shopName}`}
            >
              <PhoneCall className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={toggleLanguage}
              className="h-8 px-2.5 rounded-full border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center gap-1 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-slate-500" />
              <span>{lang === 'en' ? 'ગુજ' : 'EN'}</span>
            </button>
          </div>
        </header>
      )}

      {/* Responsive Status Card */}
      <div
        className={
          embedded
            ? 'w-full max-w-md mx-auto'
            : 'flex-1 flex items-center justify-center px-3.5 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]'
        }
      >
        <div className="w-full max-w-md rounded-2xl sm:rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-8 shadow-sm text-center space-y-4 sm:space-y-5">
          {/* Status Badge + Icon */}
          <div className="flex flex-col items-center gap-2.5">
            <div
              className={`h-14 w-14 sm:h-16 sm:w-16 rounded-2xl border flex items-center justify-center shadow-2xs ${config.iconBg}`}
            >
              <Icon className="h-7 w-7 sm:h-8 sm:w-8" />
            </div>

            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wide border ${config.badgeClass}`}
            >
              {config.badge}
            </span>
          </div>

          {/* Heading & Description */}
          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-950 leading-snug">
              {config.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium">
              {config.description}
            </p>
          </div>

          {/* Collapsible Technical Error Details (never overflows horizontally on mobile) */}
          {variant === 'error' && error && (
            <div className="text-left">
              <button
                type="button"
                onClick={() => setShowDetails((prev) => !prev)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-red-200/80 bg-red-50/70 text-red-800 text-xs font-bold hover:bg-red-50 transition-colors cursor-pointer"
              >
                <span>{isGu ? 'ટેકનિકલ વિગત જુઓ' : 'Technical details'}</span>
                {showDetails ? (
                  <ChevronUp className="w-4 h-4 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 shrink-0" />
                )}
              </button>

              {showDetails && (
                <div className="mt-2 rounded-xl border border-red-200 bg-red-50 p-3 font-mono text-[11px] text-red-900 break-all overflow-y-auto overflow-x-hidden max-h-36">
                  <p className="font-bold mb-1">{error.name || 'Error'}</p>
                  <p className="leading-relaxed">
                    {error.message || 'An unknown error occurred.'}
                  </p>
                  {error.digest && (
                    <p className="mt-1.5 text-[10px] text-red-700">Digest: {error.digest}</p>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Responsive Action Buttons */}
          <div className="flex flex-col gap-2.5 pt-1">
            {variant === 'error' && (
              <button
                type="button"
                onClick={handleRetry}
                className="w-full py-2.5 sm:py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-98 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer"
              >
                <RefreshCw className="w-4 h-4 shrink-0" />
                <span>{isGu ? 'ફરી પ્રયાસ કરો' : 'Try Again'}</span>
              </button>
            )}

            {variant === 'not-found' && !isOwnerContext && (
              <Link
                href="/products"
                className="w-full py-2.5 sm:py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-98 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition-all"
              >
                <ShoppingBag className="w-4 h-4 shrink-0" />
                <span>{isGu ? 'પ્રોડક્ટ કેટલોગ જુઓ' : 'Browse Products Catalog'}</span>
              </Link>
            )}

            {variant === 'unauthorized' && (
              <Link
                href="/login"
                className="w-full py-2.5 sm:py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-98 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition-all"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>{isGu ? 'માલિક લૉગિન પર જાઓ' : 'Go to Owner Login'}</span>
              </Link>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => router.back()}
                className="py-2.5 px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 active:scale-98 text-slate-700 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>{isGu ? 'પાછા જાઓ' : 'Go Back'}</span>
              </button>

              {isOwnerContext ? (
                <Link
                  href="/owner"
                  className="py-2.5 px-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 active:scale-98 text-slate-800 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all"
                >
                  <LayoutDashboard className="w-4 h-4 shrink-0" />
                  <span>{isGu ? 'ડેશબોર્ડ' : 'Dashboard'}</span>
                </Link>
              ) : (
                <Link
                  href="/"
                  className="py-2.5 px-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 active:scale-98 text-slate-800 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all"
                >
                  <Home className="w-4 h-4 shrink-0" />
                  <span>{isGu ? 'હોમ પેજ' : 'Home'}</span>
                </Link>
              )}
            </div>
          </div>

          {/* Direct Support Strip for Mobile Customers */}
          <div className="pt-2 border-t border-slate-100 text-[11px] sm:text-xs text-slate-500 flex items-center justify-center gap-1.5 flex-wrap">
            <span>{isGu ? 'મદદ જોઈએ છે?' : 'Need quick help?'}</span>
            <a
              href={phoneHref}
              className="font-extrabold text-blue-700 hover:underline inline-flex items-center gap-1"
            >
              <PhoneCall className="w-3 h-3" />
              <span>{displayPhone}</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
