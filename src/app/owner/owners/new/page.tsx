'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Eye, EyeOff, Loader2, ShieldAlert } from 'lucide-react';
import { createOwner } from '../actions';

export default function NewOwnerPage() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const formData = new FormData(event.currentTarget);
      const result = await createOwner(formData);
      if (result?.error) {
        setError(result.error);
        return;
      }
      if (result?.success) {
        router.push('/owner/owners');
        router.refresh();
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create owner account.';
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 font-sans">
      <div className="flex items-center gap-4">
        <Link href="/owner/owners" className="text-slate-400 hover:text-slate-600 transition-colors">
          <ArrowLeft className="h-6 w-6" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Add New Owner</h1>
          <p className="text-sm text-slate-500">Create an owner account. Username and phone number are unique and cannot be changed later.</p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 md:p-8 shadow-sm">
        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs sm:text-sm font-semibold text-red-700">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-4">
          <h2 className="text-base font-semibold text-slate-900 border-b border-slate-200 pb-2">Owner Details</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label htmlFor="username" className="block text-sm font-medium text-slate-700">Username *</label>
              <input
                type="text"
                id="username"
                name="username"
                required
                minLength={3}
                disabled={isSubmitting}
                className="w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all disabled:bg-slate-50"
                placeholder="admin123"
              />
              <p className="text-xs text-slate-500">Unique across owners. Cannot be modified after creation.</p>
            </div>
            
            <div className="space-y-1.5">
              <label htmlFor="email" className="block text-sm font-medium text-slate-700">Email</label>
              <input
                type="email"
                id="email"
                name="email"
                disabled={isSubmitting}
                className="w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all disabled:bg-slate-50"
                placeholder="admin@example.com (Optional)"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label htmlFor="password" className="block text-sm font-medium text-slate-700">Password *</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  id="password"
                  name="password"
                  required
                  minLength={6}
                  disabled={isSubmitting}
                  className="w-full rounded-lg border border-slate-300 p-2.5 pr-10 text-slate-900 bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all disabled:bg-slate-50"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-700 transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-xs text-slate-500">Minimum 6 characters.</p>
            </div>
            
            <div className="space-y-1.5">
              <label htmlFor="phone" className="block text-sm font-medium text-slate-700">Phone Number</label>
              <input
                type="tel"
                id="phone"
                name="phone"
                disabled={isSubmitting}
                className="w-full rounded-lg border border-slate-300 p-2.5 text-slate-900 bg-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all disabled:bg-slate-50"
                placeholder="9876543210 (Optional)"
              />
              <p className="text-xs text-slate-500">Must be unique if provided. Cannot be modified later.</p>
            </div>
          </div>
        </div>

        <div className="pt-6 mt-6 border-t border-slate-200 flex justify-end gap-3">
          <Link href="/owner/owners" className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-sm">
            Cancel
          </Link>
          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 transition-colors shadow-sm disabled:opacity-60"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Creating...</span>
              </>
            ) : (
              <span>Create Owner</span>
            )}
          </button>
        </div>

      </form>
    </div>
  );
}
