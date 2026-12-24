export const MIN_OWNER_PASSWORD_LENGTH = 6;
export const MAX_OWNER_PASSWORD_LENGTH = 128;
export const PASSWORD_EXPIRY_DAYS = 30;
export const PASSWORD_EXPIRY_MS = PASSWORD_EXPIRY_DAYS * 24 * 60 * 60 * 1000;

export const RESET_LINK_EXPIRY_MINUTES = 15;
export const RESET_REQUEST_COOLDOWN_MS = 60 * 1000;
export const OWNER_VERIFY_REQUEST_EXPIRY_HOURS = 24;
export const OWNER_VERIFY_APPROVED_MINUTES = 30;

export interface SerializedVerificationRequest {
  id: string;
  ownerId: string;
  username: string;
  phone: string | null;
  status: string;
  createdAtFormatted: string;
}

export interface SerializedOwnerRow {
  id: string;
  username: string;
  email: string | null;
  phone: string | null;
  image: string | null;
  isPrimary: boolean;
  isActive: boolean;
  createdAtFormatted: string;
  updatedAtFormatted: string;
  passwordUpdatedAtFormatted: string | null;
}

export function getEffectivePasswordTimestampMs(
  passwordUpdatedAt?: Date | string | null,
  createdAt?: Date | string | null
): number | null {
  const reference = passwordUpdatedAt ?? createdAt;
  if (!reference) {
    return null;
  }
  const timestampMs = new Date(reference).getTime();
  return Number.isFinite(timestampMs) ? timestampMs : null;
}

export function isOwnerPasswordExpired(
  passwordUpdatedAt?: Date | string | null,
  createdAt?: Date | string | null,
  nowMs: number = Date.now()
): boolean {
  const timestampMs = getEffectivePasswordTimestampMs(passwordUpdatedAt, createdAt);
  if (timestampMs === null) {
    return false;
  }
  return nowMs - timestampMs >= PASSWORD_EXPIRY_MS;
}

export function validateNewPassword(
  newPassword: string,
  confirmPassword?: string
): string | null {
  if (!newPassword || newPassword.length < MIN_OWNER_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_OWNER_PASSWORD_LENGTH} characters long.`;
  }

  if (newPassword.length > MAX_OWNER_PASSWORD_LENGTH) {
    return `Password must be ${MAX_OWNER_PASSWORD_LENGTH} characters or fewer.`;
  }

  if (confirmPassword !== undefined && newPassword !== confirmPassword) {
    return 'New password and confirm password do not match.';
  }

  return null;
}
