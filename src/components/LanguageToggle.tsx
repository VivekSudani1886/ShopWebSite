'use client';

import { Globe } from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';

export default function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { lang, toggleLanguage, t } = useLanguage();

  return (
    <button
      onClick={toggleLanguage}
      className={`flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 font-bold text-slate-700 hover:bg-slate-100 hover:border-slate-300 transition-all active:scale-95 cursor-pointer leading-[1.45] ${
        compact
          ? 'px-2 py-1.5 text-[11px] sm:px-2.5 sm:py-1.5 sm:text-xs rounded-xl'
          : 'gap-1.5 px-3 py-2 text-sm'
      }`}
      title={lang === 'en' ? 'ગુજરાતીમાં જુઓ' : 'View in English'}
    >
      <Globe className={compact ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'} />
      <span>{compact ? (lang === 'en' ? 'ગુજ' : 'EN') : t('language')}</span>
    </button>
  );
}
