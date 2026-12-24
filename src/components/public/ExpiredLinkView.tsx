'use client';

import Link from 'next/link';
import { ArrowLeft, Link2Off, KeyRound, Globe } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';
import { useShopSettings } from '@/components/ShopSettingsProvider';
import { getLocalizedShopField } from '@/lib/shopSettings';

export default function ExpiredLinkView() {
  const { lang, toggleLanguage } = useLanguage();
  const shop = useShopSettings();
  const isGu = lang === 'gu';
  const shopName = getLocalizedShopField(shop, lang);

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-10">
      <div className="sticky top-0 z-30 bg-white border-b border-slate-200 shadow-2xs">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Link
              href="/"
              className="p-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 shrink-0"
              title={isGu ? 'કેટલોગ પર પાછા જાઓ' : 'Back to Catalog'}
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                {shopName}
              </h1>
              <p className="text-[11px] text-slate-500 truncate">
                {isGu ? 'ગ્રાહક બિલ પોર્ટલ' : 'Customer Bill Portal'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={toggleLanguage}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer shrink-0"
          >
            <Globe className="w-3.5 h-3.5 text-slate-500" />
            <span>{isGu ? 'EN' : 'ગુજ'}</span>
          </button>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-3 sm:px-6 pt-6 space-y-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
              <Link2Off className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                {isGu ? 'આ લિંક એક્સપાયર થઈ ગઈ છે' : 'This Link Has Expired'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {isGu
                  ? 'આ ગ્રાહક બિલ લિંક હવે માન્ય નથી અથવા માલિક દ્વારા નવી લિંક બનાવવામાં આવી છે. કૃપા કરીને નવી લિંક મેળવો અથવા તમારા મોબાઇલ નંબર અને 4-અંકના કોડથી લૉગિન કરો.'
                  : 'This customer bill link is no longer valid or was replaced with a new link by the owner. Please request a new link or sign in using your mobile number and 4-digit secret code.'}
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isGu ? 'કેટલોગ પર પાછા જાઓ' : 'Back to Catalog'}</span>
            </Link>

            <Link
              href="/my-bills"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-2xs"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{isGu ? 'મોબાઇલ અને કોડથી ખોલો' : 'Open with Mobile & Code'}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
