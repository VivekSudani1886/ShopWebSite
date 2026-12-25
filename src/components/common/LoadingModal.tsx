import React from 'react';
import LoginSwitchBorderOverlay from '@/components/LoginSwitchBorderOverlay';

export interface LoadingModalProps {
  title?: string;
  subtitle?: string;
  widthClass?: string;
  backdropClass?: string;
  isRouteLoading?: boolean;
}

export default function LoadingModal({
  title = 'Loading...',
  subtitle = 'Please wait a moment',
  widthClass = 'w-56',
  backdropClass = 'bg-slate-900/30 backdrop-blur-[1px]',
  isRouteLoading = false,
}: LoadingModalProps) {
  return (
    <div
      data-route-loading={isRouteLoading ? 'true' : undefined}
      className={`fixed inset-0 z-[100] flex items-center justify-center px-4 font-sans animate-in fade-in duration-150 ${backdropClass}`}
    >
      <div
        className={`relative ${widthClass} bg-white/95 rounded-2xl shadow-2xl border border-slate-200/80 px-5 py-6 flex flex-col items-center justify-center text-center gap-1 animate-in zoom-in-95 duration-150`}
      >
        <LoginSwitchBorderOverlay active loop radius={15} />
        <p className="text-sm font-black text-slate-800">{title}</p>
        <p className="text-[11px] font-semibold text-slate-500">{subtitle}</p>
      </div>
    </div>
  );
}
