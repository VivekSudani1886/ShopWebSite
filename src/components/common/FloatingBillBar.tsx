'use client';

import { Receipt, ChevronRight } from 'lucide-react';

interface FloatingBillBarProps {
  title: string;
  subtitle: string;
  actionLabel: string;
  onClick: () => void;
  positionClassName?: string;
}

/**
 * Light-mode mobile floating bill/cart summary pill shared by Public Storefront
 * and Owner Billing dashboards above the bottom navigation bar.
 */
export default function FloatingBillBar({
  title,
  subtitle,
  actionLabel,
  onClick,
  positionClassName = 'bottom-[calc(5.0rem+env(safe-area-inset-bottom,0px))] left-2.5 right-2.5',
}: FloatingBillBarProps) {
  return (
    <div
      className={`lg:hidden fixed ${positionClassName} z-40 animate-in fade-in slide-in-from-bottom duration-200`}
    >
      <button
        type="button"
        onClick={onClick}
        className="w-full bg-white/98 backdrop-blur-md text-slate-900 p-2.5 sm:p-3 rounded-2xl shadow-[0_8px_28px_rgba(15,23,42,0.12)] border border-blue-200/90 ring-1 ring-blue-100/80 flex items-center justify-between gap-3 active:scale-98 transition-all cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 border border-blue-200/80 flex items-center justify-center shrink-0 shadow-2xs">
            <Receipt className="w-4 h-4" />
          </div>
          <div className="text-left min-w-0">
            <p className="text-xs font-black text-slate-900 tracking-tight truncate leading-[1.4]">
              {title}
            </p>
            <p className="text-[11px] text-slate-600 font-bold truncate leading-[1.4]">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black shadow-xs flex items-center gap-1 shrink-0 leading-[1.35]">
          <span>{actionLabel}</span>
          <ChevronRight className="w-3.5 h-3.5 shrink-0" />
        </div>
      </button>
    </div>
  );
}

