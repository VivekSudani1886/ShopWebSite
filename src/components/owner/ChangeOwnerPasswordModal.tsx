'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, X } from 'lucide-react';
import OwnerPasswordForm, {
  PasswordTargetOwner,
} from '@/components/owner/OwnerPasswordForm';

export type { PasswordTargetOwner };

interface ChangeOwnerPasswordModalProps {
  targetOwner: PasswordTargetOwner | null;
  isSelf: boolean;
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

function ModalDialogContent({
  targetOwner,
  isSelf,
  onClose,
  onSuccess,
}: {
  targetOwner: PasswordTargetOwner;
  isSelf: boolean;
  onClose: () => void;
  onSuccess?: (message: string) => void;
}) {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSubmitting, onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="change-password-title"
      onClick={() => {
        if (!isSubmitting) onClose();
      }}
    >
      <div
        className="w-full max-w-md max-h-[92vh] rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700 border border-blue-200">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h3 id="change-password-title" className="text-base font-bold text-slate-900">
                Change Password
              </h3>
              <p className="text-xs text-slate-500">
                Account: <span className="font-semibold text-slate-800">{targetOwner.username}</span>
                {targetOwner.isPrimary && (
                  <span className="ml-1.5 inline-flex items-center rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                    Primary
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5">
          <OwnerPasswordForm
            targetOwnerId={targetOwner.id}
            targetUsername={targetOwner.username}
            isSelf={isSelf}
            onCancel={onClose}
            onSubmittingChange={setIsSubmitting}
            onSuccess={(msg) => {
              onSuccess?.(msg);
              router.refresh();
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
}

export default function ChangeOwnerPasswordModal({
  targetOwner,
  isSelf,
  onClose,
  onSuccess,
}: ChangeOwnerPasswordModalProps) {
  if (!targetOwner) {
    return null;
  }

  return (
    <ModalDialogContent
      key={targetOwner.id}
      targetOwner={targetOwner}
      isSelf={isSelf}
      onClose={onClose}
      onSuccess={onSuccess}
    />
  );
}

