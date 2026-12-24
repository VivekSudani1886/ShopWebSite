import React from 'react';
import { Loader2 } from 'lucide-react';

export default function CustomerProfileLoading() {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/30 backdrop-blur-[1px] animate-in fade-in duration-150">
      <div className="w-52 h-36 bg-white/95 rounded-2xl shadow-2xl border border-slate-200/80 p-4 flex flex-col items-center justify-center gap-2.5 animate-in zoom-in-95 duration-150">
        <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
        </div>
        <div className="text-center">
          <p className="text-sm font-black text-slate-800">
            Loading Customer Ledger...
          </p>
          <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
            Calculating transactions & balance
          </p>
        </div>
      </div>
    </div>
  );
}

