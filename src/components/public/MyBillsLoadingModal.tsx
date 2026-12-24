'use client';

import { Loader2 } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';

export default function MyBillsLoadingModal() {
  const { lang } = useLanguage();
  const isGu = lang === 'gu';

  return (
    <div className="min-h-screen bg-slate-900/20 backdrop-blur-[2px] flex items-center justify-center px-4 font-sans">
      <div className="w-full max-w-xs rounded-2xl border border-slate-200 bg-white p-6 shadow-xl flex flex-col items-center text-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-violet-50 border border-violet-200 flex items-center justify-center text-violet-600">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
        <div className="space-y-1">
          <p className="text-sm font-extrabold text-slate-900">
            {isGu ? 'ગ્રાહક બિલ ખુલી રહ્યું છે...' : 'Opening Customer Bills...'}
          </p>
          <p className="text-xs text-slate-500">
            {isGu ? 'તમારા બિલ અને ખાતાની વિગત લોડ થઈ રહી છે...' : 'Loading your bills and account history...'}
          </p>
        </div>
      </div>
    </div>
  );
}
