'use client';

import Link from 'next/link';
import { TriangleAlert, RefreshCw, Home } from 'lucide-react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en" className="h-full bg-slate-50">
      <body className="min-h-[100dvh] font-sans antialiased text-slate-900 bg-slate-50 flex items-center justify-center px-3.5 py-6">
        <div className="w-full max-w-md rounded-2xl sm:rounded-3xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-2xl bg-red-50 border border-red-100 text-red-600">
            <TriangleAlert className="h-7 w-7 sm:h-8 sm:w-8" />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-slate-950">
              Something went wrong
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              An unexpected error occurred while loading the application. Please try again.
            </p>
          </div>

          {error?.message && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-left font-mono text-[11px] text-red-900 break-all max-h-32 overflow-y-auto overflow-x-hidden">
              {error.message}
            </div>
          )}

          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => reset()}
              className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Try Again</span>
            </button>
            <Link
              href="/"
              className="w-full py-2.5 px-4 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-800 text-sm font-bold flex items-center justify-center gap-2"
            >
              <Home className="h-4 w-4" />
              <span>Return to Home</span>
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}

