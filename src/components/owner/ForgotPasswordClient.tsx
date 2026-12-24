'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Check,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  claimApprovedVerificationReset,
  requestPasswordResetLink,
  requestPrimaryOwnerVerification,
} from '@/app/forgot-password/actions';

type RecoveryMode = 'GMAIL_LINK' | 'OWNER_VERIFY';

export default function ForgotPasswordClient({
  gmailConfigured,
  hasPendingClaim = false,
}: {
  gmailConfigured: boolean;
  hasPendingClaim?: boolean;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<RecoveryMode>(hasPendingClaim ? 'OWNER_VERIFY' : 'GMAIL_LINK');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [hasClaimSession, setHasClaimSession] = useState(hasPendingClaim);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const switchMode = (nextMode: RecoveryMode) => {
    setMode(nextMode);
    setError(null);
    setStatusMessage(null);
  };

  const handleGmailSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isPending) return;
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        const res = await requestPasswordResetLink(email);
        if (res.error) {
          setError(res.error);
          return;
        }
        setStatusMessage(
          res.message ||
            'A password reset link has been sent to your registered Gmail inbox.'
        );
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
      }
    });
  };

  const handleOwnerVerifySubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isPending) return;
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        const res = await requestPrimaryOwnerVerification({ phone });
        if (res.error) {
          setError(res.error);
          return;
        }
        setHasClaimSession(true);
        setStatusMessage(
          res.message ||
            'Verification request sent! Wait for Primary Owner verification, then click Check Approval Status.'
        );
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to submit verification request.');
      }
    });
  };

  const handleCheckApproval = () => {
    if (isPending) return;
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        const res = await claimApprovedVerificationReset();
        if (res.status === 'APPROVED' && res.resetPath) {
          router.push(res.resetPath);
          return;
        }
        if (res.status === 'EXPIRED') {
          setHasClaimSession(false);
          setError(res.error || 'Verification request expired or was rejected.');
          return;
        }
        setStatusMessage(
          res.message ||
            'Still waiting for Primary Owner verification on Manage Owners.'
        );
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Could not check verification status.');
      }
    });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8 font-sans">
      <div className="w-full max-w-md space-y-5 bg-white p-7 sm:p-9 rounded-2xl border border-slate-200 shadow-xl">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-100 text-blue-700 border border-blue-200 shadow-2xs">
            <KeyRound className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Forgot Password
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {mode === 'GMAIL_LINK'
              ? 'Enter your registered email address to receive a password reset link via Gmail.'
              : 'Request approval from the Primary Owner to change your password.'}
          </p>
        </div>

        {/* Recovery Method Tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => switchMode('GMAIL_LINK')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-bold transition-all cursor-pointer ${
              mode === 'GMAIL_LINK'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Mail className="h-3.5 w-3.5 shrink-0" />
            <span>Via Reset Link</span>
          </button>
          <button
            type="button"
            onClick={() => switchMode('OWNER_VERIFY')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-bold transition-all cursor-pointer ${
              mode === 'OWNER_VERIFY'
                ? 'bg-white text-blue-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>Approved by Owner</span>
          </button>
        </div>

        {mode === 'GMAIL_LINK' && !gmailConfigured && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
            <p className="font-bold">Gmail sender not configured yet</p>
            <p>
              Add <code className="font-mono">SMTP_USER</code> and{' '}
              <code className="font-mono">SMTP_PASS</code> in <code className="font-mono">.env</code>.
            </p>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
            <ShieldAlert className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {statusMessage && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-xs font-semibold text-emerald-800">
            <Check className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
            <span>{statusMessage}</span>
          </div>
        )}

        {mode === 'GMAIL_LINK' ? (
          <form onSubmit={handleGmailSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="forgot-email"
                className="block text-xs font-bold uppercase tracking-wider text-slate-700"
              >
                Registered Email
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoCapitalize="none"
                autoCorrect="off"
                autoComplete="email"
                disabled={isPending}
                placeholder="your-email@gmail.com"
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={isPending}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3.5 text-sm font-bold text-white hover:bg-blue-800 transition-all active:scale-[0.99] disabled:opacity-60 shadow-md cursor-pointer"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Sending Reset Link...</span>
                </>
              ) : (
                <>
                  <Mail className="h-4 w-4" />
                  <span>Send Gmail Reset Link</span>
                </>
              )}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            {hasClaimSession && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 space-y-2.5">
                <p className="text-xs text-blue-950 font-medium">
                  Once the Primary Owner verifies your account on <strong>Manage Owners</strong>,
                  click below to set your new password:
                </p>
                <button
                  type="button"
                  onClick={handleCheckApproval}
                  disabled={isPending}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs sm:text-sm font-bold text-white transition-all disabled:opacity-60 shadow-sm cursor-pointer"
                >
                  {isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Checking Approval...</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="h-4 w-4" />
                      <span>Check Approval Status &amp; Continue</span>
                    </>
                  )}
                </button>
              </div>
            )}

            <form onSubmit={handleOwnerVerifySubmit} className="space-y-3.5">
              <div className="space-y-1.5">
                <label
                  htmlFor="verify-phone"
                  className="block text-xs font-bold uppercase tracking-wider text-slate-700"
                >
                  Registered Phone Number *
                </label>
                <input
                  id="verify-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  disabled={isPending}
                  placeholder="Enter your 10-digit phone number"
                  className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={isPending}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-bold text-white hover:bg-blue-800 transition-all active:scale-[0.99] disabled:opacity-60 shadow-md cursor-pointer"
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Sending Request...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>
                      {hasClaimSession
                        ? 'Re-send Verification Request'
                        : 'Request Primary Owner Verification'}
                    </span>
                  </>
                )}
              </button>
            </form>
          </div>
        )}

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
