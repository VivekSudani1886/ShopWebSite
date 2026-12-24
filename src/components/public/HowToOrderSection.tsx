'use client';

import { useState } from 'react';
import {
  Search,
  Plus,
  FileText,
  ChevronRight,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useLanguage } from '@/components/LanguageProvider';

function WhatsAppIcon({ className = 'w-3.5 h-3.5' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="#25D366" aria-hidden="true">
      <path d="M17.472 14.382c-.301-.15-1.782-.88-2.058-.98-.277-.1-.478-.15-.679.15-.201.3-.778.98-.954 1.18-.176.201-.352.226-.653.075-.301-.15-1.272-.469-2.423-1.496-.895-.798-1.5-1.785-1.676-2.086-.176-.301-.019-.464.132-.614.136-.135.301-.351.452-.527.15-.176.201-.301.301-.502.1-.201.05-.376-.025-.527-.075-.15-.678-1.633-.929-2.235-.245-.586-.494-.507-.678-.516l-.578-.01c-.201 0-.527.075-.803.376s-1.054 1.03-1.054 2.512 1.08 2.914 1.23 3.115c.15.201 2.125 3.245 5.15 4.552.719.31 1.28.496 1.718.635.722.23 1.379.197 1.899.12.579-.086 1.782-.728 2.033-1.431.251-.703.251-1.306.176-1.431-.075-.126-.276-.201-.577-.351zm-5.441 7.218c-1.848 0-3.66-.497-5.242-1.437l-.376-.223-3.896 1.022 1.04-3.797-.245-.39c-1.032-1.642-1.577-3.545-1.577-5.495 0-5.672 4.615-10.287 10.289-10.287 2.748 0 5.332 1.07 7.275 3.013 1.944 1.944 3.014 4.528 3.014 7.277-.002 5.673-4.618 10.29-10.292 10.29zm8.74-19.03c-2.335-2.335-5.439-3.621-8.74-3.621-6.809 0-12.35 5.541-12.35 12.35 0 2.176.568 4.3 1.647 6.17l-1.75 6.39 6.538-1.715c1.808 1 3.86 1.528 5.915 1.529h.005c6.808 0 12.35-5.542 12.35-12.352 0-3.301-1.286-6.406-3.615-8.751z" />
    </svg>
  );
}

const STEPS = [
  {
    num: 1,
    icon: Search,
    enTitle: 'Browse Products',
    guTitle: 'પ્રોડક્ટ્સ જુઓ',
    badgeClass: 'bg-blue-100 text-blue-700 border-blue-200/80',
    isWhatsApp: false,
  },
  {
    num: 2,
    icon: Plus,
    enTitle: 'Add to List',
    guTitle: 'યાદીમાં ઉમેરો',
    badgeClass: 'bg-indigo-100 text-indigo-700 border-indigo-200/80',
    isWhatsApp: false,
  },
  {
    num: 3,
    icon: FileText,
    enTitle: 'Get Estimation PDF',
    guTitle: 'એસ્ટીમેટ PDF મેળવો',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200/80',
    isWhatsApp: false,
  },
  {
    num: 4,
    icon: WhatsAppIcon,
    enTitle: 'Send via WhatsApp',
    guTitle: 'માલિકને વોટ્સએપ કરો',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    isWhatsApp: true,
  },
] as const;

/**
 * Compact 4-step "How to Order" strip rendered above the public catalog.
 * Collapses to a sleek 1-line summary bar on phones (< md) so product cards remain visible above the fold,
 * and shows a horizontal step bar across tablets and desktop.
 */
export default function HowToOrderSection() {
  const { lang } = useLanguage();
  const isGu = lang === 'gu';
  const [mobileExpanded, setMobileExpanded] = useState(false);

  return (
    <section
      aria-label={isGu ? 'ઓર્ડર કેવી રીતે કરવો' : 'How to Order'}
      className="w-full max-w-[1720px] mx-auto px-2.5 sm:px-4 md:px-8 lg:px-11 xl:px-12 2xl:px-14 pt-0.5 pb-1 md:pt-2 md:pb-1 font-sans"
    >
      {/* Mobile Compact Bar (< md): 1-line strip by default so product cards stay visible above the fold */}
      <div className="md:hidden rounded-xl bg-slate-50/95 border border-slate-200/90 shadow-2xs overflow-hidden">
        <button
          type="button"
          onClick={() => setMobileExpanded((prev) => !prev)}
          aria-expanded={mobileExpanded}
          className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer active:bg-slate-100/70 transition-colors"
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <span className="shrink-0 text-[10px] font-black text-blue-700 bg-blue-50 border border-blue-200/80 px-1.5 py-0.5 rounded-md leading-[1.35]">
              {isGu ? 'ઓર્ડર:' : 'Order:'}
            </span>
            <p className="text-[10.5px] font-bold text-slate-700 leading-[1.45] truncate">
              {isGu
                ? '1. જુઓ › 2. ઉમેરો › 3. PDF › 4. વોટ્સએપ'
                : '1. Browse › 2. Add › 3. PDF › 4. WhatsApp'}
            </p>
          </div>

          <span className="shrink-0 inline-flex items-center gap-0.5 text-[10px] font-bold text-slate-500">
            <span>{mobileExpanded ? (isGu ? 'બંધ' : 'Less') : (isGu ? 'વધુ' : 'Steps')}</span>
            {mobileExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </span>
        </button>

        {mobileExpanded && (
          <ol className="grid grid-cols-2 gap-1.5 px-2.5 pb-2 pt-1 border-t border-slate-200/70 bg-white/70">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.num}
                  className="flex items-center gap-1.5 rounded-xl bg-white border border-slate-200/80 px-2 py-1.5 shadow-2xs min-w-0"
                >
                  <span
                    className={`w-5 h-5 rounded-full border text-[10px] font-black flex items-center justify-center shrink-0 leading-none ${step.badgeClass}`}
                  >
                    {step.num}
                  </span>
                  <Icon className="w-3 h-3 text-slate-400 shrink-0 hidden min-[400px]:inline" />
                  <span className="text-[11px] font-bold text-slate-800 leading-[1.4] break-words min-w-0">
                    {isGu ? step.guTitle : step.enTitle}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {/* Tablet Layout (md to lg): Single Row 4-Column Grid */}
      <div className="hidden md:block lg:hidden rounded-2xl bg-slate-50/90 border border-slate-200/90 px-3.5 py-2 shadow-2xs">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <h2 className="text-xs font-black text-slate-800 tracking-tight leading-[1.45]">
            {isGu ? 'ઓર્ડર કેવી રીતે કરવો' : 'How to Order'}
          </h2>
          <span className="text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200/80 px-2 py-0.5 rounded-full leading-[1.35]">
            {isGu ? '4 સરળ સ્ટેપ' : '4 Easy Steps'}
          </span>
        </div>
        <ol className="grid grid-cols-4 gap-2">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <li
                key={step.num}
                className="flex items-center gap-1.5 rounded-xl bg-white border border-slate-200/80 px-2 py-1.5 shadow-2xs min-w-0"
              >
                <span
                  className={`w-5 h-5 rounded-full border text-[10px] font-black flex items-center justify-center shrink-0 leading-none ${step.badgeClass}`}
                >
                  {step.num}
                </span>
                <Icon className="w-3 h-3 text-slate-400 shrink-0" />
                <span className="text-xs font-bold text-slate-800 leading-[1.4] break-words min-w-0">
                  {isGu ? step.guTitle : step.enTitle}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Desktop Web Layout (lg+): Single Horizontal Step Strip */}
      <div className="hidden lg:flex rounded-2xl bg-slate-50/90 border border-slate-200/90 px-4 py-2 shadow-2xs items-center justify-between gap-3 xl:gap-4">
        <div className="shrink-0 flex items-center gap-2 pr-3 border-r border-slate-200">
          <span className="inline-block w-1.5 h-4 rounded-full bg-blue-600 shrink-0" />
          <h2 className="text-xs lg:text-sm font-black text-slate-900 tracking-tight leading-[1.45] whitespace-nowrap">
            {isGu ? 'ઓર્ડર કેવી રીતે કરવો' : 'How to Order'}
          </h2>
        </div>

        <ol className="flex-1 flex items-center justify-between gap-2 xl:gap-3.5 min-w-0">
          {STEPS.map((step, idx) => {
            const Icon = step.icon;
            return (
              <li key={step.num} className="flex items-center gap-2 xl:gap-3 min-w-0 flex-1">
                <div
                  className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 shadow-2xs flex-1 min-w-0 transition-all ${
                    step.isWhatsApp
                      ? 'bg-emerald-50/70 border-emerald-200/90 hover:bg-emerald-50'
                      : 'bg-white border-slate-200/85 hover:border-slate-300'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full border text-[11px] font-black flex items-center justify-center shrink-0 leading-none ${step.badgeClass}`}
                  >
                    {step.num}
                  </span>
                  <Icon className={`w-4 h-4 shrink-0 ${step.isWhatsApp ? '' : 'text-slate-400'}`} />
                  <span className="text-xs xl:text-[13px] font-bold text-slate-800 leading-[1.45] whitespace-nowrap truncate">
                    {isGu ? step.guTitle : step.enTitle}
                  </span>
                </div>
                {idx < STEPS.length - 1 && (
                  <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
