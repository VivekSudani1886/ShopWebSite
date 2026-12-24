import Link from 'next/link';
import { KeyRound, ShieldAlert } from 'lucide-react';
import { validateResetToken } from '@/lib/ownerResetToken';
import ResetPasswordClient from '@/components/owner/ResetPasswordClient';

export const dynamic = 'force-dynamic';

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams?: Promise<{ token?: string }>;
}) {
  const resolved = searchParams ? await searchParams : undefined;
  const token = resolved?.token?.trim() || '';
  const verified = token ? await validateResetToken(token) : null;

  if (!verified) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8 font-sans">
        <div className="w-full max-w-md space-y-5 bg-white p-7 sm:p-9 rounded-2xl border border-slate-200 shadow-xl text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100 text-red-600 border border-red-200">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-extrabold text-slate-900">
              Reset Link Invalid or Expired
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              This password reset link is invalid, already used, or has expired. Request a new
              link from Gmail.
            </p>
          </div>
          <div className="flex flex-col gap-2.5 pt-2">
            <Link
              href="/forgot-password"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white hover:bg-blue-800 transition-colors"
            >
              <KeyRound className="h-4 w-4" />
              <span>Request New Reset Link</span>
            </Link>
            <Link
              href="/login"
              className="text-xs font-semibold text-slate-500 hover:text-blue-700 transition-colors"
            >
              &larr; Back to Owner Login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <ResetPasswordClient token={token} username={verified.username} />;
}

