'use client';

import { useRouter } from 'next/navigation';
import { KeyRound, ShieldAlert } from 'lucide-react';
import OwnerPasswordForm from '@/components/owner/OwnerPasswordForm';
import { PASSWORD_EXPIRY_DAYS } from '@/lib/passwordPolicy';

interface ForcedChangePasswordCardProps {
  userId: string;
  username: string;
  isPrimary: boolean;
}

export default function ForcedChangePasswordCard({
  userId,
  username,
  isPrimary,
}: ForcedChangePasswordCardProps) {
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12 sm:px-6 lg:px-8 font-sans">
      <div className="w-full max-w-md space-y-6 bg-white p-7 sm:p-9 rounded-2xl border border-slate-200 shadow-xl">
        <div className="space-y-3 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 border border-amber-200 shadow-2xs">
            <KeyRound className="h-6 w-6" />
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-900">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-600 shrink-0" />
            <span>{PASSWORD_EXPIRY_DAYS}-Day Security Password Update</span>
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Change Your Password
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Your password for{' '}
            <strong className="font-bold text-slate-800">{username}</strong>
            {isPrimary ? ' (Primary Owner)' : ''} is over {PASSWORD_EXPIRY_DAYS} days old. Update
            your password to continue to the Owner Portal.
          </p>
        </div>

        <OwnerPasswordForm
          targetOwnerId={userId}
          targetUsername={username}
          isSelf={true}
          requireDifferentFromCurrent={true}
          submitLabel="Change Password"
          onSuccess={() => {
            router.replace('/owner');
            router.refresh();
          }}
        />
      </div>
    </div>
  );
}
