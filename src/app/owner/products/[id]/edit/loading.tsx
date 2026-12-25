
export default function Loading() {
  return (
    <div className="max-w-3xl mx-auto space-y-6 font-sans relative">
      {/* Header Skeleton */}
      <div className="flex items-center gap-4">
        <div className="h-6 w-6 rounded-md bg-slate-200 animate-pulse" />
        <div className="space-y-1.5">
          <div className="h-7 w-44 rounded-lg bg-slate-200 animate-pulse" />
          <div className="h-4 w-56 rounded-md bg-slate-100 animate-pulse" />
        </div>
      </div>

      {/* Form Card Skeleton */}
      <div className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 md:p-8 shadow-sm">
        <div className="h-5 w-32 rounded bg-slate-200 animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-11 rounded-lg bg-slate-100 animate-pulse" />
          <div className="h-11 rounded-lg bg-slate-100 animate-pulse" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-11 rounded-lg bg-slate-100 animate-pulse" />
          <div className="h-11 rounded-lg bg-slate-100 animate-pulse" />
        </div>
        <div className="h-20 rounded-lg bg-slate-100 animate-pulse" />
        <div className="h-32 rounded-xl bg-slate-100 animate-pulse" />
      </div>
    </div>
  );
}
