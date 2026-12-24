'use client';

import { useState } from 'react';
import {
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { changeOwnerPassword } from '@/app/owner/owners/actions';
import {
  MIN_OWNER_PASSWORD_LENGTH,
  validateNewPassword,
} from '@/lib/passwordPolicy';

export interface PasswordTargetOwner {
  id: string;
  username: string;
  isPrimary: boolean;
  phone?: string | null;
}

interface PasswordFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoComplete: string;
  disabled: boolean;
  hint?: string;
}

export function PasswordInputField({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoComplete,
  disabled,
  hint,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="space-y-1.5">
      <label
        htmlFor={id}
        className="block text-xs font-bold uppercase tracking-wider text-slate-600"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required
          disabled={disabled}
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:bg-slate-50"
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          disabled={disabled}
          className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          tabIndex={-1}
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
      {hint && <p className="text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
}

interface OwnerPasswordFormProps {
  targetOwnerId: string;
  targetUsername: string;
  isSelf: boolean;
  requireDifferentFromCurrent?: boolean;
  submitLabel?: string;
  onCancel?: () => void;
  onSubmittingChange?: (submitting: boolean) => void;
  onSuccess: (message: string) => void;
}

export default function OwnerPasswordForm({
  targetOwnerId,
  targetUsername,
  isSelf,
  requireDifferentFromCurrent = false,
  submitLabel = 'Update Password',
  onCancel,
  onSubmittingChange,
  onSuccess,
}: OwnerPasswordFormProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateSubmitting = (value: boolean) => {
    setIsSubmitting(value);
    onSubmittingChange?.(value);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isSubmitting) return;
    setError(null);

    const trimmedCurrent = currentPassword.trim();
    const trimmedNew = newPassword.trim();
    const trimmedConfirm = confirmPassword.trim();

    if (isSelf && !trimmedCurrent) {
      setError('Please enter your current password.');
      return;
    }

    const validationError = validateNewPassword(trimmedNew, trimmedConfirm);
    if (validationError) {
      setError(validationError);
      return;
    }

    if (requireDifferentFromCurrent && isSelf && trimmedNew === trimmedCurrent) {
      setError('Please choose a new password different from your current password.');
      return;
    }

    updateSubmitting(true);
    try {
      const result = await changeOwnerPassword({
        targetOwnerId,
        currentPassword: isSelf ? trimmedCurrent : undefined,
        newPassword: trimmedNew,
        confirmPassword: trimmedConfirm,
      });

      if (result.error) {
        setError(result.error);
        return;
      }

      onSuccess(result.message || `Password updated for ${targetUsername}.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update password.';
      setError(msg);
    } finally {
      updateSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {!isSelf && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <ShieldCheck className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" />
          <span>
            Primary Owner access: setting a new password directly for{' '}
            <strong className="font-bold">{targetUsername}</strong>. Any existing active sessions
            for this owner on other devices will be signed out.
          </span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
          <ShieldAlert className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {isSelf && (
        <PasswordInputField
          id={`current-password-${targetOwnerId}`}
          label="Current Password"
          value={currentPassword}
          onChange={setCurrentPassword}
          placeholder="Enter current password"
          autoComplete="current-password"
          disabled={isSubmitting}
        />
      )}

      <PasswordInputField
        id={`new-password-${targetOwnerId}`}
        label="New Password"
        value={newPassword}
        onChange={setNewPassword}
        placeholder="Enter new password"
        autoComplete="new-password"
        disabled={isSubmitting}
        hint={`Minimum ${MIN_OWNER_PASSWORD_LENGTH} characters. Stored securely using bcrypt hashing.`}
      />

      <PasswordInputField
        id={`confirm-password-${targetOwnerId}`}
        label="Confirm New Password"
        value={confirmPassword}
        onChange={setConfirmPassword}
        placeholder="Re-enter new password"
        autoComplete="new-password"
        disabled={isSubmitting}
      />

      <div
        className={`pt-2 border-t border-slate-100 flex items-center gap-2.5 ${
          onCancel ? 'justify-end' : 'justify-stretch'
        }`}
      >
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className={`inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-colors shadow-sm cursor-pointer ${
            onCancel ? 'px-4 py-2 text-xs' : 'w-full px-4 py-3 text-sm font-bold'
          }`}
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Updating Password...</span>
            </>
          ) : (
            <>
              <KeyRound className="h-4 w-4" />
              <span>{submitLabel}</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}

