'use client';

import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { Language, translations, TranslationKey } from '@/lib/translations';
import { toEnglishDigits } from '@/lib/utils';

interface LanguageContextType {
  lang: Language;
  toggleLanguage: () => void;
  setLanguage: (lang: Language) => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

function getCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const cookies = document.cookie.split(';');
  for (const cookie of cookies) {
    const [key, val] = cookie.trim().split('=');
    if (key === name) return decodeURIComponent(val);
  }
  return null;
}

function setCookie(name: string, value: string, days: number = 365) {
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)};expires=${expires};path=/;SameSite=Lax`;
}



export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>('en');
  const [showPicker, setShowPicker] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Keep <html> lang attribute & Gujarati typography class in sync
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = lang;
    document.documentElement.classList.toggle('lang-gu', lang === 'gu');
  }, [lang]);

  // Load saved language from cookie on mount — runs once
  useEffect(() => {
    const saved = getCookie('shop-lang');
    if (saved === 'en' || saved === 'gu') {
      setLangState(saved);
      setShowPicker(false);
    } else {
      // First-time visitor — show the picker only once
      setShowPicker(true);
    }
    setLoaded(true);
  }, []);

  const setLanguage = useCallback((newLang: Language) => {
    setLangState(newLang);
    setCookie('shop-lang', newLang);
    setShowPicker(false);
  }, []);

  const toggleLanguage = useCallback(() => {
    setLangState(prev => {
      const newLang = prev === 'en' ? 'gu' : 'en';
      setCookie('shop-lang', newLang);
      return newLang;
    });
  }, []);

  const t = useCallback((key: TranslationKey): string => {
    // Look up UI strings
    const ui = (translations[lang] as any)[key as keyof typeof translations.en];
    if (ui) return toEnglishDigits(ui);
    // Fallback to English UI string or key itself
    const fallback = (translations.en as any)[key] || key;
    return toEnglishDigits(fallback);
  }, [lang]);

  return (
    <LanguageContext.Provider value={{ lang, toggleLanguage, setLanguage, t }}>
      {/* Language Picker Modal — shows ONLY on very first visit (no cookie) */}
      {loaded && showPicker && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div
            className="relative mx-4 w-full max-w-md rounded-2xl bg-white p-8 shadow-2xl"
            style={{ animation: 'langModalIn 0.35s cubic-bezier(0.16,1,0.3,1)' }}
          >
            {/* Top accent bar */}
            <div className="absolute top-0 left-0 right-0 h-1.5 rounded-t-2xl bg-gradient-to-r from-blue-600 via-orange-400 to-green-600" />

            <div className="text-center mb-8 mt-2">
              <p className="text-3xl mb-3">🌐</p>
              <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                Choose Your Language
              </h2>
              <p className="text-base text-slate-500 mt-1.5 font-medium">
                તમારી ભાષા પસંદ કરો
              </p>
            </div>

            <div className="flex flex-col gap-4">
              <button
                onClick={() => setLanguage('en')}
                className="group flex items-center gap-4 w-full rounded-xl border-2 border-slate-200 bg-white px-6 py-4 text-left transition-all hover:border-blue-500 hover:bg-blue-50 hover:shadow-md active:scale-[0.98]"
              >
                <span className="text-3xl">🇬🇧</span>
                <div>
                  <p className="text-lg font-bold text-slate-900 group-hover:text-blue-700 transition-colors">English</p>
                  <p className="text-sm text-slate-500 font-medium">Continue in English</p>
                </div>
              </button>

              <button
                onClick={() => setLanguage('gu')}
                className="group flex items-center gap-4 w-full rounded-xl border-2 border-slate-200 bg-white px-6 py-4 text-left transition-all hover:border-orange-500 hover:bg-orange-50 hover:shadow-md active:scale-[0.98]"
              >
                <span className="text-3xl">🇮🇳</span>
                <div>
                  <p className="text-lg font-bold text-slate-900 group-hover:text-orange-700 transition-colors">ગુજરાતી</p>
                  <p className="text-sm text-slate-500 font-medium">ગુજરાતીમાં ચાલુ રાખો</p>
                </div>
              </button>
            </div>
          </div>

          <style>{`
            @keyframes langModalIn {
              0% { opacity: 0; transform: scale(0.9) translateY(20px); }
              100% { opacity: 1; transform: scale(1) translateY(0); }
            }
          `}</style>
        </div>
      )}
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
