'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  Check,
  Clock,
  Copy,
  Crown,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  approveOwnerVerificationRequest,
  rejectOwnerVerificationRequest,
  toggleOwnerStatus,
} from '@/app/owner/owners/actions';
import ChangeOwnerPasswordModal, {
  PasswordTargetOwner,
} from '@/components/owner/ChangeOwnerPasswordModal';
import type {
  SerializedOwnerRow,
  SerializedVerificationRequest,
} from '@/lib/passwordPolicy';

export type { SerializedOwnerRow };

interface OwnersManagementClientProps {
  owners: SerializedOwnerRow[];
  verificationRequests?: SerializedVerificationRequest[];
  currentUserId: string;
  currentUserIsPrimary: boolean;
}

export function OwnerAvatar({
  username,
  image,
  isPrimary,
  sizeClass = 'h-9 w-9',
}: {
  username: string;
  image: string | null;
  isPrimary: boolean;
  sizeClass?: string;
}) {
  return (
    <div
      className={`${sizeClass} rounded-full overflow-hidden shrink-0 flex items-center justify-center text-xs font-bold border shadow-2xs ${
        isPrimary
          ? 'bg-amber-100 border-amber-300 text-amber-950'
          : 'bg-blue-100 border-blue-200 text-blue-900'
      }`}
    >
      {image ? (
        <img src={image} alt={username} className="h-full w-full object-cover" />
      ) : (
        <span>{username[0]?.toUpperCase() || 'O'}</span>
      )}
    </div>
  );
}

function OwnerRoleBadge({
  isPrimary,
  compact = false,
}: {
  isPrimary: boolean;
  compact?: boolean;
}) {
  const textSize = compact ? 'text-[10px] px-2' : 'text-[11px] px-2.5';
  if (isPrimary) {
    return (
      <span
        className={`inline-flex items-center gap-1 ${textSize} py-0.5 rounded-full font-bold bg-amber-50 text-amber-900 border border-amber-300 shadow-2xs`}
      >
        <Crown className="h-3 w-3 text-amber-600 shrink-0" />
        Primary Owner
      </span>
    );
  }
  return (
    <span
      className={`inline-flex items-center ${textSize} py-0.5 rounded-full font-medium bg-slate-100 text-slate-700 border border-slate-200`}
    >
      Owner
    </span>
  );
}

function OwnerStatusBadge({
  isActive,
  compact = false,
}: {
  isActive: boolean;
  compact?: boolean;
}) {
  const textSize = compact ? 'text-[10px] px-2' : 'text-[11px] px-2';
  return (
    <span
      className={`inline-flex items-center ${textSize} py-0.5 rounded-full font-semibold border ${
        isActive
          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
          : 'bg-slate-100 text-slate-600 border-slate-200'
      }`}
    >
      {isActive ? 'Active' : 'Inactive'}
    </span>
  );
}

export default function OwnersManagementClient({
  owners,
  verificationRequests = [],
  currentUserId,
  currentUserIsPrimary,
}: OwnersManagementClientProps) {
  const router = useRouter();
  const [passwordTarget, setPasswordTarget] = useState<PasswordTargetOwner | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [togglingOwnerId, setTogglingOwnerId] = useState<string | null>(null);
  const [busyVerifyId, setBusyVerifyId] = useState<string | null>(null);
  const [approvedResetInfo, setApprovedResetInfo] = useState<{
    username: string;
    resetPath: string;
  } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [, startTransition] = useTransition();

  const canChangePasswordFor = (owner: SerializedOwnerRow) =>
    currentUserIsPrimary || owner.id === currentUserId;

  const handleApproveVerification = (req: SerializedVerificationRequest) => {
    setErrorMessage(null);
    setStatusMessage(null);
    setApprovedResetInfo(null);
    setCopiedLink(false);
    setBusyVerifyId(req.id);

    startTransition(async () => {
      try {
        const res = await approveOwnerVerificationRequest(req.id);
        if (res.error) {
          setErrorMessage(res.error);
          return;
        }
        if (res.username && res.resetPath) {
          setApprovedResetInfo({ username: res.username, resetPath: res.resetPath });
        }
        setStatusMessage(res.message || `${req.username} verified for password reset.`);
        router.refresh();
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to approve verification.');
      } finally {
        setBusyVerifyId(null);
      }
    });
  };

  const handleRejectVerification = (req: SerializedVerificationRequest) => {
    setErrorMessage(null);
    setStatusMessage(null);
    setBusyVerifyId(req.id);

    startTransition(async () => {
      try {
        const res = await rejectOwnerVerificationRequest(req.id);
        if (res.error) {
          setErrorMessage(res.error);
          return;
        }
        setStatusMessage(res.message || 'Verification request rejected.');
        router.refresh();
      } catch (err: unknown) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to reject request.');
      } finally {
        setBusyVerifyId(null);
      }
    });
  };

  const handleCopyApprovedLink = async (resetPath: string) => {
    try {
      const fullUrl = `${window.location.origin}${resetPath}`;
      await navigator.clipboard.writeText(fullUrl);
      setCopiedLink(true);
    } catch {
      // Ignore clipboard permission denial
    }
  };

  const handleToggleStatus = (owner: SerializedOwnerRow) => {
    setErrorMessage(null);
    setStatusMessage(null);
    setTogglingOwnerId(owner.id);

    startTransition(async () => {
      try {
        await toggleOwnerStatus(owner.id, owner.isActive);
        setStatusMessage(
          owner.isActive
            ? `${owner.username} has been deactivated.`
            : `${owner.username} has been reactivated.`
        );
        router.refresh();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to update owner status.';
        setErrorMessage(msg);
      } finally {
        setTogglingOwnerId(null);
      }
    });
  };

  const openPasswordModal = (owner: SerializedOwnerRow) => {
    setErrorMessage(null);
    setPasswordTarget({
      id: owner.id,
      username: owner.username,
      isPrimary: owner.isPrimary,
      phone: owner.phone,
    });
  };

  const renderStatusControl = (owner: SerializedOwnerRow, fullWidth = false) => {
    if (owner.id === currentUserId) {
      return (
        <span
          className={`inline-flex items-center justify-center gap-1 px-2.5 ${
            fullWidth ? 'w-full py-2 rounded-xl text-xs' : 'py-1 rounded-full text-[11px]'
          } font-semibold text-blue-800 bg-blue-50 border border-blue-200`}
          title="You are currently signed in with this account. You cannot deactivate yourself."
        >
          <ShieldCheck className="h-3.5 w-3.5 text-blue-600 shrink-0" />
          <span>{fullWidth ? 'Your Account (Signed In)' : 'Your Account'}</span>
        </span>
      );
    }

    if (owner.isPrimary) {
      return (
        <span
          className={`inline-flex items-center justify-center gap-1 px-2.5 ${
            fullWidth ? 'w-full py-2 rounded-xl text-xs' : 'py-1 rounded-full text-[11px]'
          } font-semibold text-amber-900 bg-amber-50 border border-amber-200`}
          title="Primary Owner is protected and cannot be modified or removed"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-amber-600 shrink-0" />
          <span>{fullWidth ? 'Protected (Primary Owner)' : 'Protected (Primary)'}</span>
        </span>
      );
    }

    const isToggling = togglingOwnerId === owner.id;
    return (
      <button
        type="button"
        disabled={isToggling}
        onClick={() => handleToggleStatus(owner)}
        className={`${
          fullWidth
            ? 'w-full py-2 px-3 rounded-xl text-xs font-bold'
            : 'text-[11px] font-semibold px-2.5 py-1 rounded-md'
        } border shadow-2xs transition-all cursor-pointer active:scale-95 disabled:opacity-60 inline-flex items-center justify-center gap-1 ${
          owner.isActive
            ? 'text-red-700 bg-red-50 hover:bg-red-100 border-red-200'
            : 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
        }`}
      >
        {isToggling && <Loader2 className="h-3 w-3 animate-spin" />}
        <span>
          {owner.isActive
            ? fullWidth
              ? 'Deactivate Owner'
              : 'Deactivate'
            : fullWidth
              ? 'Reactivate Owner'
              : 'Reactivate'}
        </span>
      </button>
    );
  };

  return (
    <div className="space-y-3">
      {statusMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-800">
          <Check className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-red-700">
          <ShieldAlert className="h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {approvedResetInfo && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-950">
          <span>
            <strong className="font-bold">{approvedResetInfo.username}</strong> verified! They can
            now click <strong>Check Approval Status</strong> on Forgot Password (or open this 30-min
            reset link).
          </span>
          <button
            type="button"
            onClick={() => void handleCopyApprovedLink(approvedResetInfo.resetPath)}
            className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-3 py-1.5 font-semibold text-blue-700 hover:bg-blue-100 cursor-pointer shrink-0 w-fit"
          >
            {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedLink ? 'Link Copied' : 'Copy Reset Link'}</span>
          </button>
        </div>
      )}

      {currentUserIsPrimary && verificationRequests.length > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-3 space-y-2">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-amber-600 shrink-0" />
            <span>Owner Verification Requests ({verificationRequests.length})</span>
          </h2>
          <div className="divide-y divide-amber-200/70 rounded-xl border border-amber-200/80 bg-white overflow-hidden">
            {verificationRequests.map((req) => {
              const isBusy = busyVerifyId === req.id;
              return (
                <div
                  key={req.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-900 text-sm">{req.username}</span>
                    <span className="ml-2 text-slate-500">
                      {req.phone ? `${req.phone} • ` : 'No email • '}
                      {req.createdAtFormatted}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleApproveVerification(req)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-60 cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-3 w-3" />
                      )}
                      <span>Verify &amp; Approve</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRejectVerification(req)}
                      title="Reject request"
                      className="rounded-lg border border-slate-200 bg-white hover:bg-slate-100 p-1.5 text-slate-500 hover:text-red-600 disabled:opacity-60 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Desktop & Tablet View (>= md): Fixed-fit 5-column table with zero horizontal scroll */}
      <div className="hidden md:block overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full table-fixed divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-slate-100 border-b border-slate-200">
            <tr>
              <th className="w-[22%] px-3 py-3 font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                Owner
              </th>
              <th className="w-[24%] px-3 py-3 font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                Contact
              </th>
              <th className="w-[22%] px-3 py-3 font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                Updated / Created At
              </th>
              <th className="w-[11%] px-2.5 py-3 font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                Status
              </th>
              <th className="w-[21%] px-3 py-3 font-bold text-slate-900 uppercase tracking-wider text-[11px] text-right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 bg-white">
            {owners.map((owner) => (
              <tr
                key={owner.id}
                className={`hover:bg-slate-50/80 transition-colors ${
                  !owner.isActive ? 'opacity-60 bg-slate-50/40' : ''
                }`}
              >
                <td className="px-3 py-2.5 align-top">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <OwnerAvatar
                      username={owner.username}
                      image={owner.image}
                      isPrimary={owner.isPrimary}
                      sizeClass="h-9 w-9 mt-0.5"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-950 text-sm break-all leading-tight">
                          {owner.username}
                        </span>
                        {owner.id === currentUserId && (
                          <span className="text-[10px] font-bold bg-blue-600 text-white px-1.5 py-0.5 rounded shadow-2xs shrink-0">
                            You
                          </span>
                        )}
                      </div>
                      <OwnerRoleBadge isPrimary={owner.isPrimary} compact />
                    </div>
                  </div>
                </td>

                <td className="px-3 py-2.5 align-top text-xs space-y-1">
                  <div className="flex items-start gap-1.5 text-slate-800 min-w-0">
                    <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span className="break-all font-medium">{owner.email || '-'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-700">
                    <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                    <span className="font-semibold break-all">{owner.phone || '-'}</span>
                    {owner.phone && (
                      <Lock
                        className="h-3 w-3 text-slate-400 shrink-0"
                        aria-label="Phone number locked"
                      />
                    )}
                  </div>
                </td>

                <td className="px-3 py-2.5 align-top text-xs space-y-0.5">
                  <div className="font-semibold text-slate-800">
                    <span className="text-slate-500 font-medium">Updated: </span>
                    {owner.updatedAtFormatted}
                  </div>
                  {owner.passwordUpdatedAtFormatted && (
                    <div className="text-[11px] text-blue-700 font-medium">
                      Pwd: {owner.passwordUpdatedAtFormatted}
                    </div>
                  )}
                  <div className="text-[11px] text-slate-500">
                    Created: {owner.createdAtFormatted}
                  </div>
                </td>

                <td className="px-2.5 py-2.5 align-top">
                  <OwnerStatusBadge isActive={owner.isActive} />
                </td>

                <td className="px-3 py-2.5 align-top text-right">
                  <div className="flex flex-col items-end gap-1.5">
                    {canChangePasswordFor(owner) && (
                      <button
                        type="button"
                        onClick={() => openPasswordModal(owner)}
                        className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-100 shadow-2xs transition-all cursor-pointer active:scale-95"
                      >
                        <KeyRound className="h-3 w-3 shrink-0" />
                        <span>Change Password</span>
                      </button>
                    )}
                    {renderStatusControl(owner, false)}
                  </div>
                </td>
              </tr>
            ))}

            {owners.length === 0 && (
              <tr>
                <td colSpan={5} className="px-6 py-10 text-center text-slate-600 font-medium">
                  No owners found in database.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile View (< md) */}
      <div className="block md:hidden space-y-3">
        {owners.map((owner) => (
          <div
            key={owner.id}
            className={`rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5 transition-all ${
              !owner.isActive ? 'opacity-70 bg-slate-50/50' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                <OwnerAvatar
                  username={owner.username}
                  image={owner.image}
                  isPrimary={owner.isPrimary}
                  sizeClass="h-9 w-9"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-slate-950 text-sm break-all leading-tight">
                      {owner.username}
                    </span>
                    {owner.id === currentUserId && (
                      <span className="text-[10px] font-bold bg-blue-600 text-white px-1.5 py-0.5 rounded shadow-2xs shrink-0">
                        You
                      </span>
                    )}
                    <OwnerRoleBadge isPrimary={owner.isPrimary} compact />
                    <OwnerStatusBadge isActive={owner.isActive} compact />
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5 space-y-1 text-xs">
              <div className="flex items-center gap-2 text-slate-600">
                <Mail className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="font-semibold text-slate-900 break-all">{owner.email || '-'}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                <Phone className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                {owner.phone ? (
                  <a
                    href={`tel:${owner.phone}`}
                    className="font-semibold text-blue-600 hover:underline"
                  >
                    {owner.phone}
                  </a>
                ) : (
                  <span className="font-semibold text-slate-900">-</span>
                )}
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="text-slate-500 font-medium">Updated At:</span>
                <span className="font-semibold text-slate-800">{owner.updatedAtFormatted}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600">
                <Calendar className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <span className="text-slate-500 font-medium">Created:</span>
                <span className="font-semibold text-slate-700">{owner.createdAtFormatted}</span>
              </div>
              {owner.passwordUpdatedAtFormatted && (
                <div className="flex items-center gap-2 text-blue-700">
                  <KeyRound className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-medium">Pwd Updated:</span>
                  <span className="font-semibold">{owner.passwordUpdatedAtFormatted}</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canChangePasswordFor(owner) && (
                <button
                  type="button"
                  onClick={() => openPasswordModal(owner)}
                  className="flex-1 min-w-[130px] py-2 px-3 rounded-xl text-xs font-bold border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 shadow-2xs transition-all cursor-pointer active:scale-98 flex items-center justify-center gap-1.5"
                >
                  <KeyRound className="h-3.5 w-3.5 shrink-0" />
                  <span>Change Password</span>
                </button>
              )}
              <div className="flex-1 min-w-[130px]">{renderStatusControl(owner, true)}</div>
            </div>
          </div>
        ))}

        {owners.length === 0 && (
          <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-500 font-medium bg-white">
            No owners found in database.
          </div>
        )}
      </div>

      <ChangeOwnerPasswordModal
        targetOwner={passwordTarget}
        isSelf={passwordTarget?.id === currentUserId}
        onClose={() => setPasswordTarget(null)}
        onSuccess={(msg) => setStatusMessage(msg)}
      />
    </div>
  );
}

