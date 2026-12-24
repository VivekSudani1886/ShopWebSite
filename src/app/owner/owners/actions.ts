'use server';

import prisma from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { getDummyStore, isDummyMode } from '@/lib/devDummyStore';
import {
  generateResetTokenSecret,
  hashPassword,
  hashResetCode,
  isOwnerPasswordExpired,
  normalizeOptionalEmail,
  normalizePhone,
  validateNewPassword,
  verifyPassword,
} from '@/lib/ownerAuthHelpers';
import {
  getAuthSecret,
  invalidateOwnerCaches,
  issueOwnerSessionCookie,
} from '@/lib/ownerSession';
import { OWNER_VERIFY_APPROVED_MINUTES } from '@/lib/passwordPolicy';

export interface OwnerActionResult {
  success?: boolean;
  error?: string;
  message?: string;
}

export async function createOwner(formData: FormData): Promise<OwnerActionResult> {
  await requireAdmin();

  const username = ((formData.get('username') as string) || '').trim();
  const email = normalizeOptionalEmail(formData.get('email'));
  const phone = normalizePhone(formData.get('phone'));
  const password = ((formData.get('password') as string) || '').trim();

  if (!username || username.length < 3) {
    return { error: 'Username must be at least 3 characters long.' };
  }

  if (username.length > 50) {
    return { error: 'Username must be 50 characters or fewer.' };
  }

  if (phone && phone.length < 7) {
    return { error: 'Please enter a valid phone number.' };
  }

  const passwordError = validateNewPassword(password);
  if (passwordError) {
    return { error: passwordError };
  }

  if (isDummyMode()) {
    const store = getDummyStore();
    if (store.owners.some((o) => o.username.toLowerCase() === username.toLowerCase())) {
      return { error: `Username "${username}" is already taken.` };
    }
    store.owners.push({
      id: `dummy-owner-${Date.now()}`,
      username,
      email: email || null,
      phone: phone || null,
      image: null,
      isPrimary: false,
      isActive: true,
      createdAtFormatted: 'Just now',
      updatedAtFormatted: 'Just now',
      passwordUpdatedAtFormatted: 'Just now',
    });
    return { success: true, message: `Owner "${username}" created in preview mode.` };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { error: 'Database is not configured yet.' };
  }

  const existingUsername = await prisma.owner.findFirst({
    where: { username: { equals: username, mode: 'insensitive' } },
    select: { id: true },
  });
  if (existingUsername) {
    return { error: `Username "${username}" is already taken.` };
  }

  if (phone) {
    const existingPhone = await prisma.owner.findFirst({
      where: { phone },
      select: { id: true },
    });
    if (existingPhone) {
      return { error: `Phone number "${phone}" is already registered to another owner.` };
    }
  }

  if (email) {
    const existingEmail = await prisma.owner.findFirst({
      where: { email: { equals: email, mode: 'insensitive' } },
      select: { id: true },
    });
    if (existingEmail) {
      return { error: `Email "${email}" is already registered to another owner.` };
    }
  }

  const hashedPassword = await hashPassword(password);

  try {
    const createdOwner = await prisma.owner.create({
      data: {
        username,
        email,
        phone,
        password: hashedPassword,
        passwordUpdatedAt: new Date(),
        isActive: true,
      },
      select: { id: true },
    });

    invalidateOwnerCaches(createdOwner.id);
    return { success: true };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    if (code === 'P2002') {
      const target = (err as { meta?: { target?: string[] } })?.meta?.target;
      if (Array.isArray(target)) {
        if (target.includes('username')) return { error: `Username "${username}" is already taken.` };
        if (target.includes('phone')) return { error: 'This phone number is already registered.' };
        if (target.includes('email')) return { error: 'This email address is already registered.' };
      }
      return { error: 'An owner with this username, phone number, or email already exists.' };
    }
    console.error('Failed to create owner:', err);
    return { error: 'Failed to create owner account. Please try again.' };
  }
}

export async function toggleOwnerStatus(id: string, currentStatus: boolean) {
  const currentUser = await requireAdmin();

  if (isDummyMode()) {
    const store = getDummyStore();
    const target = store.owners.find((o) => o.id === id);
    if (!target) throw new Error('Owner not found');
    if (target.id === currentUser.id) throw new Error('You cannot deactivate your own account.');
    if (target.isPrimary) throw new Error('Primary Owner cannot be deactivated or removed.');
    target.isActive = !currentStatus;
    return;
  }
  if (!process.env.DATABASE_URL?.trim()) {
    throw new Error('Database is not configured yet.');
  }

  const targetOwner = await prisma.owner.findUnique({
    where: { id },
    select: { id: true, isPrimary: true, username: true },
  });

  if (!targetOwner) {
    throw new Error('Owner not found');
  }

  // Prevent users from deactivating themselves
  if (targetOwner.id === currentUser.id) {
    throw new Error('You cannot deactivate your own account.');
  }

  if (targetOwner.isPrimary) {
    throw new Error('Primary Owner cannot be deactivated or removed.');
  }

  // Normal owners cannot toggle the status of primary owner
  if (!currentUser.isPrimary && targetOwner.isPrimary) {
    throw new Error('Unauthorized: Normal owner cannot modify the Primary Owner.');
  }

  await prisma.owner.update({
    where: { id },
    data: { isActive: !currentStatus },
  });

  invalidateOwnerCaches(id);
}

export interface ChangeOwnerPasswordInput {
  targetOwnerId: string;
  currentPassword?: string;
  newPassword: string;
  confirmPassword: string;
}

export async function changeOwnerPassword(
  input: ChangeOwnerPasswordInput
): Promise<OwnerActionResult> {
  const currentUser = await requireAdmin();

  const targetOwnerId = input.targetOwnerId?.trim();
  if (!targetOwnerId) {
    return { error: 'Target owner account is required.' };
  }

  const newPassword = (input.newPassword || '').trim();
  const confirmPassword = (input.confirmPassword || '').trim();

  const passwordError = validateNewPassword(newPassword, confirmPassword);
  if (passwordError) {
    return { error: passwordError };
  }

  if (isDummyMode()) {
    return { success: true, message: 'Password updated in preview mode.' };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { error: 'Database is not configured yet.' };
  }

  const targetOwner = await prisma.owner.findUnique({
    where: { id: targetOwnerId },
    select: {
      id: true,
      username: true,
      email: true,
      password: true,
      isPrimary: true,
      passwordUpdatedAt: true,
      createdAt: true,
    },
  });

  if (!targetOwner) {
    return { error: 'Owner account not found.' };
  }

  const isSelf = targetOwner.id === currentUser.id;
  if (!currentUser.isPrimary && !isSelf) {
    return { error: 'Unauthorized: Only Primary Owner can change another owner’s password.' };
  }

  if (isSelf) {
    const currentPassword = (input.currentPassword || '').trim();
    if (!currentPassword) {
      return { error: 'Please enter your current password.' };
    }
    const isCurrentValid = await verifyPassword(currentPassword, targetOwner.password);
    if (!isCurrentValid) {
      return { error: 'Current password is incorrect.' };
    }

    if (isOwnerPasswordExpired(targetOwner.passwordUpdatedAt, targetOwner.createdAt)) {
      const isSameAsCurrent = await verifyPassword(newPassword, targetOwner.password);
      if (isSameAsCurrent) {
        return {
          error:
            'Your password has expired. Please choose a new password different from your current password.',
        };
      }
    }
  }

  const hashedPassword = await hashPassword(newPassword);
  const now = new Date();
  const updatedOwner = await prisma.owner.update({
    where: { id: targetOwner.id },
    data: {
      password: hashedPassword,
      passwordUpdatedAt: now,
    },
    select: {
      id: true,
      username: true,
      email: true,
      passwordUpdatedAt: true,
    },
  });

  await prisma.passwordResetRequest.updateMany({
    where: {
      ownerId: targetOwner.id,
      status: { in: ['PENDING', 'APPROVED'] },
    },
    data: { status: 'CANCELLED' },
  });

  if (isSelf) {
    await issueOwnerSessionCookie({
      id: updatedOwner.id,
      username: updatedOwner.username,
      email: updatedOwner.email,
      passwordUpdatedAt: updatedOwner.passwordUpdatedAt,
    });
  }

  invalidateOwnerCaches(targetOwner.id);

  return {
    success: true,
    message: isSelf
      ? 'Your password has been updated.'
      : `Password updated for ${updatedOwner.username}.`,
  };
}

export interface VerificationApprovalResult extends OwnerActionResult {
  username?: string;
  phone?: string | null;
  resetPath?: string;
}

export async function approveOwnerVerificationRequest(
  requestId: string
): Promise<VerificationApprovalResult> {
  const currentUser = await requireAdmin();

  if (!currentUser.isPrimary) {
    return { error: 'Unauthorized: Only Primary Owner can verify owners.' };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { error: 'Database is not configured yet.' };
  }

  if (!prisma.passwordResetRequest) {
    return { error: 'Please restart the Next.js dev server and retry.' };
  }

  const reqRecord = await prisma.passwordResetRequest.findUnique({
    where: { id: requestId },
    include: {
      owner: {
        select: { id: true, username: true, phone: true, isActive: true, email: true },
      },
    },
  });

  if (
    !reqRecord ||
    reqRecord.channel !== 'OWNER_VERIFY' ||
    !reqRecord.owner ||
    !reqRecord.owner.isActive
  ) {
    return { error: 'Verification request not found or owner is inactive.' };
  }

  const rawSecret = generateResetTokenSecret();
  const codeHash = hashResetCode(reqRecord.id, rawSecret, getAuthSecret());
  const now = new Date();
  const expiresAt = new Date(now.getTime() + OWNER_VERIFY_APPROVED_MINUTES * 60 * 1000);

  await prisma.passwordResetRequest.update({
    where: { id: reqRecord.id },
    data: {
      status: 'APPROVED',
      codeHash,
      approvedBy: currentUser.id,
      approvedAt: now,
      expiresAt,
    },
  });

  invalidateOwnerCaches(reqRecord.ownerId);

  return {
    success: true,
    username: reqRecord.owner.username,
    phone: reqRecord.owner.phone,
    resetPath: `/reset-password?token=${encodeURIComponent(`${reqRecord.id}.${rawSecret}`)}`,
    message: `${reqRecord.owner.username} verified! They can now open the password reset screen or use the direct reset link.`,
  };
}

export async function rejectOwnerVerificationRequest(
  requestId: string
): Promise<OwnerActionResult> {
  const currentUser = await requireAdmin();

  if (!currentUser.isPrimary) {
    return { error: 'Unauthorized: Only Primary Owner can manage verification requests.' };
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return { error: 'Database is not configured yet.' };
  }

  if (!prisma.passwordResetRequest) {
    return { error: 'Please restart the Next.js dev server and retry.' };
  }

  await prisma.passwordResetRequest.updateMany({
    where: { id: requestId, channel: 'OWNER_VERIFY' },
    data: { status: 'CANCELLED' },
  });

  invalidateOwnerCaches();
  return { success: true, message: 'Verification request rejected.' };
}
