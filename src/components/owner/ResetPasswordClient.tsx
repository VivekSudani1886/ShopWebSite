'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, KeyRound, Loader2, ShieldAlert } from 'lucide-react';
import { resetPasswordWithToken } from '@/app/forgot-password/actions';
import { PasswordInputField } from '@/components/owner/OwnerPasswordForm';
import {
  MIN_OWNER_PASSWORD_LENGTH,
  validateNewPassword,
} from '@/lib/passwordPolicy';

export default function ResetPasswordClient({
  token,
  username,
}: {
  token: string;
  username: string;
}) {
  const router = useRouter();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isPending) return;
    setError(null);

    const validationError = validateNewPassword(newPassword.trim(), confirmPassword.trim());
    if (validationError) {
      setError(validationError);
      return;
    }

    startTransition(async () => {
      try {
        const res = await resetPasswordWithToken({
          token,
          newPassword,
          confirmPassword,
        });
        if (res.error) {
          setError(res.error);
          return;
        }
        router.replace('/login?reset=success');
        router.refresh();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to reset password.');
      }
    });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8 font-sans">
      <div className="w-full max-w-md space-y-6 bg-white p-7 sm:p-9 rounded-2xl border border-slate-200 shadow-xl">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700 border border-blue-200 shadow-2xs">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Set New Password
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Account: <strong className="font-bold text-slate-800">{username}</strong>
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <PasswordInputField
            id="reset-new-password"
            label="New Password"
            value={newPassword}
            onChange={setNewPassword}
            placeholder="Enter new password"
            autoComplete="new-password"
            disabled={isPending}
            hint={`Minimum ${MIN_OWNER_PASSWORD_LENGTH} characters. Stored securely with bcrypt hashing.`}
          />

          <PasswordInputField
            id="reset-confirm-password"
            label="Confirm New Password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            placeholder="Re-enter new password"
            autoComplete="new-password"
            disabled={isPending}
          />

          <button
            type="submit"
            disabled={isPending}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3.5 text-sm font-bold text-white hover:bg-blue-800 transition-all active:scale-[0.99] disabled:opacity-60 shadow-md cursor-pointer"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Updating Password...</span>
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" />
                <span>Update Password</span>
              </>
            )}
          </button>
        </form>

        <div className="pt-2 border-t border-slate-100 text-center">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-700 transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Owner Login</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

